const { translate, isKey } = require("../config/i18n");

/**
 * The code and text to send, in the request's language.
 * `code` is the locale key: it stays the same in every language, so a client can
 * rely on it. Text that is not a key (from a library, say) is sent as it is.
 */
const describe = (err, req, hideDetails) => {
  if (hideDetails) {
    return { code: "common.internal", message: translate(req, "common.internal") };
  }

  if (err.validationErrors) {
    const errors = err.validationErrors.map(({ field, key, params }) => ({
      field,
      ...(isKey(key) && { code: key }),
      message: translate(req, key, params),
    }));
    return {
      code: err.key,
      message: errors.map((e) => e.message).join(", "),
      errors,
    };
  }

  if (err.key) {
    return { code: err.key, message: translate(req, err.key, err.params) };
  }

  if (!err.message) {
    return { code: "common.requestFailed", message: translate(req, "common.requestFailed") };
  }

  return { message: err.message };
};

const errorHandler = (err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  if (err.name === "MulterError") {
    err.statusCode = err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
    // Multer's own English text ("File too large") has a translation under upload.multer.
    if (isKey(`upload.multer.${err.code}`)) err.key = `upload.multer.${err.code}`;
  }

  const requestedStatus = err.statusCode || err.status || 500;

  const statusCode =
    Number.isInteger(requestedStatus) &&
    requestedStatus >= 400 &&
    requestedStatus <= 599
      ? requestedStatus
      : 500;

  const isDevelopment = process.env.NODE_ENV === "development";

  const { code, message, errors } = describe(
    err,
    req,
    statusCode >= 500 && !isDevelopment,
  );

  const response = {
    success: false,
    error: {
      ...(code && { code }),
      message,
      ...(errors && { errors }),
    },
  };

  if (isDevelopment) {
    response.error.details = {
      name: err.name,
      stack: err.stack,
    };
  }

  if (statusCode >= 500) {
    console.error(err);
  } else {
    // Logs stay in English (err.message), whatever the user's language.
    console.warn(
      `${req.method} ${req.originalUrl} - ${statusCode} - ${err.message || message}`,
    );
  }

  return res.status(statusCode).json(response);
};

module.exports = errorHandler;
