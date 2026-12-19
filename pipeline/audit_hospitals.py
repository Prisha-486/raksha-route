
from pathlib import Path
import pandas as pd

PROJECT_ROOT = Path(__file__).resolve().parent.parent
CSV_PATH = PROJECT_ROOT / "data" / "raw" / "nk48-hospitals.csv"

df = pd.read_csv(CSV_PATH)

print("\n========== HOSPITAL DATA AUDIT ==========")

# 1. Check malformed coordinates
for column in ["latitude", "longitude"]:
    numeric = pd.to_numeric(df[column], errors="coerce")
    invalid = df[numeric.isna() & df[column].notna()]

    print(f"\n1. INVALID {column.upper()} VALUES")
    print(f"Count: {len(invalid)}")

    if not invalid.empty:
        print(invalid[["hospital_name", column]].to_string(index=False))

# 2. Check duplicate entity codes
print("\n2. DUPLICATE ENTITY CODES")
duplicates = df[df.duplicated("entity_code", keep=False)]

if duplicates.empty:
    print("No duplicate entity codes.")
else:
    print(duplicates[["entity_code", "hospital_name", "district"]]
          .sort_values("entity_code").to_string(index=False))

# 3. Check duplicate hospital names
print("\n3. DUPLICATE HOSPITAL NAMES")
duplicates = df[df.duplicated("hospital_name", keep=False)]

if duplicates.empty:
    print("No duplicate hospital names.")
else:
    print(duplicates[["hospital_name", "district"]]
          .sort_values("hospital_name").to_string(index=False))

# 4. Check coordinates outside Tamil Nadu's rough bounding box
lat = pd.to_numeric(df["latitude"], errors="coerce")
lon = pd.to_numeric(df["longitude"], errors="coerce")

valid = lat.notna() & lon.notna()

outside = df[
    valid &
    ((lat < 8.0) | (lat > 13.6) | (lon < 76.0) | (lon > 80.5))
]

print("\n4. COORDINATES OUTSIDE ROUGH TAMIL NADU BOUNDS")
print(f"Count: {len(outside)}")

if not outside.empty:
    print(outside[["hospital_name", "district", "latitude", "longitude"]]
          .to_string(index=False))

# 5. Check repeated coordinate pairs
coordinate_pairs = df[valid].copy()
repeated = coordinate_pairs[
    coordinate_pairs.duplicated(["latitude", "longitude"], keep=False)
]

print("\n5. REPEATED COORDINATE PAIRS")
print(f"Rows involved: {len(repeated)}")

if not repeated.empty:
    print(repeated[["hospital_name", "latitude", "longitude"]]
          .sort_values(["latitude", "longitude"]).to_string(index=False))

print("\n========== AUDIT COMPLETE ==========")
