/**
 * @param {import('express').Response} res
 * @param {number} status
 * @param {string} code
 * @param {string} message
 * @param {Record<string, unknown>} [extra]
 */
function sendError(res, status, code, message, extra = {}) {
  if (res.headersSent) return;
  res.status(status).json({
    error: true,
    code,
    message,
    ...extra,
  });
}

class AppError extends Error {
  /**
   * @param {string} code
   * @param {number} httpStatus
   * @param {string} message
   * @param {Record<string, unknown>} [extra]
   */
  constructor(code, httpStatus, message, extra = {}) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.httpStatus = httpStatus;
    this.extra = extra;
  }
}

function isAppError(err) {
  return err instanceof AppError;
}

module.exports = { sendError, AppError, isAppError };
