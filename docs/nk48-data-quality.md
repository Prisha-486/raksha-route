
# NK-48 Hospital Dataset — Data Quality Audit

## Source
- File: nk48-hospitals.csv
- Records: 773
- Columns: 13
- Original dataset is preserved unchanged.

## Audit findings

| Issue | Result |
|---|---:|
| Invalid latitude values | 18 |
| Invalid longitude values | 16 |
| Duplicate entity codes | 1 duplicated code (2 records) |
| Duplicate hospital names | 0 |
| Coordinates outside rough Tamil Nadu bounds | 17 |
| Rows involved in repeated coordinate pairs | 31 |
| Empty distance values | 773 |

## Important observations

1. Several coordinate values contain malformed text or symbols.
2. Some coordinates appear to be outside Tamil Nadu.
3. Different hospitals share identical coordinate pairs.
4. One entity code is assigned to two different hospitals.
5. Directorate values have inconsistent capitalization.
6. NK-48 hospital levels must not be treated as TAEI trauma levels.

## Decisions

- Preserve the original CSV.
- Do not automatically correct coordinates.
- Do not assume repeated coordinates mean duplicate hospitals.
- Do not assign T1, T2 or T3 using NK-48 levels.
- Hospitals with unverified coordinates must not be used for recommendations.
- Require evidence before assigning trauma capability.

## Status
Initial profiling and data-quality audit completed.
Further verification required before hospital recommendations.
