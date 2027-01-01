const { body, param, query } = require("express-validator");

const validate = require("../middlewares/validateErrors.middleware");

const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

const id = (field, messageKey) =>
  param(field)
    .isInt({ min: 1, max: 2147483647 })
    .withMessage(messageKey);

// from / to → validation.fromFormat / validation.toFormat
const optionalDate = (field) =>
  query(field)
    .optional()
    .isDate({ format: "YYYY-MM-DD", strictMode: true })
    .withMessage(`validation.${field}Format`);

const search = query("search")
  .optional()
  .isLength({ max: 100 })
  .withMessage("validation.searchTooLong");

const paging = [
  query("page").optional().isInt({ min: 1 }).withMessage("validation.pageMin"),
  query("limit")
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage("validation.limit100"),
];

const time = (field) =>
  body(field)
    .notEmpty()
    .withMessage(`validation.${field}Required`) // startTime / endTime
    .bail()
    .matches(TIME_REGEX)
    .withMessage(`validation.${field}Format`);

exports.listBookingsValidator = [
  query("status")
    .optional()
    .isIn(["all", "pending", "upcoming", "completed", "cancelled", "rejected"])
    .withMessage("validation.bookingsListStatus"),
  query("venueId").optional().isInt({ min: 1 }).withMessage("validation.venueIdNumber"),
  optionalDate("from"),
  optionalDate("to"),
  search,
  ...paging,
  validate,
];

exports.availabilityValidator = [
  query("venueId")
    .notEmpty()
    .withMessage("validation.venueIdRequired")
    .bail()
    .isInt({ min: 1, max: 2147483647 })
    .withMessage("validation.venueIdNumber"),
  optionalDate("from"),
  validate,
];

exports.createBlockValidator = [
  id("id", "validation.invalidVenueIdLabel"),
  body("date")
    .notEmpty()
    .withMessage("validation.dateRequired")
    .bail()
    .isDate({ format: "YYYY-MM-DD", strictMode: true })
    .withMessage("validation.dateFormat")
    .bail()
    .custom((value) => value >= new Date().toLocaleDateString("en-CA"))
    .withMessage("validation.dateInPast"),
  time("startTime"),
  time("endTime")
    .bail()
    .custom((value, { req }) => value !== req.body.startTime)
    .withMessage("validation.endTimeSameAsStart"),
  body("reason")
    .trim()
    .notEmpty()
    .withMessage("validation.reasonRequired")
    .bail()
    .isLength({ min: 2, max: 200 })
    .withMessage("validation.reasonLength"),
  validate,
];

exports.blockIdValidator = [id("id", "validation.invalidBlockId"), validate];

exports.earningsValidator = [
  query("month")
    .optional()
    .matches(/^\d{4}-(0[1-9]|1[0-2])$/)
    .withMessage("validation.monthFormat"),
  ...paging,
  validate,
];

exports.listVenuesValidator = [
  query("status")
    .optional()
    .isIn(["all", "active", "pending", "paused", "rejected"])
    .withMessage("validation.ownerVenuesStatus"),
  search,
  ...paging,
  validate,
];

exports.venueIdValidator = [id("id", "validation.invalidVenueIdLabel"), validate];

exports.addPhotosValidator = [
  id("id", "validation.invalidVenueIdLabel"),
  body("images")
    .custom((_, { req }) => req.files && req.files.length > 0)
    .withMessage("validation.photosRequired"),
  validate,
];

exports.photoIdValidator = [id("id", "validation.invalidVenueIdLabel"), id("photoId", "validation.invalidPhotoId"), validate];
