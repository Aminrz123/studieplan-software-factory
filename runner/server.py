"""Lokalt HTTP-interface til én Codex-kørsel ad gangen."""
import hmac
import json
import os
import re
import shutil
import signal
import subprocess
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / ".factory"
DATA.mkdir(exist_ok=True)
LOCK = threading.Lock()
REPO = os.environ.get("FACTORY_REPO", "")
KEY = os.environ.get("FACTORY_KEY", "")
TIMEOUT = int(os.environ.get("FACTORY_TIMEOUT", "1800"))
AGENT = os.environ.get("FACTORY_CODEX", "codex.exe" if os.name == "nt" else "codex")


def git(cwd, *args):
    return subprocess.run(
        ["git", "-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential", *args],
        cwd=cwd, check=True, capture_output=True, text=True, encoding="utf-8",
        errors="replace", timeout=90,
    ).stdout.strip()


def state_path(job):
    return DATA / f"{job}.json"


def save(job, result):
    target = state_path(job)
    temp = target.with_suffix(".tmp")
    temp.write_text(json.dumps(result, ensure_ascii=False), encoding="utf-8")
    temp.replace(target)


def recent():
    return [json.loads(p.read_text(encoding="utf-8")) for p in DATA.glob("*.json")]


def final_status(message):
    lines = message.strip().splitlines()
    match = re.fullmatch(r"STATUS: (DONE|QUESTION|STUCK)(?:: (.+))?", lines[-1]) if lines else None
    if not match or (match[1] != "DONE" and not match[2]):
        return "stuck", "Agenten sluttede uden gyldig statuslinje."
    return match[1].lower(), match[2] or "\n".join(lines[:-1]) or "Agenten meldte færdig."


def stop(process):
    if os.name == "nt":
        subprocess.run(["taskkill", "/PID", str(process.pid), "/T", "/F"], capture_output=True, timeout=15)
    else:
        os.killpg(process.pid, signal.SIGKILL)
    process.wait(timeout=15)


def run_agent(checkout, prompt, last):
    env = {k: v for k, v in os.environ.items() if not k.startswith(("FACTORY_", "GH_", "GITHUB_"))}
    with last.with_suffix(".log").open("wb") as log:
        process = subprocess.Popen(
            [AGENT, "exec", "--ephemeral", "--ignore-user-config", "-s", "workspace-write",
             "-o", str(last), "-"],
            cwd=checkout, env=env, stdin=subprocess.PIPE, stdout=log, stderr=log,
            start_new_session=os.name != "nt",
        )
        try:
            process.communicate(prompt.encode("utf-8"), timeout=TIMEOUT)
        except subprocess.TimeoutExpired:
            stop(process)
            return "stuck", f"Agenten overskred {TIMEOUT} sekunder."
    if process.returncode:
        return "stuck", f"Codex sluttede med exitkode {process.returncode}."
    return final_status(last.read_text(encoding="utf-8") if last.exists() else "")


def build(task):
    job = task["job"]
    number = task["issue"]
    branch = f"issue-{number}"
    started = time.time()
    result = {"job": job, "issue": number, "branch": branch}
    try:
        with tempfile.TemporaryDirectory(prefix="checkout-", dir=DATA) as directory:
            checkout = Path(directory) / "repo"
            git(ROOT, "clone", "--quiet", f"https://github.com/{REPO}.git", str(checkout))
            default = git(checkout, "symbolic-ref", "--short", "refs/remotes/origin/HEAD")
            refs = git(checkout, "branch", "-r", "--list", f"origin/{branch}")
            git(checkout, "switch", "-c", branch, f"origin/{branch}" if refs else default)
            baseline = git(checkout, "rev-parse", "HEAD")
            remote = git(checkout, "remote", "get-url", "origin")
            git(checkout, "remote", "remove", "origin")
            prompt = (ROOT / "prompts/build-prompt.md").read_text(encoding="utf-8")
            prompt += "\n\nGodkendt opgave og ejers kommentarer:\n" + task["spec"]
            status, summary = run_agent(checkout, prompt, DATA / f"{job}.txt")
            result.update(status=status, summary=summary[:3500])
            if status == "done":
                git(checkout, "add", "-A")
                changed = git(checkout, "diff", "--name-only", baseline).splitlines()
                if not changed:
                    raise ValueError("Ingen ændringer fra denne kørsel.")
                if any(not f.startswith("booking/") for f in changed):
                    raise ValueError("Ændringer uden for booking/ kræver manuel behandling.")
                existing = set(git(checkout, "ls-tree", "-r", "--name-only", baseline).splitlines())
                result["flagged"] = any(f in existing and (".test." in f or f.startswith("booking/tests/")) for f in changed)
                tests = subprocess.run(
                    ["node", "--test"], cwd=checkout / "booking", capture_output=True,
                    text=True, encoding="utf-8", errors="replace", timeout=90,
                    env={k: v for k, v in os.environ.items() if not k.startswith(("FACTORY_", "GH_", "GITHUB_"))},
                )
                result["tests"] = (tests.stdout + tests.stderr)[-4500:]
                if tests.returncode:
                    raise ValueError("Runnerens egne tests fejlede.")
                if git(checkout, "diff", "--cached", "--name-only"):
                    git(checkout, "commit", "-m", f"Implement issue #{number}")
                git(checkout, "push", remote, f"HEAD:refs/heads/{branch}")
    except subprocess.CalledProcessError as error:
        result.update(status="stuck", summary=f"Git-handling fejlede med exitkode {error.returncode}.")
    except Exception as error:
        result.update(status="stuck", summary=str(error)[:350])
    result["seconds"] = round(time.time() - started, 1)
    with LOCK:
        save(job, result)


class Handler(BaseHTTPRequestHandler):
    def respond(self, code, payload):
        body = json.dumps(payload).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def authorized(self):
        if hmac.compare_digest(self.headers.get("Authorization", ""), f"Bearer {KEY}"):
            return True
        self.respond(401, {"error": "unauthorized"})
        return False

    def do_GET(self):
        if not self.authorized():
            return
        if self.path == "/results":
            with LOCK:
                results = recent()
            self.respond(200, {"results": results})
        else:
            self.respond(404, {"error": "not found"})

    def do_POST(self):
        if not self.authorized():
            return
        if self.path != "/run":
            return self.respond(404, {"error": "not found"})
        try:
            size = int(self.headers.get("Content-Length", 0))
            if not 0 < size <= 100_000:
                raise ValueError()
            task = json.loads(self.rfile.read(size))
            if (not re.fullmatch(r"[1-9]\d{0,8}-\d{1,20}", task["job"])
                or type(task["issue"]) is not int or not 1 <= task["issue"] < 10**9
                or not task["job"].startswith(f'{task["issue"]}-')
                or not isinstance(task["spec"], str) or not task["spec"].strip()):
                raise ValueError()
        except (ValueError, KeyError, TypeError):
            return self.respond(400, {"error": "invalid task"})
        with LOCK:
            if state_path(task["job"]).exists():
                return self.respond(200, {"status": "accepted"})
            if any(row["status"] == "running" for row in recent()):
                return self.respond(409, {"error": "runner busy"})
            save(task["job"], {"job": task["job"], "issue": task["issue"], "status": "running"})
            threading.Thread(target=build, args=(task,), daemon=True).start()
        self.respond(202, {"status": "started"})


if __name__ == "__main__":
    if not re.fullmatch(r"[\w.-]+/[\w.-]+", REPO) or len(KEY) < 24 or not 1 <= TIMEOUT <= 1800:
        raise SystemExit("Sæt FACTORY_REPO, FACTORY_KEY og evt. FACTORY_TIMEOUT (1–1800).")
    server = ThreadingHTTPServer((os.environ.get("FACTORY_BIND", "127.0.0.1"), 8765), Handler)
    for entry in recent():
        if entry["status"] == "running":
            save(entry["job"], {**entry, "status": "stuck", "summary": "Runneren blev genstartet."})
    server.serve_forever()

