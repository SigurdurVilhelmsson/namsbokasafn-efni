# B1 measurement protocol: post-editing extent and active time (G1.5)

Status: DRAFT — not frozen

This file fixes, before any data exists, how the B1 measurements of the chemistry editing study are taken and
analysed. Once frozen it is registered unchanged on OSF, which gives it an independent timestamp and a citable DOI
(design B-2). Until then it is a draft: it steers the builds of the ticks (PR 2) and of the calibration (PR 3), and it
is frozen after the scripted calibration and the stopwatch check pass, before any consented editor's first row (design
B-3 and §6.5).
In this draft, `[RULING NEEDED]` marks a value [USER] has still to rule, and `[PROPOSED]` marks a value no source fixes, which the draft proposes with its reasoning; the freeze replaces every one of them, and this sentence with them.

## P1. Purpose

To be written.

## P2. Population

To be written.

## P3. Text layers and data

To be written.

## P4. Distance

To be written.

## P5. Time

To be written.

```b1-params
{
  "TICK_MS": 5000,
  "TICK_IDLE_CAP_MS": 1800000,
  "QUEUE_MAX": 720,
  "BEACON_MAX_BYTES": 60000,
  "INGEST_MAX": 1000,
  "SESSION_RETRY_MS": 300000,
  "PREV_SESSIONS_MAX": 20,
  "OUTAGE_CHECK_MS": 300000,
  "CELL_FLOOR": 3,
  "IDLE_THRESHOLD_MS": null,
  "IDLE_SENSITIVITY_RANGE_MS": null,
  "LOOKUP_LIMIT_MS": null,
  "LOSS_LIMIT_SHARE": null
}
```

## P6. Character counting

To be written.

## P7. Assists

To be written.

## P8. Data quality

To be written.

## P9. Strata and exclusions

To be written.

## P10. The cell rule

To be written.

## P11. The intervention calendar

To be written.

## P12. No re-extraction

To be written.

## P13. The derived dataset

To be written.

## P14. Amendments

To be written.

## P15. Values open for [USER]

To be written.
