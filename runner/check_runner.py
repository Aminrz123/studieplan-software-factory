"""Test kontrakten og at filnavne bliver kontrolleret."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from server import apply_proposal

with TemporaryDirectory() as directory:
    checkout = Path(directory)
    (checkout / "booking").mkdir()
    last = checkout / "response.json"
    last.write_text(json.dumps({"status": "question", "summary": "Hvor?", "files": []}))
    assert apply_proposal(checkout, last) == ("question", "Hvor?")
    last.write_text(json.dumps({"status": "done", "summary": "Visning", "files": [{"path": "app.js", "content": "42"}]}))
    assert apply_proposal(checkout, last) == ("done", "Visning")
    assert (checkout / "booking" / "app.js").read_text() == "42"
    last.write_text(json.dumps({"status": "done", "summary": "Ugyldig sti", "files": [{"path": "../app.js", "content": "42"}]}))
    try:
        apply_proposal(checkout, last)
    except ValueError:
        pass
    else:
        raise AssertionError("En sti uden for booking/ blev tilladt")
print("Agentforslag og filgrænse bestået.")
