"""Regenerate all five figures and the offline explorer from data/."""
import os
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parent
R = os.environ.get("RSCRIPT", "Rscript")

def run(*command):
    subprocess.run(command, cwd=ROOT, check=True)

if __name__ == "__main__":
    (ROOT / "build").mkdir(exist_ok=True)
    for year in ("2024", "2022", "2023"):
        run(sys.executable, "analysis/build_domains.py", year)
        run(R, "--vanilla", "analysis/estimate_neiss.R", year)
        run(sys.executable, "analysis/validate_year.py", year)
    run(sys.executable, "analysis/join_context.py")
    run(sys.executable, "analysis/build_site_data.py")
    run(R, "--vanilla", "figures.R")
