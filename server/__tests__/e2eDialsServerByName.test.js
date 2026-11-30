/**
 * The E2E specs reach the E2E server by the name `localhost`, never by a loopback address.
 *
 * The E2E server listens on the NAME localhost (config.host). On a machine whose localhost resolves to ::1 first, the
 * GitHub runner among them, it binds ::1 alone, so a spec that dials 127.0.0.1:3456 is refused there while passing on
 * a box that maps localhost to 127.0.0.1 only. Measured on B1 PR 2's CI (2026-11-30): the activity-ticks spec's
 * loopback proxy dialled 127.0.0.1:3456 and both of its tests failed on CI, green locally. Dialling the name resolves
 * it as the server did when it bound.
 *
 * Caught: a URL to a loopback address on port 3456; connect/createConnection/request(3456, '<loopback>'); an object
 * literal holding a loopback `host` or `hostname` and `port: 3456`. Not caught: a port held in a variable. Binding a
 * loopback address (a test's own server or proxy) and dialling a proxy on its own port are not dials to the E2E
 * server, and pass.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const E2E_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'e2e');
const LOOPBACK = String.raw`(?:127\.0\.0\.1|\[?::1\]?)`;
const URL_DIAL = new RegExp(String.raw`\b(?:https?|wss?)://(?:127\.0\.0\.1|\[::1\]):3456\b`);
const POSITIONAL_DIAL = new RegExp(
  String.raw`\b(?:connect|createConnection|request)\(\s*3456\s*,\s*['"\x60]${LOOPBACK}['"\x60]`
);
const HOST_PROP = new RegExp(
  String.raw`\b(?:host|hostname)\s*:\s*['"\x60]${LOOPBACK}['"\x60]`,
  'g'
);
const PORT_PROP = /\bport\s*:\s*['"`]?3456\b/;

/** The text of the innermost `{ … }` around `index`, by brace counting (balanced code; `${…}` pairs balance too). */
function enclosingObject(source, index) {
  let depth = 0;
  let start = -1;
  for (let i = index; i >= 0; i -= 1) {
    if (source[i] === '}') depth += 1;
    else if (source[i] === '{') {
      if (depth === 0) {
        start = i;
        break;
      }
      depth -= 1;
    }
  }
  if (start < 0) return '';
  depth = 0;
  for (let i = start; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  return source.slice(start);
}

/**
 * Every place `source` dials port 3456 by a loopback address, as 1-based line numbers.
 * @param {string} source
 * @returns {number[]}
 */
function loopbackDials(source) {
  const lineOf = (index) => source.slice(0, index).split('\n').length;
  const lines = new Set();
  source.split('\n').forEach((line, i) => {
    if (URL_DIAL.test(line) || POSITIONAL_DIAL.test(line)) lines.add(i + 1);
  });
  for (const m of source.matchAll(HOST_PROP)) {
    if (PORT_PROP.test(enclosingObject(source, m.index))) lines.add(lineOf(m.index));
  }
  return [...lines].sort((a, b) => a - b);
}

/** Every .js file under server/e2e, helpers and config included. */
function e2eFiles(dir = E2E_DIR) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : e2eFiles(p);
    return entry.name.endsWith('.js') ? [p] : [];
  });
}

describe('E2E specs dial the E2E server by name, never by a loopback address', () => {
  it('no file under server/e2e dials port 3456 by 127.0.0.1 or ::1', () => {
    const files = e2eFiles();
    // Control: the walk found the specs, the tick proxy's among them.
    expect(files.length).toBeGreaterThan(30);
    expect(files.some((f) => f.endsWith(path.join('e2e', 'activity-ticks.spec.js')))).toBe(true);
    const found = files.flatMap((f) =>
      loopbackDials(fs.readFileSync(f, 'utf8')).map(
        (line) => `${path.relative(E2E_DIR, f)}:${line}`
      )
    );
    expect(found).toEqual([]);
  });

  describe('the detector', () => {
    it.each([
      [
        'the tick proxy as B1 PR 2 first wrote it',
        "const upstream = http.request(\n  {\n    host: '127.0.0.1',\n    port: 3456,\n    method: req.method,\n  },\n  (up) => {}\n);",
        [3],
      ],
      ['an IPv6 host, port first', "http.request({ port: 3456, hostname: '::1' });", [1]],
      ['a bracketed IPv6 host', "net.connect({ host: '[::1]', port: '3456' });", [1]],
      ['a URL to 127.0.0.1', "await fetch('http://127.0.0.1:3456/api/health');", [1]],
      ['a URL to [::1]', 'await page.goto(`http://[::1]:3456/editor`);', [1]],
      ['a websocket URL', "new WebSocket('ws://127.0.0.1:3456/live');", [1]],
      ['a positional connect', "net.connect(3456, '127.0.0.1');", [1]],
    ])('catches %s', (_name, source, lines) => {
      expect(loopbackDials(source)).toEqual(lines);
    });

    it.each([
      ['the fixed tick proxy (dials the name)', "http.request({ host: 'localhost', port: 3456 });"],
      ['the baseURL by name', "use: { baseURL: 'http://localhost:3456' }"],
      ["a test's own proxy binding a loopback address", "proxy.listen(0, '127.0.0.1', () => {});"],
      [
        'the browser dialling that proxy on its own port',
        'proxy: { server: `http://127.0.0.1:${port}` },',
      ],
      ['a loopback host for another server', "http.request({ host: '127.0.0.1', port: 8080 });"],
      [
        'a loopback host and port 3456 in different objects',
        "const a = { host: '127.0.0.1', port: 9 };\nconst b = { host: 'localhost', port: 3456 };",
      ],
      [
        'prose in a comment',
        '// a proxy dialling 127.0.0.1 was refused (port 3456 is the E2E server)',
      ],
    ])('passes %s', (_name, source) => {
      expect(loopbackDials(source)).toEqual([]);
    });
  });
});
