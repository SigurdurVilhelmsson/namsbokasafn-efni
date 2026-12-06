# Decision: Reversing a chemistry title in the Fable layer moves its heading and contents labels, never its URL

- **Date:** 2026-12-06
- **Status:** Accepted
- **Context owners:** [USER], answering P4 of the register's 2026-12-05 ⏸ entry
- **Supersedes:** none
- **Related:** `docs/decisions/2026-12-05-chemistry-rulings-provisional-and-reversible.md`;
  `docs/decisions/2026-12-04-chemistry-preview-publishes-fable-layer.md`;
  `docs/decisions/2026-09-27-chemistry-terms-and-titles-ruling-sheet.md`;
  `docs/audit/2026-12-05-chemistry-rulings-reversibility-audit.md` (blocker 3);
  register §C295, §C291 and §C9 in `docs/plans/2026-07-21-post-item17-followup-campaign.md`

> **FROZEN EVIDENCE — banner-dated 2026-12-06.** This record is *evidence*, never status.
> It describes what was decided on that date and why. **If it disagrees with the active
> register in `docs/plans/`, the register wins** — this file is dated, the register is live.
> Do not sync it, do not update it, do not edit it. Supersede it instead.

## Question

The 2026-12-05 record makes every chemistry wording ruling provisional and reversible, chapter
and section titles included. A section's title also makes its URL. When a ruled title is
reversed, must the page's URL move with it?

## Decision

**No, for a reversal made in the Fable layer or an overlay:** it moves the page's heading, its
contents entry and the text of links to it, and leaves its URL where it is. Only the editors'
reviewed layer moves a URL, so a reversal that lands there (once editors have opened the unit,
CLAUDE.md § *Chemistry's wording rulings are provisional*) moves the URL as any editor's title
does, and needs a redirect row in vefur. An append-only rename history kept beside the slug map's collapsed `renames` is built when a title is next
reversed, not before.

## Reasoning

### Labels and slugs already read different layers

`buildModuleSections` in `tools/lib/module-sections.js` takes a page's labels from the book's
served layer (`02-mt-fable` for chemistry) and its slug from the reviewed layer, falling back to
pure MT (§C291's D2, pinned by `tools/__tests__/module-sections-served-layer.test.js`). Pure MT
never changes for a ruling: it changes only through the API, never by hand (the 2026-11-05
ruling), and CLAUDE.md § *Chemistry's wording rulings are provisional* says a reversal never
lands there. So a reversal in the Fable layer or an overlay cannot reach a slug. This decision
accepts that, rather than treating it as a gap to close.

### A moved URL costs more than a moved heading

Moving a URL needs a redirect row in vefur's hand-kept table before the sync that retires the old
page, and the slug map records each prune once and cannot be regenerated (CLAUDE.md § *Durable
cross-repo rules*). URLs that followed each ruling would need redirects now and again after the
next ruling, the same argument §C291's D2 made for keeping slugs off the served layer.

### Why the rename history waits

The slug map collapses chains on write: `recordRename` in `tools/lib/slug-map.js` turns A → B
followed by B → A into B → A alone, so the history of a round trip is lost. A reversal made in
the Fable layer or an overlay never moves a URL, so for those the collapse loses nothing. The
history matters when a URL moves, which only the editors' layer does, a reversal that lands there
included. It is built at the next title
reversal, when there is a concrete case to build it against.

### Checked against the tree (`main` at `bd883deed`, 2026-12-06)

- `buildModuleSections`' comment and code: labels from the served layer, slug from reviewed, then
  pure MT.
- `recordRename`'s collapse, as described above.
- **Not checked:** how vefur's rename detector (`scripts/lib/rename-detector.js`, in the sister
  repo), which reads this map, would treat an added history field. That check comes before the
  history is built.

## Consequences

- A bookmark survives a reversal made in the Fable layer or an overlay. A URL may spell a different title from the heading on
  its page (it already does where the served layer overrules a pure-MT title); that mismatch is
  accepted.
- A reversal made in the Fable layer or an overlay never needs a vefur redirect row. One that
  lands in the editors' layer does, as any editor's title change does.
- This forecloses URLs that follow the ruled title. Reversing it later would need a redirect row
  for every page whose URL moved.
- Follow-up work, tracked in the register (§C295, blocker 3): the append-only rename history, at
  the next title reversal.

## Alternatives considered

1. **Build the rename history now** (option (b)): deferred, not rejected. Nothing reverses a title
   yet, and vefur's detector must be checked first.
2. **Record the rule and build the history now** (option (c)): deferred for the same reason.
3. **Let URLs follow the ruled title**: rejected. It needs redirects at every ruling, and pure MT,
   from which the slug falls back, may not be edited to carry a ruling.
