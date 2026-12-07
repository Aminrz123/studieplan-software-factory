"""Mål kodeforsøg ud fra runnerens lokale, vedvarende resultater."""
import json
from collections import defaultdict
from pathlib import Path
from statistics import median

results = defaultdict(list)
store = Path(__file__).resolve().parents[1] / ".factory"
for path in store.glob("*.json"):
    row = json.loads(path.read_text(encoding="utf-8"))
    results[row["issue"]].append(row)

print("Issue | Forsøg | Spørgsmål | Stuck | Første forsøg OK | Varigheder i sek.")
for issue, attempts in sorted(results.items()):
    attempts.sort(key=lambda row: int(row["job"].split("-", 1)[1]))
    states = [row["status"] for row in attempts]
    first = {"done": "ja", "running": "i gang"}.get(states[0], "nej")
    durations = ", ".join(str(row["seconds"]) for row in attempts if "seconds" in row)
    print(f"#{issue} | {len(states)} | {states.count('question')} | {states.count('stuck')} | {first} | {durations}")

finished = [row["seconds"] for rows in results.values() for row in rows if "seconds" in row]
if finished:
    print(f"Median for {len(finished)} afsluttede forsøg med tidsmåling: {median(finished):.1f} sek.")
