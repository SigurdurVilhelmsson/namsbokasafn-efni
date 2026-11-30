/**
 * §C269: express-rate-limit's own lines go to the server's logger, as an error code alone.
 *
 * Without a `logger` option the library writes its validation and store errors through `console`, around the shared
 * logger, and a validation message can quote the request's IP (an invalid `request.ip`) or the limiter's key. Every
 * limiter is created in middleware/rateLimits.js and handed a logger that writes the library's error code and name,
 * never its message. Each case drives a real limiter over HTTP with trust proxy 1, as index.js sets it.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const express = require('express');
const logger = require('../lib/logger');

const SENTINEL = 'SENTINEL-ERL-IP';
const CONFIG = { rateLimit: { windowMs: 60_000, maxRequests: 100, authMaxRequests: 5 } };
const LOG_METHODS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace'];
const CONSOLE_METHODS = ['error', 'warn', 'log', 'info'];
const SERVER_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

/** One request through `limiter` (trust proxy 1, as index.js), resolved once it is answered. */
async function through(limiter, { method = 'GET', urlPath = '/x', headers = {} } = {}) {
  const app = express();
  app.set('trust proxy', 1);
  app.use(limiter);
  app.use((_req, res) => res.end('ok'));
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  try {
    await new Promise((resolve, reject) => {
      const req = http.request(
        { host: '127.0.0.1', port: server.address().port, method, path: urlPath, headers },
        (res) => {
          res.resume();
          res.on('end', resolve);
        }
      );
      req.on('error', reject);
      req.end();
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

const spyConsole = () =>
  CONSOLE_METHODS.map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
const spyLogger = () =>
  Object.fromEntries(LOG_METHODS.map((m) => [m, vi.spyOn(logger, m).mockImplementation(() => {})]));

afterEach(() => vi.restoreAllMocks());

describe("express-rate-limit's lines (§C269)", () => {
  it('control: with no logger, the library prints the invalid IP it saw to the console', async () => {
    const { rateLimit } = require('express-rate-limit');
    const con = spyConsole();
    spyLogger();
    await through(rateLimit({ windowMs: 60_000, max: 100 }), {
      headers: { 'x-forwarded-for': SENTINEL },
    });
    const printed = con.flatMap((s) => s.mock.calls).map((args) => args.map(String).join(' '));
    expect(printed.some((line) => line.includes(SENTINEL))).toBe(true);
  });

  const factories = () => require('../middleware/rateLimits');
  const LIMITERS = [
    ['the general limiter', () => factories().createGeneralLimiter(CONFIG), {}],
    [
      'the research limiter',
      () => factories().createResearchLimiter(CONFIG),
      { method: 'POST', urlPath: '/api/research/ticks' },
    ],
    ['the auth limiter', () => factories().createAuthLimiter(CONFIG), {}],
    ['the public-submission limiter', () => factories().createPublicSubmitLimiter(), {}],
  ];

  it.each(LIMITERS)(
    '%s: an invalid IP reaches the server logger as an error code alone, and nothing reaches the console',
    async (_name, make, request) => {
      const con = spyConsole();
      const log = spyLogger();
      await through(make(), { ...request, headers: { 'x-forwarded-for': SENTINEL } });
      expect(con.map((s) => s.mock.calls.length)).toEqual([0, 0, 0, 0]);
      expect(log.error.mock.calls).toEqual([
        [
          { errorCode: 'ERR_ERL_INVALID_IP_ADDRESS', errType: 'ValidationError' },
          'express-rate-limit reported a problem',
        ],
      ]);
      const all = Object.values(log).flatMap((s) => s.mock.calls);
      expect(all).toHaveLength(1);
      expect(JSON.stringify(all)).not.toContain(SENTINEL);
    }
  );

  // Measured: this validation fires only when request.ip is the socket's address, i.e. no X-Forwarded-For was used.
  // Behind nginx, which always sets that header, neither it nor the invalid-IP one fires; a direct connection or a
  // changed proxy setup would bring them back, which is what this guards.
  it('a Forwarded header with no X-Forwarded-For reaches the server logger as its code, not the console', async () => {
    const con = spyConsole();
    const log = spyLogger();
    await through(factories().createGeneralLimiter(CONFIG), {
      headers: { forwarded: 'for=198.51.100.9' },
    });
    expect(con.map((s) => s.mock.calls.length)).toEqual([0, 0, 0, 0]);
    expect(log.error.mock.calls).toEqual([
      [
        { errorCode: 'ERR_ERL_FORWARDED_HEADER', errType: 'ValidationError' },
        'express-rate-limit reported a problem',
      ],
    ]);
  });

  it('every limiter is created in middleware/rateLimits.js: no other server file requires express-rate-limit', () => {
    const SKIP = new Set(['node_modules', '__tests__', 'e2e', 'public', '.venv', 'coverage']);
    const hits = [];
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (SKIP.has(entry.name)) continue;
        const p = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(p);
        else if (
          /\.(c?js|mjs)$/.test(entry.name) &&
          /require\(\s*['"]express-rate-limit['"]\s*\)|from\s+['"]express-rate-limit['"]/.test(
            fs.readFileSync(p, 'utf8')
          )
        ) {
          hits.push(path.relative(SERVER_DIR, p));
        }
      }
    };
    walk(SERVER_DIR);
    expect(hits).toEqual([path.join('middleware', 'rateLimits.js')]);
  });
});
