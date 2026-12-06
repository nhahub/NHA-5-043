const { body, param } = require("express-validator");

const validate = require("../middlewares/validateErrors.middleware");

const venueIdParam = param("venueId")
  .isInt({ min: 1, max: 2147483647 })
  .withMessage("Invalid venueId");

exports.venueIdValidator = [venueIdParam, validate];

exports.addReviewValidator = [
  venueIdParam,
  body("rating")
    .notEmpty()
    .withMessage("rating is required")
    .isInt({ min: 1, max: 5 })
    .withMessage("rating must be a whole number from 1 to 5")
    .toInt(),
  body("comment")
    .optional({ values: "falsy" })
    .trim()
    .isLength({ max: 500 })
    .withMessage("comment must be 500 characters or less"),
  validate,
];
