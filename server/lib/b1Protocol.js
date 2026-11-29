/**
 * b1Protocol — the B1 measurement protocol's consent gate (G1.5; design
 * docs/superpowers/specs/2026-11-28-b1-measurement-protocol-ticks-calibration-design.md §6.7).
 *
 * No consent text may be listed in `APPROVED_CONSENT_TEXTS` (researchConsentText.js) while the protocol at
 * `PROTOCOL_PATH` is a draft, and a frozen protocol may never be edited. `gateProblems` decides both from the
 * consent list, the protocol file's bytes and `FROZEN_PROTOCOL_SHA256`; `server/__tests__/b1Protocol.test.js` applies
 * it to the real three, so CI holds design B-3's order (freeze first, consent after) instead of a reviewer's memory.
 *
 * - `FROZEN_PROTOCOL_SHA256` stays `null` until the freeze PR sets it to the frozen file's sha256 (design §6.5
 *   step 5). From then on the file's bytes must hash to it, whether or not a text is listed.
 * - The sha256 is over the raw bytes, so `.gitattributes` keeps `docs/research/*.md` from line-ending conversion.
 * - The gate fails closed: a missing file, an unrecognised banner or an unreadable parameter block is a problem.
 * - Nothing at runtime requires this module. It reads only what it is given; `PROTOCOL_PATH` is for the test.
 */
const crypto = require('crypto');
const path = require('path');

/** The protocol, resolved from this file, never from the working directory (CLAUDE.md § Tech Stack). */
const PROTOCOL_PATH = path.join(
  __dirname,
  '..',
  '..',
  'docs',
  'research',
  'b1-measurement-protocol.md'
);

/** Set only by the freeze PR (design §6.5 step 5): 64 lowercase hex, the frozen file's sha256. */
const FROZEN_PROTOCOL_SHA256 = null;

const DRAFT_BANNER = 'Status: DRAFT — not frozen';
const FROZEN_BANNER_RE = /^Status: FROZEN (\d{4})-(\d{2})-(\d{2})$/;
/** The banner line must sit within the file's first lines; a "Status:" line further down is not a banner. */
const BANNER_MAX_LINE = 10;
const OPEN_MARKERS = ['[RULING NEEDED]', '[PROPOSED]'];
/** Each marker as a pattern that also matches it wrapped across a line break (the file is hard-wrapped). */
const markerPattern = (marker) =>
  new RegExp(
    marker
      .split(' ')
      .map((word) => word.replace(/[[\]]/g, '\\$&'))
      .join('\\s+')
  );

/** The parameter block's keys (design §7.12, and §6.4's values that go to `b1-params`). `null` = not yet ruled. */
const PARAM_KEYS = [
  'TICK_MS',
  'TICK_IDLE_CAP_MS',
  'QUEUE_MAX',
  'BEACON_MAX_BYTES',
  'INGEST_MAX',
  'SESSION_RETRY_MS',
  'PREV_SESSIONS_MAX',
  'OUTAGE_CHECK_MS',
  'CELL_FLOOR',
  'IDLE_THRESHOLD_MS',
  'IDLE_SENSITIVITY_RANGE_MS',
  'LOOKUP_LIMIT_MS',
  'LOSS_LIMIT_SHARE',
];
const RANGE_KEY = 'IDLE_SENSITIVITY_RANGE_MS';
const PARAMS_OPEN = '```b1-params';
const PARAMS_CLOSE = '```';

const lines = (text) => text.split(/\r?\n/);

/**
 * @param {string} text
 * @returns {{ state: 'draft' | 'frozen' | 'unknown' }}
 */
function readBanner(text) {
  const at = [];
  lines(text).forEach((line, i) => {
    if (line.startsWith('Status: ')) at.push({ line, i });
  });
  if (at.length !== 1 || at[0].i >= BANNER_MAX_LINE) return { state: 'unknown' };
  if (at[0].line === DRAFT_BANNER) return { state: 'draft' };
  const frozen = FROZEN_BANNER_RE.exec(at[0].line);
  if (frozen && isCalendarDate(Number(frozen[1]), Number(frozen[2]), Number(frozen[3]))) {
    return { state: 'frozen' };
  }
  return { state: 'unknown' };
}

/** True only for a date that exists (so 2027-02-29 and 2027-13-45 are refused, 2028-02-29 is not). */
function isCalendarDate(y, m, d) {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/** Shares lie in [0, 1]; every other value is a count or a duration in ms, so a positive whole number. */
const SHARE_KEYS = ['LOSS_LIMIT_SHARE'];
const isShare = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
const isPositiveWhole = (v) => Number.isInteger(v) && v > 0;

function valueProblem(key, v) {
  if (v === null) return null;
  if (SHARE_KEYS.includes(key)) {
    return isShare(v) ? null : `${key} must be null or a share between 0 and 1`;
  }
  if (key === RANGE_KEY) {
    const ok = Array.isArray(v) && v.length === 2 && v.every(isPositiveWhole) && v[0] <= v[1];
    return ok ? null : `${key} must be null or two ascending positive whole numbers`;
  }
  return isPositiveWhole(v) ? null : `${key} must be null or a positive whole number`;
}

/**
 * Keys named more than once in the block's body. JSON.parse keeps the last of two equal keys silently. No valid value
 * is a string, so every `"name":` in a valid body is a key.
 */
function duplicateKeys(body) {
  const seen = new Map();
  for (const m of body.matchAll(/"((?:[^"\\]|\\.)*)"\s*:/g))
    seen.set(m[1], (seen.get(m[1]) || 0) + 1);
  return [...seen].filter(([, n]) => n > 1).map(([k]) => k);
}

/**
 * @param {string} text
 * @returns {{ ok: true, params: object } | { ok: false, problem: string }}
 */
function readParams(text) {
  const ls = lines(text);
  const opens = ls.reduce((acc, line, i) => (line === PARAMS_OPEN ? [...acc, i] : acc), []);
  if (opens.length !== 1)
    return { ok: false, problem: `expected one ${PARAMS_OPEN} block, found ${opens.length}` };
  const close = ls.indexOf(PARAMS_CLOSE, opens[0] + 1);
  if (close === -1) return { ok: false, problem: 'the block is not closed' };
  const body = ls.slice(opens[0] + 1, close).join('\n');
  let params;
  try {
    params = JSON.parse(body);
  } catch (err) {
    return { ok: false, problem: `not JSON (${err.message})` };
  }
  if (params === null || typeof params !== 'object' || Array.isArray(params)) {
    return { ok: false, problem: 'the body is not a JSON object' };
  }
  const keys = Object.keys(params);
  const missing = PARAM_KEYS.filter((k) => !keys.includes(k));
  const unexpected = keys.filter((k) => !PARAM_KEYS.includes(k));
  const duplicate = duplicateKeys(body);
  const problems = [
    ...(duplicate.length ? [`duplicate: ${duplicate.join(', ')}`] : []),
    ...(missing.length ? [`missing: ${missing.join(', ')}`] : []),
    ...(unexpected.length ? [`unexpected: ${unexpected.join(', ')}`] : []),
    ...PARAM_KEYS.filter((k) => keys.includes(k))
      .map((k) => valueProblem(k, params[k]))
      .filter(Boolean),
  ];
  return problems.length ? { ok: false, problem: problems.join('; ') } : { ok: true, params };
}

/**
 * The gate. Empty means it passes; otherwise every problem found, not only the first.
 * @param {{ approvedTexts: readonly object[], protocolBytes: Buffer | null, frozenSha256: string | null }} input
 * @returns {string[]}
 */
function gateProblems({ approvedTexts, protocolBytes, frozenSha256 }) {
  if (!protocolBytes) return ['protocol file missing'];
  const text = protocolBytes.toString('utf8');
  const { state } = readBanner(text);
  const params = readParams(text);
  const pinned = frozenSha256 !== null && frozenSha256 !== undefined;
  const problems = [];

  if (state === 'unknown') problems.push('protocol banner not recognised');
  if (!params.ok) problems.push(`b1-params block: ${params.problem}`);
  // Fail closed on anything but an array: a Set or a keyed object has no `.length` and would read as empty.
  if (!Array.isArray(approvedTexts)) problems.push('consent list is not an array');
  else if (approvedTexts.length > 0 && !pinned)
    problems.push('consent text listed while the protocol is not frozen');
  if (pinned) {
    if (typeof frozenSha256 !== 'string' || !/^[0-9a-f]{64}$/.test(frozenSha256)) {
      problems.push('FROZEN_PROTOCOL_SHA256 is not 64 lowercase hex');
    }
    if (state === 'draft') problems.push('FROZEN_PROTOCOL_SHA256 is set but the banner says DRAFT');
    if (crypto.createHash('sha256').update(protocolBytes).digest('hex') !== frozenSha256) {
      problems.push(
        'protocol sha256 differs from FROZEN_PROTOCOL_SHA256 (edited after the freeze?)'
      );
    }
  }
  if (state === 'frozen') {
    if (!pinned) problems.push('banner says FROZEN but FROZEN_PROTOCOL_SHA256 is not set');
    for (const marker of OPEN_MARKERS.filter((m) => markerPattern(m).test(text))) {
      problems.push(`frozen protocol still holds an open marker: ${marker}`);
    }
    if (params.ok) {
      for (const key of PARAM_KEYS.filter((k) => params.params[k] === null)) {
        problems.push(`frozen protocol has an unruled parameter: ${key}`);
      }
    }
  }
  return problems;
}

module.exports = {
  PROTOCOL_PATH,
  FROZEN_PROTOCOL_SHA256,
  DRAFT_BANNER,
  FROZEN_BANNER_RE,
  OPEN_MARKERS,
  PARAM_KEYS,
  readBanner,
  readParams,
  gateProblems,
};
