from pathlib import Path
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
CSV = ROOT / "data" / "raw" / "nk48-hospitals.csv"

df = pd.read_csv(CSV)

search_terms = [
    "rajiv",
    "gandhi",
    "stanley",
    "kilpauk",
    "coimbatore",
    "perundurai"
]

print("\n========== TARGETED HOSPITAL SEARCH ==========")

for term in search_terms:
    matches = df[
        df["hospital_name"].str.contains(
            term, case=False, na=False
        )
    ]

    print(f"\nSEARCH: {term.upper()}")
    print(f"Matches: {len(matches)}")

    if not matches.empty:
        print(
            matches[
                ["hospital_name", "district", "entity_code", "level"]
            ].to_string(index=False)
        )

print("\n========== SEARCH COMPLETE ==========")