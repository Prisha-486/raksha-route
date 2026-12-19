
from pathlib import Path
import pandas as pd

# Locate the project and source dataset
PROJECT_ROOT = Path(__file__).resolve().parent.parent
CSV_PATH = PROJECT_ROOT / "data" / "raw" / "nk48-hospitals.csv"

if not CSV_PATH.exists():
    raise FileNotFoundError(f"Dataset not found: {CSV_PATH}")

# Read the original dataset
df = pd.read_csv(CSV_PATH)

print("\n========== NK-48 HOSPITAL DATA PROFILE ==========")

print("\n1. DATASET SIZE")
print(f"Rows: {df.shape[0]}")
print(f"Columns: {df.shape[1]}")

print("\n2. COLUMN NAMES")
for column in df.columns:
    print(f"- {column}")

print("\n3. MISSING VALUES")
print(df.isnull().sum().to_string())

print("\n4. DUPLICATE RECORDS")
print(f"Duplicate rows: {df.duplicated().sum()}")

print("\n5. HOSPITAL LEVEL DISTRIBUTION")
if "level" in df.columns:
    print(df["level"].value_counts(dropna=False).to_string())

print("\n6. DIRECTORATE DISTRIBUTION")
if "directorate" in df.columns:
    print(df["directorate"].value_counts(dropna=False).to_string())

print("\n7. DISTRICT DISTRIBUTION")
if "district" in df.columns:
    print(df["district"].value_counts(dropna=False).to_string())

print("\n8. COORDINATE AVAILABILITY")
for column in ["latitude", "longitude"]:
    if column in df.columns:
        numeric = pd.to_numeric(df[column], errors="coerce")
        print(f"{column}: {numeric.notna().sum()} numeric values")

print("\n========== PROFILE COMPLETE ==========")
