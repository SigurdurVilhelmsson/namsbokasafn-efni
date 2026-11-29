// server/__tests__/b1Protocol.test.js
//
// The B1 consent gate (design §6.7): no consent text may be listed while the measurement protocol is a draft, and a
// frozen protocol may never be edited. The decision is a pure function, driven here on fixtures that must fail; the
// real consent list and the real protocol file are checked in the second block.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
const require = createRequire(import.meta.url);
const {
  PROTOCOL_PATH,
  FROZEN_PROTOCOL_SHA256,
  DRAFT_BANNER,
  PARAM_KEYS,
  readBanner,
  readParams,
  gateProblems,
} = require('../lib/b1Protocol');
// The exported list itself, never currentConsentText(): a test seam can override the accessors, not the export.
const { APPROVED_CONSENT_TEXTS } = require('../lib/researchConsentText');

const DRAFT_PARAMS = {
  TICK_MS: 5000,
  TICK_IDLE_CAP_MS: 1800000,
  QUEUE_MAX: 720,
  BEACON_MAX_BYTES: 60000,
  INGEST_MAX: 1000,
  SESSION_RETRY_MS: 300000,
  PREV_SESSIONS_MAX: 20,
  OUTAGE_CHECK_MS: 300000,
  CELL_FLOOR: 3,
  IDLE_THRESHOLD_MS: null,
  IDLE_SENSITIVITY_RANGE_MS: null,
  LOOKUP_LIMIT_MS: null,
  LOSS_LIMIT_SHARE: null,
};
// Fixture numbers only; they are not proposals for any value.
const allRuled = {
  ...DRAFT_PARAMS,
  IDLE_THRESHOLD_MS: 120000,
  IDLE_SENSITIVITY_RANGE_MS: [60000, 600000],
  LOOKUP_LIMIT_MS: 30000,
  LOSS_LIMIT_SHARE: 0.5,
};
const FROZEN = 'Status: FROZEN 2027-01-15';
const T = [{ version: 'v1', sha256: 'a'.repeat(64) }];

/** A protocol-shaped file. `banner: null` leaves the banner out; `rawParams` replaces the block's body verbatim. */
function doc({
  banner = DRAFT_BANNER,
  body = 'Some prose.',
  params = DRAFT_PARAMS,
  rawParams,
  eol = '\n',
} = {}) {
  const lines = ['# A protocol', ''];
  if (banner !== null) lines.push(banner, '');
  lines.push(body, '', '```b1-params', rawParams ?? JSON.stringify(params, null, 2), '```', '');
  return Buffer.from(lines.join('\n').split('\n').join(eol), 'utf8');
}
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const text = (b) => b.toString('utf8');
const matching = (re) => expect.arrayContaining([expect.stringMatching(re)]);

describe('gate decision (fixtures)', () => {
  it('empty list, draft, no pin: passes', () =>
    expect(gateProblems({ approvedTexts: [], protocolBytes: doc(), frozenSha256: null })).toEqual(
      []
    ));

  it('listed text with a draft fails', () =>
    expect(gateProblems({ approvedTexts: T, protocolBytes: doc(), frozenSha256: null })).toEqual(
      matching(/consent text listed while the protocol is not frozen/)
    ));

  it('listed text, frozen banner, matching pin: passes', () => {
    const b = doc({ banner: FROZEN, params: allRuled });
    expect(gateProblems({ approvedTexts: T, protocolBytes: b, frozenSha256: sha(b) })).toEqual([]);
  });

  it('frozen banner with the wrong pin fails', () => {
    const b = doc({ banner: FROZEN, params: allRuled });
    expect(
      gateProblems({ approvedTexts: T, protocolBytes: b, frozenSha256: 'b'.repeat(64) })
    ).toEqual(matching(/sha256 differs/));
  });

  it('pinned sha256 and an edited file fails with an empty list', () => {
    const original = doc({ banner: FROZEN, params: allRuled });
    const edited = doc({
      banner: FROZEN,
      params: allRuled,
      body: 'Some prose, changed after the freeze.',
    });
    expect(
      gateProblems({ approvedTexts: [], protocolBytes: edited, frozenSha256: sha(original) })
    ).toEqual(matching(/sha256 differs/));
  });

  it('frozen banner with no pin fails', () =>
    expect(
      gateProblems({
        approvedTexts: [],
        protocolBytes: doc({ banner: FROZEN, params: allRuled }),
        frozenSha256: null,
      })
    ).toEqual(matching(/FROZEN_PROTOCOL_SHA256 is not set/)));

  it('pin set but the banner says DRAFT fails', () => {
    const b = doc();
    expect(gateProblems({ approvedTexts: [], protocolBytes: b, frozenSha256: sha(b) })).toEqual(
      matching(/banner says DRAFT/)
    );
  });

  it('pin that is not 64 lowercase hex fails', () =>
    expect(gateProblems({ approvedTexts: [], protocolBytes: doc(), frozenSha256: 'ABC' })).toEqual(
      matching(/not 64 lowercase hex/)
    ));

  it('missing file fails, and nothing else is checked', () => {
    expect(gateProblems({ approvedTexts: [], protocolBytes: null, frozenSha256: null })).toEqual([
      'protocol file missing',
    ]);
    expect(gateProblems({ approvedTexts: T, protocolBytes: null, frozenSha256: null })).toEqual([
      'protocol file missing',
    ]);
  });

  it('frozen with an open marker fails', () => {
    const b = doc({ banner: FROZEN, params: allRuled, body: 'The loss limit is 10% [PROPOSED].' });
    expect(gateProblems({ approvedTexts: [], protocolBytes: b, frozenSha256: sha(b) })).toEqual(
      matching(/open marker: \[PROPOSED\]/)
    );
  });

  it('frozen with a null parameter fails', () => {
    const b = doc({ banner: FROZEN, params: { ...allRuled, IDLE_THRESHOLD_MS: null } });
    expect(gateProblems({ approvedTexts: [], protocolBytes: b, frozenSha256: sha(b) })).toEqual(
      matching(/unruled parameter: IDLE_THRESHOLD_MS/)
    );
  });

  it('unreadable parameter block fails in a draft too', () =>
    expect(
      gateProblems({
        approvedTexts: [],
        protocolBytes: doc({ rawParams: '{ "TICK_MS": 5000,' }),
        frozenSha256: null,
      })
    ).toEqual(matching(/^b1-params block: /)));

  it('an unrecognised banner fails', () =>
    expect(
      gateProblems({
        approvedTexts: [],
        protocolBytes: doc({ banner: 'Status: maybe' }),
        frozenSha256: null,
      })
    ).toEqual(matching(/protocol banner not recognised/)));
});

describe('readBanner', () => {
  it('banner: draft', () => expect(readBanner(text(doc()))).toEqual({ state: 'draft' }));

  it('banner: frozen', () =>
    expect(readBanner(text(doc({ banner: FROZEN })))).toEqual({ state: 'frozen' }));

  it('banner: two Status lines is unknown', () =>
    expect(readBanner(text(doc({ body: `${FROZEN}\nquoted at the start of a line` }))).state).toBe(
      'unknown'
    ));

  it('banner: quoted mid-line is not a second banner', () =>
    expect(readBanner(text(doc({ body: 'The freeze sets `Status: FROZEN <date>`.' }))).state).toBe(
      'draft'
    ));

  it('banner: CRLF draft reads as draft', () =>
    expect(readBanner(text(doc({ eol: '\r\n' }))).state).toBe('draft'));

  it('banner: below line 10 is unknown', () => {
    const body = [...Array.from({ length: 10 }, (_, i) => `line ${i}`), DRAFT_BANNER].join('\n');
    expect(readBanner(text(doc({ banner: null, body }))).state).toBe('unknown');
  });

  it('banner: a near miss is unknown', () =>
    expect(readBanner(text(doc({ banner: 'Status: DRAFT - not frozen' }))).state).toBe('unknown'));

  it('banner: none is unknown', () =>
    expect(readBanner(text(doc({ banner: null }))).state).toBe('unknown'));
});

describe('readParams', () => {
  it('reads the draft block', () =>
    expect(readParams(text(doc()))).toEqual({ ok: true, params: DRAFT_PARAMS }));

  it('the draft fixture names exactly PARAM_KEYS', () =>
    expect(Object.keys(DRAFT_PARAMS).sort()).toEqual([...PARAM_KEYS].sort()));

  it('params: a missing key fails', () => {
    const params = { ...DRAFT_PARAMS };
    delete params.LOSS_LIMIT_SHARE;
    const r = readParams(text(doc({ params })));
    expect(r.ok).toBe(false);
    expect(r.problem).toMatch(/missing: LOSS_LIMIT_SHARE/);
  });

  it('params: an extra key fails', () => {
    const r = readParams(text(doc({ params: { ...DRAFT_PARAMS, FOO: 1 } })));
    expect(r.ok).toBe(false);
    expect(r.problem).toMatch(/unexpected: FOO/);
  });

  it('params: two blocks fail', () => {
    const second = ['```b1-params', JSON.stringify(DRAFT_PARAMS), '```'].join('\n');
    expect(readParams(text(doc({ body: second }))).ok).toBe(false);
  });

  it('params: no block fails', () =>
    expect(readParams('# A protocol\n\nStatus: DRAFT — not frozen\n').ok).toBe(false));

  it('params: an unclosed block fails', () =>
    expect(
      readParams(`# A protocol\n\n\`\`\`b1-params\n${JSON.stringify(DRAFT_PARAMS)}\n`).ok
    ).toBe(false));

  it('params: a range must be two ascending numbers', () => {
    const r = readParams(
      text(doc({ params: { ...DRAFT_PARAMS, IDLE_SENSITIVITY_RANGE_MS: [600000, 60000] } }))
    );
    expect(r.ok).toBe(false);
    expect(r.problem).toMatch(/IDLE_SENSITIVITY_RANGE_MS/);
  });

  it('params: only the range key may hold an array', () => {
    const r = readParams(text(doc({ params: { ...DRAFT_PARAMS, TICK_MS: [1, 2] } })));
    expect(r.ok).toBe(false);
    expect(r.problem).toMatch(/TICK_MS/);
  });

  it('params: a negative or non-numeric value fails', () => {
    expect(readParams(text(doc({ params: { ...DRAFT_PARAMS, QUEUE_MAX: -1 } }))).ok).toBe(false);
    expect(readParams(text(doc({ params: { ...DRAFT_PARAMS, QUEUE_MAX: '720' } }))).ok).toBe(false);
  });

  it('params: the body must be a JSON object', () =>
    expect(readParams(text(doc({ rawParams: '[5000]' }))).ok).toBe(false));
});

describe('the real consent list and protocol', () => {
  const bytes = fs.existsSync(PROTOCOL_PATH) ? fs.readFileSync(PROTOCOL_PATH) : null;
  /** The `n` of every `## P<n>. ` heading, in file order. */
  const headings = (b) =>
    b
      .toString('utf8')
      .split(/\r?\n/)
      .map((line) => /^## P(\d+)\. /.exec(line))
      .filter(Boolean)
      .map((m) => `P${m[1]}`);

  it('the gate passes on the real list, file and pin', () =>
    expect(
      gateProblems({
        approvedTexts: APPROVED_CONSENT_TEXTS,
        protocolBytes: bytes,
        frozenSha256: FROZEN_PROTOCOL_SHA256,
      })
    ).toEqual([]));

  // Holds only while the file is a draft: the freeze PR, which sets the pin, turns this into the pass with the pin.
  it('control: the same file fails the gate when a text is listed and no pin is set', () =>
    expect(
      gateProblems({
        approvedTexts: [{ version: 'x', sha256: 'a'.repeat(64) }],
        protocolBytes: bytes,
        frozenSha256: null,
      })
    ).not.toEqual([]));

  it('the sections are P1 to P15, each once, in order', () =>
    expect(headings(bytes)).toEqual(Array.from({ length: 15 }, (_, i) => `P${i + 1}`)));
});

describe('gate decision (the final review)', () => {
  it('a consent list that is not an array fails', () => {
    for (const list of [new Set(T), new Map([['v1', T[0]]]), { v1: T[0] }]) {
      expect(
        gateProblems({ approvedTexts: list, protocolBytes: doc(), frozenSha256: null })
      ).toEqual(matching(/consent list is not an array/));
    }
  });

  it('frozen with [RULING NEEDED] fails', () => {
    const b = doc({
      banner: FROZEN,
      params: allRuled,
      body: 'The estimand is open [RULING NEEDED].',
    });
    expect(gateProblems({ approvedTexts: T, protocolBytes: b, frozenSha256: sha(b) })).toEqual(
      matching(/open marker: \[RULING NEEDED\]/)
    );
  });

  it('frozen with a marker wrapped across lines fails', () => {
    const b = doc({
      banner: FROZEN,
      params: allRuled,
      body: 'The estimand is open [RULING\nNEEDED].',
    });
    expect(gateProblems({ approvedTexts: T, protocolBytes: b, frozenSha256: sha(b) })).toEqual(
      matching(/open marker: \[RULING NEEDED\]/)
    );
  });
});

describe('register §C264 (the final review’s minors)', () => {
  it('params: a duplicated key fails', () => {
    const body = JSON.stringify(DRAFT_PARAMS, null, 2).replace(
      '"TICK_MS": 5000,',
      '"TICK_MS": 5000,\n  "TICK_MS": 6000,'
    );
    const r = readParams(text(doc({ rawParams: body })));
    expect(r.ok).toBe(false);
    expect(r.problem).toMatch(/duplicate: TICK_MS/);
  });

  it('banner: an impossible frozen date is unknown', () => {
    expect(readBanner(text(doc({ banner: 'Status: FROZEN 2027-13-45' }))).state).toBe('unknown');
    expect(readBanner(text(doc({ banner: 'Status: FROZEN 2027-02-29' }))).state).toBe('unknown');
    expect(readBanner(text(doc({ banner: 'Status: FROZEN 2028-02-29' }))).state).toBe('frozen'); // a leap day
  });

  it('params: a share must lie in [0, 1]', () => {
    const r = readParams(text(doc({ params: { ...allRuled, LOSS_LIMIT_SHARE: 1.5 } })));
    expect(r.ok).toBe(false);
    expect(r.problem).toMatch(/LOSS_LIMIT_SHARE/);
    expect(readParams(text(doc({ params: { ...allRuled, LOSS_LIMIT_SHARE: 0 } }))).ok).toBe(true);
    expect(readParams(text(doc({ params: { ...allRuled, LOSS_LIMIT_SHARE: 1 } }))).ok).toBe(true);
  });

  it('params: counts and durations must be positive whole numbers', () => {
    for (const bad of [
      { TICK_MS: 0 },
      { QUEUE_MAX: 2.5 },
      { CELL_FLOOR: 0 },
      { IDLE_SENSITIVITY_RANGE_MS: [0, 600000] },
    ]) {
      const r = readParams(text(doc({ params: { ...allRuled, ...bad } })));
      expect(r.ok, JSON.stringify(bad)).toBe(false);
      expect(r.problem).toMatch(new RegExp(Object.keys(bad)[0]));
    }
  });

  it('the gate passes a CRLF draft and a CRLF frozen file pinned to its own bytes', () => {
    expect(
      gateProblems({ approvedTexts: [], protocolBytes: doc({ eol: '\r\n' }), frozenSha256: null })
    ).toEqual([]);
    const b = doc({ banner: FROZEN, params: allRuled, eol: '\r\n' });
    expect(gateProblems({ approvedTexts: T, protocolBytes: b, frozenSha256: sha(b) })).toEqual([]);
  });

  it('git converts no line endings anywhere under docs/research/', () => {
    const repo = path.join(path.dirname(PROTOCOL_PATH), '..', '..');
    const rels = [
      'docs/research/b1-measurement-protocol.md',
      'docs/research/README.md',
      'docs/research/amendments/x.md',
    ];
    const out = spawnSync('git', ['-C', repo, 'check-attr', 'text', '--', ...rels], {
      encoding: 'utf8',
    });
    expect(out.status).toBe(0);
    expect(out.stdout.trim().split('\n')).toEqual(rels.map((r) => `${r}: text: unset`));
  });
});
