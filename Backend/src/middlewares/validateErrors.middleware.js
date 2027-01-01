const { validationResult } = require("express-validator");
const AppError = require("../utils/appError");
const { english } = require("../config/i18n");

// A rule's message is a locale key ("validation.nameRequired"), or { key, params }
// when the text has blanks to fill, like { key: "validation.venue.length", params: { min: 2 } }.
const toEntry = ({ path, msg }) =>
  msg && typeof msg === "object"
    ? { field: path, key: msg.key, params: msg.params || {} }
    : { field: path, key: msg, params: {} };

const validate = (req, res, next) => {
  const result = validationResult(req);
  if (result.isEmpty()) return next();

  const entries = result.array().map(toEntry);

  // err.message stays the English list; errorHandler translates each entry.
  const error = new AppError(
    entries.map(({ key, params }) => english(key, params)).join(", "),
    400,
  );
  error.key = "validation.failed";
  error.params = {};
  error.validationErrors = entries;

  next(error);
};

module.exports = validate;
