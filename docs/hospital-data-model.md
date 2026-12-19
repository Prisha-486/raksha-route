
# Raksha Route — Hospital Data Model

## Purpose
Define a consistent structure for combining TAEI and NK-48 evidence without assuming that their classification systems are equivalent.

## Core hospital fields

| Field | Description |
|---|---|
| hospital_id | Internal unique identifier |
| hospital_name | Official or source-listed name |
| district | District name |
| latitude | Verified latitude |
| longitude | Verified longitude |
| tier | T1, T2, T3 or T4 |
| tier_basis | Evidence supporting the assigned tier |
| coordinate_confidence | verified, probable or unverified |
| last_verified | Date of latest verification |

## TAEI evidence fields

| Field | Description |
|---|---|
| taei_listed | Whether the hospital appears in the TAEI order |
| taei_type | MCH, DHQH or Taluk |
| taei_explicit_level | Explicit Level II or Level III, if listed |

## NK-48 evidence fields

| Field | Description |
|---|---|
| nk48_listed | Whether the hospital appears in NK-48 |
| nk48_level | Original NK-48 Level 1, 2 or 3 |
| nk48_entity_code | Original entity code |
| nk48_directorate | Original directorate value |

## Matching and provenance

| Field | Description |
|---|---|
| match_status | confirmed, probable or none |
| source | Original source document or dataset |
| source_reference | Page number or CSV row |
| verification_notes | Explanation of uncertainties |

## Classification rules

- TAEI levels and NK-48 levels remain separate.
- Hospital type alone does not establish trauma capability.
- Unknown or unverified capability defaults to T4.
- Unverified coordinates cannot be used for recommendations.
- Every assigned tier must have an evidence-based justification.
- Ambiguous matches require manual review.

## Status
Proposed data model. No hospital records have been merged or classified yet.
