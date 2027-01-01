const { english, isKey } = require("../config/i18n");

/**
 * An expected error with an HTTP status.
 *
 * Pass a key from src/locales (e.g. "venue.notFound") and, when the text has
 * blanks like {{max}}, the values for them. err.message is the English text
 * (for logs and tests); errorHandler sends the text in the request's language.
 * Plain text that is not a key still works and is sent as it is.
 */
class AppError extends Error {
  constructor(key, statusCode = 500, params = {}) {
    super(english(key, params));

    if (isKey(key)) {
      this.key = key;
      this.params = params;
    }

    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.isOperational = statusCode < 500;

    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = AppError;
