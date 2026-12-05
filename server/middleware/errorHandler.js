/**
 * The app's last error handler: every error a route or middleware passes to next() ends here.
 *
 * It lived inline in index.js until 2026-10-24, when it moved here unchanged so a test can mount
 * the real one: index.js starts the server when it is required, so nothing can import it. The
 * test is __tests__/multerUploadRoutes.test.js, which needs this handler because a MulterError
 * carries a `code` and no `status`: without the two branches below, Express would answer every
 * over-size or unexpected-field upload with 500. __tests__/errorHandler.test.js calls it
 * directly, and __tests__/startup.test.js checks that index.js still mounts it, last.
 *
 * The 413 names the limit of the route that refused: middleware/upload.js carries it on the
 * error as `limitBytes`. An error without one gets no number rather than a guessed one. A multer
 * fileFilter refusal reaches the generic branch below; each route's filter gives its Error
 * `status: 400`, so the client gets a 400 carrying the filter's message rather than a generic 500.
 */

const log = require('../lib/logger');
const { isResearchPath } = require('../lib/researchLogRules');

const KB = 1024;
const MB = 1024 * KB;

/**
 * A byte count written exactly, never rounded: in MB when it is a whole or one-decimal number of
 * MB, else in KB when it is a whole number of KB, else in bytes. A rounded figure could name a
 * limit above the real one, and then a file under the stated limit would be refused.
 */
function exactSize(bytes) {
  // A one-decimal number of MB is a multiple of half an MB (10 = 2 x 5, and 5 shares no factor
  // with 2^20). The tests are integer remainders, exact for every safe integer; a float test
  // such as Number.isInteger((bytes / MB) * 10) misreads some counts above 2^51.
  if (bytes % (MB / 2) === 0) return `${bytes / MB} MB`;
  if (bytes % KB === 0) return `${bytes / KB} KB`;
  return `${bytes} bytes`;
}

/** "Uploaded file exceeds the size limit (5 MB)", or no number when the error carries none. */
function fileTooLargeMessage(limitBytes) {
  if (!Number.isSafeInteger(limitBytes) || limitBytes <= 0) {
    return 'Uploaded file exceeds the size limit';
  }
  return `Uploaded file exceeds the size limit (${exactSize(limitBytes)})`;
}

// Error handler (next is required by Express error handler signature)
function errorHandler(err, req, res, _next) {
  // No line holds a request body or a parse message, on any path (§C268). A body parser's failure carries `type`
  // (entity.parse.failed, entity.too.large, ...) and, for a parse failure, the raw request body in `err.body`; the
  // logger's error serializer writes an error's own properties, and Node's JSON parse message quotes part of the
  // input. So such an error, and any error carrying a `body`, is logged by its kind and status alone. A route's own
  // error keeps its error object, for debugging. A research path also logs no path and no error object (§7.14).
  // At the app-level mount req.path is already the full path (Express restores a router's mount prefix before the
  // error leaves it); originalUrl also covers a handler mounted inside a router or a rewritten req.url, so both are
  // checked. On a privacy guard an extra check is the safe direction.
  const kind = {
    method: req.method,
    errType: err.type || err.name,
    errorCode: err.code,
    status: err.status,
  };
  const fullPath = typeof req.originalUrl === 'string' ? req.originalUrl.split('?')[0] : req.path;
  const carriesBody =
    typeof err.type === 'string' || Object.prototype.hasOwnProperty.call(err, 'body');
  // A client that disconnects before its request body arrives (the body parser's `request.aborted`)
  // is not a server error, so it is logged at warn under its own message and the ERROR channel keeps
  // meaning "the server failed" (§C285, from C23). It carries `type`, so it takes the same no-body
  // shaping as any parser error. Keyed on `type`, not on `code: 'ECONNABORTED'`, which an outbound
  // HTTP client also gives its own timeouts, a server-side failure. multer's own abort (a bare
  // `Error('Request aborted')`) is not matched and stays at error.
  const clientAborted = err.type === 'request.aborted';
  const write = clientAborted ? log.warn.bind(log) : log.error.bind(log);
  const message = clientAborted ? 'Request aborted by the client' : 'Unhandled request error';
  if (isResearchPath(fullPath) || isResearchPath(req.path)) {
    write(kind, message);
  } else if (carriesBody) {
    write({ ...kind, path: req.path }, message);
  } else {
    write({ err, method: req.method, path: req.path }, message);
  }

  // Handle multer errors
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({
      error: 'File Too Large',
      message: fileTooLargeMessage(err.limitBytes),
    });
  }

  if (err.code === 'LIMIT_UNEXPECTED_FILE') {
    return res.status(400).json({
      error: 'Invalid Upload',
      message: 'Unexpected field in upload',
    });
  }

  const statusCode = err.status || 500;
  // Only expose error details for client errors (4xx), never for server errors (5xx)
  const isClientError = statusCode >= 400 && statusCode < 500;
  res.status(statusCode).json({
    error: isClientError ? err.name || 'Error' : 'Internal Server Error',
    message: isClientError ? err.message || 'An error occurred' : 'An unexpected error occurred',
  });
}

module.exports = { errorHandler };
