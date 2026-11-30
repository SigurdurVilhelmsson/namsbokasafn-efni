/**
 * The app's last error handler (middleware/errorHandler.js), called directly.
 *
 * Its generic branch has a security job: an error with no status, or a 5xx, must not show its
 * message to the client, because that message can be internal text (an SQLite error, a file
 * path). A 4xx passes its name and message through on purpose; that case is the control, so a
 * handler that hid everything could not pass. The two multer branches are checked with multer's
 * own MulterError here, and over a real socket in multerUploadRoutes.test.js.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { errorHandler } = require('../middleware/errorHandler');
const { MulterError } = require('multer');
const logger = require('../lib/logger');
const { isResearchPath } = require('../lib/researchLogRules');

const SECRET = 'SQLITE_CONSTRAINT at /srv/app/pipeline-output/sessions.db';

/** Run the handler on `err` and return what it sent. */
function handle(err) {
  const sent = {};
  const res = {
    status(code) {
      sent.status = code;
      return this;
    },
    json(body) {
      sent.body = body;
      return this;
    },
  };
  errorHandler(err, { method: 'POST', path: '/api/probe' }, res, () => {
    sent.calledNext = true;
  });
  return sent;
}

describe('errorHandler', () => {
  it('is an Express error handler: four parameters', () => {
    expect(errorHandler.length).toBe(4);
  });

  it('answers an error with no status with a 500 that hides its message', () => {
    expect(handle(new Error(SECRET))).toEqual({
      status: 500,
      body: { error: 'Internal Server Error', message: 'An unexpected error occurred' },
    });
  });

  it('hides the message of a 5xx that carries its own status', () => {
    const err = Object.assign(new Error(SECRET), { status: 503 });
    expect(JSON.stringify(handle(err))).not.toContain('SQLITE');
  });

  it('passes a 4xx through with its name and message (the control)', () => {
    const err = Object.assign(new Error('Ógild bók'), { status: 404, name: 'NotFoundError' });
    expect(handle(err)).toEqual({
      status: 404,
      body: { error: 'NotFoundError', message: 'Ógild bók' },
    });
  });

  it("answers multer's LIMIT_FILE_SIZE with 413, naming the limit the error carries", () => {
    // middleware/upload.js stamps each route's own limit on the error.
    const err = Object.assign(new MulterError('LIMIT_FILE_SIZE', 'file'), {
      limitBytes: 5 * 1024 * 1024,
    });
    expect(handle(err)).toEqual({
      status: 413,
      body: { error: 'File Too Large', message: 'Uploaded file exceeds the size limit (5 MB)' },
    });
  });

  // Each limit is written exactly; none is rounded, so none can read as larger than it is.
  for (const [limitBytes, shown] of [
    [10 * 1024 * 1024, '10 MB'],
    [1.5 * 1024 * 1024, '1.5 MB'],
    [2.75 * 1024 * 1024, '2816 KB'], // not "2.8 MB", which is above the limit
    [100 * 1024, '100 KB'],
    [1_500_000, '1500000 bytes'], // not "1.4 MB", nor a whole number of KB
    // A float test of "one decimal of MB" reads this as 2147483648.3 MB; it is not.
    [2 ** 51 + 314573, '2251799813999821 bytes'],
  ]) {
    it(`writes a limit of ${limitBytes} bytes as "${shown}"`, () => {
      const err = Object.assign(new MulterError('LIMIT_FILE_SIZE', 'file'), { limitBytes });
      expect(handle(err).body.message).toBe(`Uploaded file exceeds the size limit (${shown})`);
    });
  }

  it('names no number when the error carries no limit, rather than guess one', () => {
    expect(handle(new MulterError('LIMIT_FILE_SIZE', 'file'))).toEqual({
      status: 413,
      body: { error: 'File Too Large', message: 'Uploaded file exceeds the size limit' },
    });
  });

  it("answers multer's LIMIT_UNEXPECTED_FILE with 400", () => {
    expect(handle(new MulterError('LIMIT_UNEXPECTED_FILE', 'files'))).toEqual({
      status: 400,
      body: { error: 'Invalid Upload', message: 'Unexpected field in upload' },
    });
  });

  it('ends the request itself: it never passes the error on', () => {
    expect(handle(new Error(SECRET)).calledNext).toBeUndefined();
  });
});

describe('errorHandler logs no request body and no parse message (§C268; research paths, spec §7.14)', () => {
  afterEach(() => vi.restoreAllMocks());

  const run = (path, err) => {
    const spy = vi.spyOn(logger, 'error').mockImplementation(() => {});
    const res = { status: () => res, json: () => res };
    errorHandler(err, { method: 'POST', path }, res, () => {});
    return spy.mock.calls;
  };
  const parseError = () =>
    Object.assign(new SyntaxError('Unexpected token \'a\', "abc" is not valid JSON'), {
      type: 'entity.parse.failed',
      status: 400,
      body: 'abc-RAW-BODY',
    });

  it('omits the path, the error object and the message for a research path', () => {
    const calls = run('/api/research/ticks', parseError());
    expect(calls).toEqual([
      [
        { method: 'POST', errType: 'entity.parse.failed', errorCode: undefined, status: 400 },
        'Unhandled request error',
      ],
    ]);
  });

  it('a parse error on any other path is logged with its path and kind, without the error object (§C268)', () => {
    expect(run('/api/probe', parseError())).toEqual([
      [
        {
          method: 'POST',
          path: '/api/probe',
          errType: 'entity.parse.failed',
          errorCode: undefined,
          status: 400,
        },
        'Unhandled request error',
      ],
    ]);
  });

  it('an error carrying a request body is logged without it, whatever its type (§C268)', () => {
    const err = Object.assign(new Error('carries a body'), { status: 400, body: 'abc-RAW-BODY' });
    const calls = run('/api/probe', err);
    expect(calls).toEqual([
      [
        { method: 'POST', path: '/api/probe', errType: 'Error', errorCode: undefined, status: 400 },
        'Unhandled request error',
      ],
    ]);
  });

  // A handler mounted inside a router sees req.path without the router's mount prefix: only originalUrl then names
  // the research path. Each case's req.path alone ('/ticks') is not a research path.
  it.each([
    ['a parse error', parseError],
    ["a route's own error", () => Object.assign(new Error('route failed'), { status: 500 })],
  ])(
    '%s on a research path named only by originalUrl logs no path and no error object',
    (_label, makeError) => {
      const spy = vi.spyOn(logger, 'error').mockImplementation(() => {});
      const res = { status: () => res, json: () => res };
      const err = makeError();
      errorHandler(
        err,
        { method: 'POST', path: '/ticks', originalUrl: '/api/research/ticks?x=1' },
        res,
        () => {}
      );
      expect(spy.mock.calls).toHaveLength(1);
      const [logged] = spy.mock.calls[0];
      expect(logged).not.toHaveProperty('path');
      expect(logged).not.toHaveProperty('err');
      expect(logged).toMatchObject({ method: 'POST', status: err.status });
    }
  );

  it("control: a route's own error (no parser type, no body) keeps its error object and path", () => {
    const err = Object.assign(new Error('route failed'), { status: 500 });
    expect(run('/api/probe', err)).toEqual([
      [{ err, method: 'POST', path: '/api/probe' }, 'Unhandled request error'],
    ]);
  });
});

describe('isResearchPath', () => {
  it.each([
    ['/api/research', true],
    ['/api/research/ticks', true],
    ['/API/RESEARCH/ticks', true],
    ['/Api/Research', true],
    ['/api/research/', true],
    ['/api/researchers', false],
    ['/API/RESEARCHERS', false],
    ['/api/health', false],
  ])('%s -> %s', (p, expected) => {
    expect(isResearchPath(p)).toBe(expected);
  });
});
