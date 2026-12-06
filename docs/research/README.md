# docs/research

The research protocols of the chemistry editing study, and the records that go with them.

- [`b1-measurement-protocol.md`](b1-measurement-protocol.md): how the B1 measurements (the extent of post-editing
  change and the editors' active time) are taken and analysed, fixed before any data exists (G1.5). It opens with a
  banner saying whether it is a draft or frozen.
- [`b1-stopwatch-check.md`](b1-stopwatch-check.md): the runbook for the stopwatch check (the design's §8.6, freeze
  step 2). A person works in the real segment editor with a stopwatch, and the computed active time is compared with
  the stopwatch's, which checks the instrument against a human's clock.
- [`b1-stopwatch-2026-12-02/`](b1-stopwatch-2026-12-02/): the dated record of that check, as run: the comparison
  script, its outputs and the report.

**The one rule: a frozen file is never edited.** A change after the freeze is a new, dated amendment file that gives
its reason and cites the frozen file's sha256. The frozen file and every amendment are registered on OSF the same way.

Files planned here, not yet written:
- `b1-protocol-registration.md`: the registration record (OSF's DOI, the date, the tag `b1-protocol-v1`, the sha256),
  written after the freeze;
- `b1-amendment-01-b2-categories.md`: B2's change categories and validation design, added before any B2 data exists.

**What enforces it.** `server/lib/b1Protocol.js` and `server/__tests__/b1Protocol.test.js` read the protocol's banner,
its parameter block and the sha256 pinned at the freeze. The test fails if a consent text is listed while the protocol
is a draft, and if the frozen file changes afterwards. The design behind it is
[`2026-11-28-b1-measurement-protocol-ticks-calibration-design.md`](../superpowers/specs/2026-11-28-b1-measurement-protocol-ticks-calibration-design.md),
§6.
