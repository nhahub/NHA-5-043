const { body, param } = require("express-validator");

const validate = require("../middlewares/validateErrors.middleware");

const venueIdParam = param("venueId")
  .isInt({ min: 1, max: 2147483647 })
  .withMessage("validation.invalidVenueId");

exports.venueIdValidator = [venueIdParam, validate];

exports.addReviewValidator = [
  venueIdParam,
  body("rating")
    .notEmpty()
    .withMessage("validation.ratingRequired")
    .isInt({ min: 1, max: 5 })
    .withMessage("validation.ratingRange")
    .toInt(),
  body("comment")
    .optional({ values: "falsy" })
    .trim()
    .isLength({ max: 500 })
    .withMessage("validation.commentLength"),
  validate,
];
