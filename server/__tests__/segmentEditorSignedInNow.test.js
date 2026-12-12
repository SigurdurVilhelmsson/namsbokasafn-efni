/**
 * §C218: the segment editor asks who is signed in NOW (userStorage.signedInNow()) in two places, because the id
 * userStorage memoised at load can be stale (someone else signed in since, in this tab or another):
 *
 * - when it opens a unit (loadModule): someone else or nobody → reload before anything opens; could not ask → open,
 *   restore no draft (segment or figure);
 * - when a page is restored from the back-forward cache (a `pageshow` listener): someone else or nobody → reload.
 *
 * The listener runs here on its own source, sliced out of segment-editor.js. No E2E can reach it: in this repo's
 * Playwright (1.65.1) Chromium never restores a page from the back-forward cache. Measured 2026-12-12 on the editor
 * page: `persisted` stayed false with Playwright's own launch flags (Chromium names BackForwardCacheDisabledByCommandLine)
 * and also with --disable-back-forward-cache removed (BackForwardCacheDisabledForDelegate).
 *
 * loadModule's behaviour is server/e2e/drafts-per-person.spec.js's. The pins below hold only its order, which E2E does
 * not run under `npm test`.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const serverDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(serverDir, 'public', 'js', 'segment-editor.js'), 'utf-8');

/** The source from `from` up to (not including) `to`, which must follow it. */
function between(from, to) {
  const start = src.indexOf(from);
  expect(start).toBeGreaterThan(-1);
  const end = src.indexOf(to, start);
  expect(end).toBeGreaterThan(start);
  return src.slice(start, end);
}

/** Whole-line `//` comments removed, so the pins judge code, not the prose explaining it. */
const code = (text) =>
  text
    .split('\n')
    .filter((l) => !/^\s*\/\//.test(l))
    .join('\n');

/**
 * The pageshow listener, built from its own source with a stand-in userStorage (the page learned `learned`; asked now,
 * it answers `now`) and a stand-in window whose reload is counted.
 */
function restoredPage({ learned, now }) {
  const calls = { asked: 0, reloads: 0 };
  const userStorage = {
    userId: () => learned,
    signedInNow: async () => {
      calls.asked++;
      return now;
    },
  };
  const win = {
    location: {
      reload: () => {
        calls.reloads++;
      },
    },
  };
  const listener = new Function(
    'userStorage',
    'window',
    `${between('function signedInChanged(', 'async function loadModule(')}
     ${between('function askAgainOnRestore(', "window.addEventListener('pageshow', askAgainOnRestore);")}
     return askAgainOnRestore;`
  )(userStorage, win);
  return { listener, calls };
}

describe('a page restored from the back-forward cache asks again who is signed in', () => {
  it('someone else signed in: it reloads', async () => {
    const { listener, calls } = restoredPage({ learned: '1', now: '2' });
    await listener({ persisted: true });
    expect(calls).toEqual({ asked: 1, reloads: 1 });
  });
  it('nobody signed in: it reloads (the reloaded page goes to sign-in)', async () => {
    const { listener, calls } = restoredPage({ learned: '1', now: null });
    await listener({ persisted: true });
    expect(calls).toEqual({ asked: 1, reloads: 1 });
  });
  it('the same person: it asks, and stays', async () => {
    const { listener, calls } = restoredPage({ learned: '1', now: '1' });
    await listener({ persisted: true });
    expect(calls).toEqual({ asked: 1, reloads: 0 });
  });
  it('it could not ask: it stays', async () => {
    const { listener, calls } = restoredPage({ learned: '1', now: undefined });
    await listener({ persisted: true });
    expect(calls).toEqual({ asked: 1, reloads: 0 });
  });
  it('an ordinary load (not from the cache): it does not ask', async () => {
    const { listener, calls } = restoredPage({ learned: '1', now: '2' });
    await listener({ persisted: false });
    expect(calls).toEqual({ asked: 0, reloads: 0 });
  });
  it('a page that never learned anyone: it does not ask', async () => {
    const { listener, calls } = restoredPage({ learned: null, now: '2' });
    await listener({ persisted: true });
    expect(calls).toEqual({ asked: 0, reloads: 0 });
  });
  it('the listener is registered for pageshow, once', () => {
    const registrations = code(src).match(/addEventListener\('pageshow',[^)]*\)/g);
    expect(registrations).toEqual(["addEventListener('pageshow', askAgainOnRestore)"]);
  });
});

describe('opening a unit asks who is signed in now, before anything opens (order pins)', () => {
  const load = code(between('async function loadModule(', 'async function loadTermData('));

  it('it asks after learning the id and before fetching the unit, and on a change reloads and returns', () => {
    const ready = load.indexOf('await userStorage.ready()');
    const ask = load.search(
      /const now = await userStorage\.signedInNow\(\);\s*if \(signedInChanged\(now\)\) \{\s*window\.location\.reload\(\);\s*return;\s*\}/
    );
    const fetchUnit = load.indexOf('moduleData = await fetchJson(');
    expect([ready > -1, ask > ready, fetchUnit > ask]).toEqual([true, true, true]);
  });
  it('could not ask: the segment draft restore is skipped', () => {
    expect(load.match(/(?:if \(restoreDrafts\) )?restoreDraft\(\);/g)).toEqual([
      'if (restoreDrafts) restoreDraft();',
    ]);
  });
  it('could not ask: loadFigures is told not to restore a figure draft', () => {
    expect(load.match(/loadFigures\([^)]*\)/g)).toEqual([
      'loadFigures(moduleId, { restoreFigureDraft: restoreDrafts })',
    ]);
  });
  it('loadFigures restores a figure draft only when told to, and is not told by default', () => {
    const figures = code(between('async function loadFigures(', 'function figSaveDraft('));
    expect([
      /restoreFigureDraft = false/.test(figures),
      figures.match(/[^\n]*figRestoreDraft\(figures\);/g),
    ]).toEqual([true, ['      if (!preserve && restoreFigureDraft) figRestoreDraft(figures);']]);
  });
  it('signedInChanged: someone else or nobody is a change; the same person or no answer is not', () => {
    const changed = new Function(
      'userStorage',
      `${between('function signedInChanged(', 'async function loadModule(')} return signedInChanged;`
    )({ userId: () => '1' });
    expect([changed('2'), changed(null), changed('1'), changed(undefined)]).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });
});
