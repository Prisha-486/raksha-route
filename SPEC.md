
# Raksha Route

Tells people at a crash scene which nearby hospital is equipped for serious injuries, in their language, with no questions and no login. Also measures how often nearest hospital is the wrong answer. Tamil Nadu only for now.

## Tiers

T1 trauma centre | T2 district trauma-ready | T3 emergency-ready (stabilisation) | T4 unverified

## Ranking rule

Budget default 30 min, range 60 min, both parameters.

1. If a T1/T2 hospital is within budget by road: primary = nearest T1/T2. zone = bypass (or ok if the nearest hospital overall is already T1/T2).
2. Else if a T1-T3 hospital is within range: primary = nearest T1-T3. zone = stabilise.
3. Else: zone = gap, primary = none.

alternate = nearest T1-T3 hospital other than primary, only if at least 5 min closer.

Always return nearestAny (nearest hospital of any tier) as a reference line.

The engine returns keys, not sentences. The UI translates.

## ETA

Estimated minutes = km * 1.4 / 40 * 60 (labelled estimated).

When online, the app asks /api/eta for road minutes and updates the card.

## Screen: /help (one screen, phone first)

- Huge red Call 112 button (tel:112), always visible at the top.
- Language chips: English, Tamil (default from phone language).
- One primary card: hospital name, tier label, minutes, distance, Open directions.
- Small alternate card if present. Small grey reference line: nearest hospital of any kind.
- Footer: Information only. Follow the 112 operator.
- Zones:
  - bypass = Closest hospital equipped for serious injuries.
  - stabilise = Closest emergency hospital. Stabilisation only; the crew arranges transfer.
  - gap = No suitable hospital found nearby. Call 112.
- No questions, no login. Location is used in the browser only and never stored.
- Offline: cached app + hospitals.json, banner: No signal. Times are estimated.

## Analysis

Sample points every 5 km along highways in chosen districts.

For each:
- Minutes to nearest any hospital vs nearest T1/T2.
- Classify bypass / stabilise / gap / ok with the SAME rule.

Output summary.json, a map, and the 10 worst points.

## Not building

Video triage, live bed availability, ambulance dispatch, accounts, other states, other languages.

## Tests

- Urban point
- Rural point
- Nothing in range
- Nearest-any is a clinic
- Ties
- Road ETA override
