"""Bundle the displayed CSV rows and figure descriptions for offline browsing."""
import csv
import json
from pathlib import Path

SITE = Path(__file__).resolve().parents[1]

def read_rows(filename):
    with (SITE / "data" / filename).open(encoding="utf-8-sig", newline="") as source:
        return list(csv.DictReader(source))

payload = {
    "data": read_rows("neiss_public.csv"),
    "mort": read_rows("age_context_public.csv"),
    "steps": json.loads((SITE / "figure_descriptions.json").read_text(encoding="utf-8")),
}
encoded = json.dumps(payload, separators=(",", ":"))
(SITE / "data.js").write_text("const briefData = " + encoded + ";", encoding="utf-8")
