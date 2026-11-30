/**
 * Research traffic has its own rate-limit bucket (B1 PR 2, task 11b). A ticking tab POSTs every few seconds and
 * editors behind one school NAT share an IP, so ticks must never spend the budget an editor's saves depend on.
 * An in-process app built from the two factories, one client IP, a small maxRequests.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const express = require('express');
const cookieParser = require('cookie-parser');

const MAX = 2;
const CAP = MAX * 5; // research cap: an authenticated user's general cap

let server;
let base;

beforeEach(async () => {
  const { createGeneralLimiter, createResearchLimiter } = require('../middleware/rateLimits');
  const config = { rateLimit: { windowMs: 60_000, maxRequests: MAX } };
  const app = express();
  app.use(cookieParser()); // before the general limiter, as index.js mounts it: the 5x arm reads req.cookies
  app.use(createGeneralLimiter(config));
  app.use('/api/research', createResearchLimiter(config));
  app.use((req, res) => res.json({ ok: true }));
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

afterEach(async () => {
  await new Promise((resolve) => server.close(resolve));
});

const post = async (p) => (await fetch(base + p, { method: 'POST' })).status;
const get = async (p, headers = {}) => (await fetch(base + p, { headers })).status;

/** POST `n` times; resolves to the statuses, in order. */
async function exhaust(p, n) {
  const statuses = [];
  for (let i = 0; i < n; i++) statuses.push(await post(p));
  return statuses;
}

describe('rate-limit buckets', () => {
  it('research requests do not use the general bucket', async () => {
    await exhaust('/api/research/ticks', CAP);
    expect(await get('/api/other')).toBe(200);
  });

  it('research requests are capped by their own bucket: CAP answer 200, the next 429', async () => {
    expect(await exhaust('/api/research/ticks', CAP)).toEqual(Array(CAP).fill(200));
    expect(await post('/api/research/ticks')).toBe(429);
  });

  it('the general limiter still caps other traffic', async () => {
    await exhaust('/api/other', MAX);
    expect(await get('/api/other')).toBe(429);
  });

  it('a mixed-case research path counts as research', async () => {
    await exhaust('/API/RESEARCH/ticks', CAP);
    expect(await get('/api/other')).toBe(200);
  });

  it('a mixed-case research path is capped by the research bucket', async () => {
    await exhaust('/API/RESEARCH/ticks', CAP);
    expect(await post('/api/research/ticks')).toBe(429);
  });
});

describe('the general limiter gives a signed-in caller five times the limit', () => {
  const gets = async (n, headers) => {
    const statuses = [];
    for (let i = 0; i < n; i++) statuses.push(await get('/api/other', headers));
    return statuses;
  };

  it('with an auth_token cookie, MAX x 5 requests answer 200 and the next 429', async () => {
    const signedIn = { cookie: 'auth_token=x' };
    expect(await gets(MAX * 5, signedIn)).toEqual(Array(MAX * 5).fill(200));
    expect(await get('/api/other', signedIn)).toBe(429);
  });

  it('control: without the cookie, MAX requests answer 200 and the next 429', async () => {
    expect(await gets(MAX)).toEqual(Array(MAX).fill(200));
    expect(await get('/api/other')).toBe(429);
  });
});

describe('the research bucket meters only the session and tick POSTs (§7.2, §7.5)', () => {
  it('with the research bucket exhausted by tick POSTs, a withdrawal from the same IP is not refused', async () => {
    await exhaust('/api/research/ticks', CAP);
    expect(await post('/api/research/ticks')).toBe(429); // the bucket is full
    expect(await post('/api/research/consent/withdraw')).not.toBe(429);
  });

  it('the consent routes are metered by the general bucket: with it exhausted, a withdrawal is refused', async () => {
    await exhaust('/api/other', MAX);
    expect(await post('/api/research/consent/withdraw')).toBe(429);
  });

  it('isTickRequest: POST to the two routes only, from baseUrl + path, any case, one trailing slash', () => {
    const { isTickRequest } = require('../middleware/rateLimits');
    const req = (method, baseUrl, p) => ({ method, baseUrl, path: p });
    expect(
      [
        req('POST', '', '/api/research/ticks'),
        req('POST', '/API/RESEARCH', '/Session'),
        req('POST', '/api/research', '/ticks/'),
        req('GET', '', '/api/research/ticks'),
        req('POST', '/api/research', '/consent/withdraw'),
        req('POST', '', '/api/researchers/ticks'),
        req('POST', '/api/research', '/'),
      ].map(isTickRequest)
    ).toEqual([true, true, true, false, false, false, false]);
  });

  it('session POSTs share the research bucket with tick POSTs, in any letter case, and spend none of the general one', async () => {
    await exhaust('/api/research/session', CAP / 2);
    await exhaust('/API/Research/Session', CAP / 2);
    expect(await post('/api/research/ticks')).toBe(429);
    expect(await get('/api/other')).toBe(200);
  });
});
