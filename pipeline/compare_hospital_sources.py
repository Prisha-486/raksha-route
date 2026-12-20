
from pathlib import Path
import pandas as pd
import re

PROJECT_ROOT = Path(__file__).resolve().parent.parent

TAEI_PATH = PROJECT_ROOT / "data" / "raw" / "TAEI - Annexure.csv"
NK48_PATH = PROJECT_ROOT / "data" / "raw" / "nk48-hospitals.csv"
OUTPUT_PATH = (
    PROJECT_ROOT / "data" / "processed"
    / "taei-nk48-candidates-v2.csv"
)

# Generic words that do not help distinguish hospitals.
STOPWORDS = {
    "government", "govt", "gov", "hospital", "hosp",
    "medical", "college", "district", "headquarters",
    "general", "the", "of", "and", "tn"
}

ABBREVIATIONS = {
    "govt": "government",
    "gov": "government",
    "hosp": "hospital",
    "dist": "district",
    "hq": "headquarters"
}


def normalize_tokens(name):
    name = str(name).lower()

    # Standardise common abbreviations.
    for short, full in ABBREVIATIONS.items():
        name = re.sub(rf"\b{short}\b", full, name)

    name = re.sub(r"[^a-z0-9\s]", " ", name)
    tokens = set(name.split())

    return tokens - STOPWORDS


def district_key(value):
    value = str(value).lower().strip()

    aliases = {
        "trichy": "tiruchirapalli",
        "tiruchirappalli": "tiruchirapalli",
        "chengalpet": "chengalpattu"
    }

    return aliases.get(value, value)


def calculate_score(taei_name, nk_name, taei_district, nk_district):
    taei_tokens = normalize_tokens(taei_name)
    nk_tokens = normalize_tokens(nk_name)

    if not taei_tokens or not nk_tokens:
        return 0.0

    common = taei_tokens & nk_tokens
    all_tokens = taei_tokens | nk_tokens

    # Token overlap score.
    name_score = (len(common) / len(all_tokens)) * 100

    # District is supporting evidence only when printed in TAEI.
    district_score = 0

    if str(taei_district).strip().lower() != "not stated":
        if district_key(taei_district) == district_key(nk_district):
            district_score = 10

    return round(min(name_score + district_score, 100), 2)


def main():
    taei = pd.read_csv(TAEI_PATH)
    nk48 = pd.read_csv(NK48_PATH)

    results = []

    for _, taei_row in taei.iterrows():
        candidates = []

        for _, nk_row in nk48.iterrows():
            score = calculate_score(
                taei_row["Hospital name (as printed)"],
                nk_row["hospital_name"],
                taei_row["District (only if printed)"],
                nk_row["district"]
            )

            candidates.append((score, nk_row))

        candidates.sort(
            key=lambda item: (
                -item[0],
                str(item[1]["hospital_name"]).lower()
            )
        )

        for rank, (score, nk_row) in enumerate(
            candidates[:3], start=1
        ):
            results.append({
                "taei_record_number": taei_row["S.No. (as printed)"],
                "taei_hospital_name": taei_row["Hospital name (as printed)"],
                "taei_type": taei_row["Type"],
                "taei_district": taei_row["District (only if printed)"],
                "candidate_rank": rank,
                "matching_score": score,
                "nk48_hospital_name": nk_row["hospital_name"],
                "nk48_district": nk_row["district"],
                "nk48_entity_code": nk_row["entity_code"],
                "nk48_level": nk_row["level"],
                "review_status": "NOT REVIEWED"
            })

    output = pd.DataFrame(results)
    output.to_csv(OUTPUT_PATH, index=False)

    print("\n========== IMPROVED MATCH CANDIDATES ==========")
    print(f"TAEI records: {len(taei)}")
    print(f"NK-48 records: {len(nk48)}")
    print(f"Candidate records: {len(output)}")
    print(f"Output: {OUTPUT_PATH}")
    print("\nMatching method: informative token overlap")
    print("District evidence: supporting evidence only")
    print("Matches automatically confirmed: 0")
    print("Trauma tiers assigned: 0")
    print("\n========== COMPLETE ==========")


if __name__ == "__main__":
    main()
