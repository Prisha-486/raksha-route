# TAEI Annexure I — CSV Validation

## Source
G.O.(Ms) No. 41, Health and Family Welfare
(EAP II-2) Department, dated 05.02.2020.
Annexure I(a).

## Dataset
- File: `TAEI - Annexure.csv`
- Records: 39
- Columns: 7

## Institution type distribution

| Type | Count |
|---|---:|
| MCH | 9 |
| DHQH | 18 |
| Taluk | 12 |
| **Total** | **39** |

## Validation results

- Record numbering: 1–39, complete.
- Unique record numbers: 39.
- Missing required fields: None.
- Duplicate hospital names: 0.
- Row count: PASS.

## Entries requiring manual review

1. Row 15 — Kulithalai:
   Type appears as `DHGH` in the scanned order.
   Transcribed as `DHQH` based on its position in the DHQH block.
   Requires sharper source verification.

2. Row 23 — Cheyyar:
   Hospital name has a trailing comma in the source.
   Preserved as a transcription note.

## Important limitations

- This list records institutions named in the 2020
  government order; it does not establish their current
  operational status or emergency capabilities.
- Institution type must not automatically determine
  trauma tier.
- The CSV is a transcription of the source, not an
  independently verified hospital directory.
- Original source documents must be retained.

## Validation status

Structural validation: PASS.
Source-level verification: PARTIAL.