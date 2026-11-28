// status + code, the swap routes turn it into { error: { code, message } }
const DEFAULT_CODES = { 400: 'VALIDATION_ERROR', 403: 'FORBIDDEN', 404: 'NOT_FOUND', 409: 'SWAP_NOT_ALLOWED' };

class HttpError extends Error {
  constructor(status, message, code = DEFAULT_CODES[status]) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

module.exports = { HttpError };
