
from pathlib import Path
import pandas as pd

PROJECT_ROOT = Path(__file__).resolve().parent.parent
CSV_PATH = PROJECT_ROOT / "data" / "raw" / "TAEI - Annexure.csv"

df = pd.read_csv(CSV_PATH)

print("\n========== TAEI ANNEXURE VALIDATION ==========")

print("\n1. DATASET SIZE")
print(f"Rows: {len(df)}")
print(f"Columns: {len(df.columns)}")

print("\n2. COLUMN NAMES")
print(df.columns.tolist())

print("\n3. INSTITUTION TYPE DISTRIBUTION")
print(df["Type"].value_counts(dropna=False).to_string())

print("\n4. RECORD NUMBERING")
print(df["S.No. (as printed)"].tolist())
print(f"Unique numbers: {df['S.No. (as printed)'].nunique()}")

print("\n5. MISSING VALUES")
print(df.isnull().sum().to_string())

print("\n6. ENTRIES REQUIRING REVIEW")
print(
    df[df["S.No. (as printed)"].isin([15, 23])].to_string(index=False)
)

print("\n7. DUPLICATE HOSPITAL NAMES")
print(
    "Duplicates:",
    df["Hospital name (as printed)"].duplicated().sum()
)

print("\n8. VALIDATION RESULT")
print("Expected rows: 39")
print("Actual rows:", len(df))
print("Row count:", "PASS" if len(df) == 39 else "CHECK REQUIRED")

print("\n========== VALIDATION COMPLETE ==========")
