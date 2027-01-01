const { translate } = require("../config/i18n");

// `message` is a key from src/locales; it is sent in the request's language.
// Express keeps the request on res.req.
const sendSuccess = (res, data, message = "common.success", statusCode = 200, meta) =>
  res.status(statusCode).json({
    success: true,
    message: translate(res.req, message),
    data,
    ...(meta !== undefined && { meta }),
  });

module.exports = { sendSuccess };
