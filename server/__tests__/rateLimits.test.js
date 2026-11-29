/**
 * Research traffic has its own rate-limit bucket (B1 PR 2, task 11b). A ticking tab POSTs every few seconds and
 * editors behind one school NAT share an IP, so ticks must never spend the budget an editor's saves depend on.
 * An in-process app built from the two factories, one client IP, a small maxRequests.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const express = require('express');

const MAX = 2;
const CAP = MAX * 5; // research cap: an authenticated user's general cap

let server;
let base;

beforeEach(async () => {
  const { createGeneralLimiter, createResearchLimiter } = require('../middleware/rateLimits');
  const config = { rateLimit: { windowMs: 60_000, maxRequests: MAX } };
  const app = express();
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
const get = async (p) => (await fetch(base + p)).status;

async function exhaust(p, n) {
  for (let i = 0; i < n; i++) await post(p);
}

describe('rate-limit buckets', () => {
  it('research requests do not use the general bucket', async () => {
    await exhaust('/api/research/ticks', CAP);
    expect(await get('/api/other')).toBe(200);
  });

  it('research requests are capped by their own bucket', async () => {
    await exhaust('/api/research/ticks', CAP);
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
