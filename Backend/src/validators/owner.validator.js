const { body, param, query } = require("express-validator");

const validate = require("../middlewares/validateErrors.middleware");

const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

const id = (field, label) =>
  param(field)
    .isInt({ min: 1, max: 2147483647 })
    .withMessage(`Invalid ${label}`);

const optionalDate = (field) =>
  query(field)
    .optional()
    .isDate({ format: "YYYY-MM-DD", strictMode: true })
    .withMessage(`${field} must be YYYY-MM-DD`);

const search = query("search")
  .optional()
  .isLength({ max: 100 })
  .withMessage("search is too long");

const paging = [
  query("page").optional().isInt({ min: 1 }).withMessage("page must be 1 or more"),
  query("limit")
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage("limit must be a number between 1 and 100"),
];

const time = (field) =>
  body(field)
    .notEmpty()
    .withMessage(`${field} is required`)
    .bail()
    .matches(TIME_REGEX)
    .withMessage(`${field} must be HH:mm, e.g. 18:00`);

exports.listBookingsValidator = [
  query("status")
    .optional()
    .isIn(["all", "pending", "upcoming", "completed", "cancelled", "rejected"])
    .withMessage("status must be all, pending, upcoming, completed, cancelled or rejected"),
  query("venueId").optional().isInt({ min: 1 }).withMessage("venueId must be a number"),
  optionalDate("from"),
  optionalDate("to"),
  search,
  ...paging,
  validate,
];

exports.availabilityValidator = [
  query("venueId")
    .notEmpty()
    .withMessage("venueId is required")
    .bail()
    .isInt({ min: 1, max: 2147483647 })
    .withMessage("venueId must be a number"),
  optionalDate("from"),
  validate,
];

exports.createBlockValidator = [
  id("id", "venue id"),
  body("date")
    .notEmpty()
    .withMessage("date is required")
    .bail()
    .isDate({ format: "YYYY-MM-DD", strictMode: true })
    .withMessage("date must be YYYY-MM-DD")
    .bail()
    .custom((value) => value >= new Date().toLocaleDateString("en-CA"))
    .withMessage("date can't be in the past"),
  time("startTime"),
  time("endTime")
    .bail()
    .custom((value, { req }) => value !== req.body.startTime)
    .withMessage("endTime must differ from startTime"),
  body("reason")
    .trim()
    .notEmpty()
    .withMessage("reason is required")
    .bail()
    .isLength({ min: 2, max: 200 })
    .withMessage("reason must be 2-200 characters"),
  validate,
];

exports.blockIdValidator = [id("id", "block id"), validate];

exports.earningsValidator = [
  query("month")
    .optional()
    .matches(/^\d{4}-(0[1-9]|1[0-2])$/)
    .withMessage("month must be YYYY-MM, e.g. 2026-12"),
  ...paging,
  validate,
];

exports.listVenuesValidator = [
  query("status")
    .optional()
    .isIn(["all", "active", "pending", "paused", "rejected"])
    .withMessage("status must be all, active, pending, paused or rejected"),
  search,
  ...paging,
  validate,
];

exports.venueIdValidator = [id("id", "venue id"), validate];

exports.addPhotosValidator = [
  id("id", "venue id"),
  body("images")
    .custom((_, { req }) => req.files && req.files.length > 0)
    .withMessage("Send at least one photo in the images field"),
  validate,
];

exports.photoIdValidator = [id("id", "venue id"), id("photoId", "photo id"), validate];
