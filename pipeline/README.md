# Pipeline
Run: `pip install pandas rapidfuzz` then `python pipeline/build.py` (from the project root).
Inputs: data/raw/nk48.csv, data/raw/taei_annexure.csv. Outputs: data/processed/*, app/public/hospitals.json.
Tiers come ONLY from tier_rules.json (provisional). To confirm a TAEI match by hand, add a line to
manual_matches.csv (taei_s_no, nk48_id, your name) using the candidates in data/processed/needs_review.csv, then rerun.
