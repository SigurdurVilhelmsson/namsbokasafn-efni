/**
 * tabGuard's page-load 7-day sweep reaches every person's drafts AND their
 * queued and parked saves (§C218). Each test asserts the CONSEQUENCE on storage
 * after the real tabGuard runs, never that a literal sits in a list.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);

const DAY = 24 * 60 * 60 * 1000;

describe('tabGuard sweep over per-person keys', () => {
  let store;
  const savedGlobals = {};

  beforeEach(() => {
    store = new Map();
    const localStorage = {
      get length() {
        return store.size;
      },
      key: (i) => [...store.keys()][i] ?? null,
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    };
    for (const [name, value] of [
      ['localStorage', localStorage],
      ['window', { addEventListener() {} }],
      ['document', { addEventListener() {} }],
      ['BroadcastChannel', undefined],
    ]) {
      savedGlobals[name] = globalThis[name];
      globalThis[name] = value;
    }
  });

  afterEach(() => {
    for (const name of Object.keys(savedGlobals)) globalThis[name] = savedGlobals[name];
    delete require.cache[require.resolve('../public/js/tabGuard')];
  });

  function sweep() {
    delete require.cache[require.resolve('../public/js/tabGuard')];
    require('../public/js/tabGuard'); // runs cleanupStaleDrafts() on load
  }

  it('removes a stale scoped draft and keeps a fresh one', () => {
    const stale = 'seg-draft:u=B:bok/3/m1:t1';
    const fresh = 'seg-draft:u=B:bok/3/m1:t2';
    store.set(stale, JSON.stringify({ ts: Date.now() - 8 * DAY }));
    store.set(fresh, JSON.stringify({ ts: Date.now() }));
    sweep();
    expect(store.has(stale)).toBe(false);
    expect(store.has(fresh)).toBe(true);
  });

  it("keeps exactly the fresh item of a person's queue", () => {
    const key = 'saveRetryQueue:u=B:';
    const old = { id: 'old', createdAt: Date.now() - 8 * DAY };
    const fresh = { id: 'new', createdAt: Date.now() - 1000 };
    store.set(key, JSON.stringify([old, fresh]));
    sweep();
    expect(JSON.parse(store.get(key))).toEqual([fresh]);
  });

  it("removes a person's parked list whose items are all stale", () => {
    const key = 'saveRetryParked:u=B:';
    store.set(key, JSON.stringify([{ id: 'a', parkedAt: Date.now() - 8 * DAY }]));
    sweep();
    expect(store.has(key)).toBe(false);
  });

  it('removes a bare legacy queue whose items are all stale', () => {
    store.set('saveRetryQueue', JSON.stringify([{ id: 'a', createdAt: Date.now() - 8 * DAY }]));
    sweep();
    expect(store.has('saveRetryQueue')).toBe(false);
  });

  it('control: a bare legacy parked list with a fresh item stays byte for byte', () => {
    const raw = JSON.stringify([{ id: 'a', parkedAt: Date.now() - 1000 }]);
    store.set('saveRetryParked', raw);
    sweep();
    expect(store.get('saveRetryParked')).toBe(raw);
  });

  it('removes a queue that is not valid JSON', () => {
    store.set('saveRetryQueue:u=C:', 'not json');
    sweep();
    expect(store.has('saveRetryQueue:u=C:')).toBe(false);
  });

  // W4 (Task 3 F2): the sweep runs as the script loads, before window.tabGuard is assigned, and both editors read
  // tabGuard.tabId for every draft key. A storage that throws there (here the trim write, refused as a full storage
  // refuses it) must cost the sweep, never the page's tabGuard. `refused` shows the throw really happened.
  it('a storage that throws during the load-time sweep still leaves window.tabGuard defined (W4)', () => {
    const key = 'saveRetryQueue:u=B:';
    const old = { id: 'old', createdAt: Date.now() - 8 * DAY };
    const fresh = { id: 'new', createdAt: Date.now() - 1000 };
    store.set(key, JSON.stringify([old, fresh])); // one item to trim: the sweep writes the shorter list
    let refused = 0;
    globalThis.localStorage.setItem = () => {
      refused++;
      throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
    };
    try {
      sweep();
    } catch {
      // the old code throws out of the script's load; what the page has afterwards is what is asserted
    }
    expect([refused, typeof globalThis.window.tabGuard?.tabId]).toEqual([1, 'string']);
  });
});
