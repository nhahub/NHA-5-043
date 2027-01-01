const { param, query } = require("express-validator");

const validate = require("../middlewares/validateErrors.middleware");

const SPORTS = ["football", "padel", "basketball", "tennis", "squash", "volleyball"];

exports.getFavoritesValidator = [
  query("sport")
    .optional()
    .isIn(SPORTS)
    .withMessage({ key: "validation.sportOneOf", params: { values: SPORTS.join(", ") } }),
  validate,
];

exports.venueIdValidator = [
  param("venueId")
    .isInt({ min: 1, max: 2147483647 })
    .withMessage("validation.invalidVenueId"),
  validate,
];
