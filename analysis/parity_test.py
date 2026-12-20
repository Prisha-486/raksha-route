"""Checks that the Python rule gives the same zone and primary as the JavaScript tests (tests/fixtures.json).
Run: python analysis/parity_test.py"""
import json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from trauma_gap import classify
fx = json.load(open(Path(__file__).resolve().parent.parent / "tests/fixtures.json"))
bad = 0
for c in fx["cases"]:
    r = classify(fx["user"]["lat"], fx["user"]["lng"], c["hospitals"])
    ok = r["zone"] == c["expect"]["zone"] and r["primary"] == c["expect"]["primaryId"]
    bad += not ok; print("PASS" if ok else "FAIL", c["name"], "->", r["zone"], r["primary"])
print("parity:", "ALL MATCH" if not bad else f"{bad} MISMATCH"); sys.exit(bad)
