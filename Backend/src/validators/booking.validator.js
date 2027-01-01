const { body, param, query } = require("express-validator");

const validate = require("../middlewares/validateErrors.middleware");

const dateRule = (field) =>
  field
    .notEmpty()
    .withMessage("validation.dateRequired")
    .isDate({ format: "YYYY-MM-DD", strictMode: true })
    .withMessage("validation.dateFormat");

const startTimeRule = (field) =>
  field
    .notEmpty()
    .withMessage("validation.startTimeRequired")
    .matches(/^([01]\d|2[0-3]):[0-5]\d$/)
    .withMessage("validation.startTimeFormat");

const venueIdRule = (field) =>
  field
    .notEmpty()
    .withMessage("validation.venueIdRequired")
    .isInt({ min: 1, max: 2147483647 })
    .withMessage("validation.venueIdNumber")
    .toInt();

const idParam = (name, messageKey) =>
  param(name)
    .isInt({ min: 1, max: 2147483647 })
    .withMessage(messageKey)
    .toInt();

exports.getSlotsValidator = [idParam("id", "validation.invalidId"), dateRule(query("date")), validate];

exports.checkoutValidator = [
  venueIdRule(query("venueId")),
  dateRule(query("date")),
  startTimeRule(query("startTime")),
  validate,
];

exports.createBookingValidator = [
  venueIdRule(body("venueId")),
  dateRule(body("date")),
  startTimeRule(body("startTime")),

  body("fullName")
    .trim()
    .notEmpty()
    .withMessage("validation.fullNameRequired")
    .isLength({ min: 2, max: 100 })
    .withMessage("validation.fullNameLength"),

  body("phone")
    .customSanitizer((value) => String(value ?? "").replace(/[\s-]/g, ""))
    .notEmpty()
    .withMessage("validation.phoneRequired")
    .isMobilePhone("ar-EG")
    .withMessage("validation.phoneInvalidExample"),

  body("email")
    .trim()
    .toLowerCase()
    .notEmpty()
    .withMessage("validation.emailRequired")
    .isEmail()
    .withMessage("validation.emailInvalid"),

  body("notes")
    .optional({ values: "falsy" })
    .trim()
    .isLength({ max: 500 })
    .withMessage("validation.noteLength"),

  body("receipt")
    .custom((value, { req }) => Boolean(req.file))
    .withMessage("validation.receiptRequired"),

  validate,
];

exports.myBookingsValidator = [
  query("status")
    .optional()
    .isIn(["all", "upcoming", "pending", "completed", "cancelled", "rejected"])
    .withMessage(
      "validation.myBookingsStatus",
    ),
  query("limit")
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage("validation.limit100"),
  validate,
];

exports.bookingIdValidator = [idParam("id", "validation.invalidId"), validate];

exports.venueBookingsValidator = [
  idParam("venueId", "validation.invalidVenueId"),
  query("status")
    .optional()
    .isIn(["pending", "confirmed", "rejected", "cancelled"])
    .withMessage("validation.venueBookingsStatus"),
  validate,
];

exports.updateStatusValidator = [
  idParam("id", "validation.invalidId"),
  body("status")
    .isIn(["confirmed", "rejected"])
    .withMessage("validation.bookingDecision"),
  body("rejectionReason")
    .if(body("status").equals("rejected"))
    .trim()
    .notEmpty()
    .withMessage("validation.rejectionReasonRequired"),
  validate,
];
