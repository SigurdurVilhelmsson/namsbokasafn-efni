/**
 * §C253 F1 ([USER] ruling 2026-12-02): api-translate checks the MT lock when it plans a run, and the
 * paid call can take minutes. A marker written in that time (an editor's first save, or a study-freeze
 * run) must stop the write: each write site re-reads the lock just before it writes, writes nothing for
 * a unit locked since the plan, and throws MT_LOCKED_DURING_RUN so the run's summary can name it.
 *
 * One test per write site (translateModule, topUpModule, rerequestModule), because a re-read added to
 * one of them protects only that one. Each runs in a temp tree; the marker is written by the real
 * lock functions from inside the stub client's paid call, which is exactly the window F1 names.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import {
  translateModule,
  topUpModule,
  rerequestModule,
  lockedDuringRunLine,
} from '../api-translate.js';
import { LAYER_DIRS } from '../lib/mt-layers.js';

const require = createRequire(import.meta.url);
const lock = require('../lib/mt-lock.cjs');

const seg = (id, text) => `<!-- SEG:${id} -->\n${text}\n\n`;
const PRIOR = {
  schemaVersion: 2,
  tool: 'api-translate',
  generatedAt: '2026-09-21T20:08:33.056Z',
  run: { runRecordVersion: 1, chars: 40, glossary: { arm: 'no-glossary', termCount: 0 } },
};

/** A stub client that runs `during()` inside its first paid call, then answers `answer(text)`. */
function client(during, answer = (t) => t.replace(/Water/g, 'Vatn')) {
  let first = true;
  return {
    translateAuto: async (text) => {
      if (first) {
        first = false;
        during();
      }
      return { text: answer(text), usage: { units: text.length, cost: 0 } };
    },
  };
}

let root, book, enPath, isPath, provPath, linksSrc, linksDest;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'lock-at-write-'));
  book = path.join(root, 'books', 'testbook');
  for (const d of [`02-for-mt/ch01`, `${LAYER_DIRS.pure}/ch01`]) {
    fs.mkdirSync(path.join(book, d), { recursive: true });
  }
  enPath = path.join(book, '02-for-mt/ch01/m1-segments.en.md');
  isPath = path.join(book, LAYER_DIRS.pure, 'ch01/m1-segments.is.md');
  provPath = path.join(book, LAYER_DIRS.pure, 'ch01/m1-provenance.json');
  linksSrc = path.join(book, '02-for-mt/ch01/m1-segments-links.json');
  linksDest = path.join(book, LAYER_DIRS.pure, 'ch01/m1-segments-links.json');
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

const editorSaves = () => lock.writeMtLock(isPath, { reason: 'editing-started', firstEditId: 1 });
const freezeRuns = () => lock.writeFreezeLock(isPath);
const caught = async (p) => {
  try {
    await p;
    return null;
  } catch (e) {
    return e;
  }
};

describe('translateModule re-reads the lock before its write (§C253 F1)', () => {
  const EN = seg('m1:para:p1', 'Water boils.');
  const OLD_IS = seg('m1:para:p1', 'Gamla þýðingin.').trimEnd();
  beforeEach(() => {
    fs.writeFileSync(enPath, EN);
    fs.writeFileSync(isPath, OLD_IS);
    fs.writeFileSync(provPath, JSON.stringify(PRIOR, null, 2) + '\n');
    fs.writeFileSync(linksSrc, '{"links":[]}\n');
  });
  const prov = () => fs.readFileSync(provPath, 'utf8');

  it('an editing lock written during the paid call: nothing is written, and it says why', async () => {
    const before = prov();
    const err = await caught(translateModule(client(editorSaves), enPath, isPath, null, false));
    expect({
      code: err && err.code,
      is: fs.readFileSync(isPath, 'utf8'),
      prov: prov() === before,
      links: fs.existsSync(linksDest),
    }).toEqual({ code: 'MT_LOCKED_DURING_RUN', is: OLD_IS, prov: true, links: false });
  });

  it('a freeze marker written during the paid call: the same refusal, naming the freeze', async () => {
    const err = await caught(translateModule(client(freezeRuns), enPath, isPath, null, false));
    expect([
      err && err.code,
      /study freeze/.test(err && err.message),
      fs.readFileSync(isPath, 'utf8'),
    ]).toEqual(['MT_LOCKED_DURING_RUN', true, OLD_IS]);
  });

  // Control: with no marker the same call writes, so the refusal above is the lock's doing.
  it('with no marker it writes as before', async () => {
    await translateModule(
      client(() => {}),
      enPath,
      isPath,
      null,
      false
    );
    expect(fs.readFileSync(isPath, 'utf8')).toContain('Vatn boils.');
  });
});

describe('topUpModule re-reads the lock before its write (§C253 F1)', () => {
  const EN = seg('m1:para:p1', 'Water boils.') + seg('m1:para:p2', 'Water freezes.');
  const OLD_IS = seg('m1:para:p1', 'Vatn sýður.').trimEnd();
  beforeEach(() => {
    fs.writeFileSync(enPath, EN);
    fs.writeFileSync(isPath, OLD_IS);
    fs.writeFileSync(provPath, JSON.stringify(PRIOR, null, 2) + '\n');
  });
  const topUp = (c) =>
    topUpModule(c, enPath, isPath, null, false, undefined, { glossaryArm: 'no-glossary' });

  it('an editing lock written during the paid call: the IS and its sidecar stay as they were', async () => {
    const before = fs.readFileSync(provPath, 'utf8');
    const err = await caught(topUp(client(editorSaves)));
    expect({
      code: err && err.code,
      is: fs.readFileSync(isPath, 'utf8'),
      prov: fs.readFileSync(provPath, 'utf8') === before,
    }).toEqual({ code: 'MT_LOCKED_DURING_RUN', is: OLD_IS, prov: true });
  });

  it('with no marker it tops up as before', async () => {
    const r = await topUp(client(() => {}));
    expect([r.toppedUp, fs.readFileSync(isPath, 'utf8').includes('m1:para:p2')]).toEqual([1, true]);
  });
});

describe('rerequestModule re-reads the lock before it writes the overlay (§C253 F1)', () => {
  const P1 = 'm1:para:p1';
  const EN = seg('m1:para:p0', 'Atoms are small.') + seg(P1, 'Water boils at one hundred degrees.');
  // p1 came back as English the first time: that is what a re-request is for.
  const IS = (
    seg('m1:para:p0', 'Frumeindir eru litlar.') + seg(P1, 'Water boils at one hundred degrees.')
  ).trimEnd();
  const overlayPath = () => path.join(book, LAYER_DIRS.selected, 'ch01', 'm1-selected.json');
  beforeEach(() => {
    fs.writeFileSync(enPath, EN);
    fs.writeFileSync(isPath, IS);
  });
  const run = (c) =>
    rerequestModule(
      c,
      { bookDir: book, chapterDir: 'ch01', stem: 'm1', ids: [P1] },
      null,
      false,
      undefined,
      {
        glossaryArm: 'no-glossary',
        commit: 'a'.repeat(40),
        runId: '20261202T160000Z-1a2b3c4d',
        now: () => new Date('2026-12-02T16:00:00.000Z'),
      }
    );
  const answer = (t) =>
    t.replace('Water boils at one hundred degrees.', 'Vatn sýður við hundrað gráður.');

  it('an editing lock written during the paid call: no overlay is written', async () => {
    const err = await caught(run(client(editorSaves, answer)));
    expect([err && err.code, fs.existsSync(overlayPath())]).toEqual([
      'MT_LOCKED_DURING_RUN',
      false,
    ]);
  });

  it('with no marker it writes the overlay as before', async () => {
    const r = await run(client(() => {}, answer));
    expect([r.accepted, fs.existsSync(overlayPath())]).toEqual([[P1], true]);
  });
});

describe('the run summary names the units locked during the run (§C253 F1)', () => {
  it('names each unit and says the paid output was not written', () => {
    expect(lockedDuringRunLine(['ch01/m1', 'ch02/m2'])).toBe(
      '  Locked during the run: 2 (ch01/m1, ch02/m2) — paid for, nothing written'
    );
  });
  it('prints nothing when no unit was locked during the run', () => {
    expect(lockedDuringRunLine([])).toBe(null);
  });
});
