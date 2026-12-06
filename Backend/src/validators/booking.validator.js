const { body, param, query } = require("express-validator");

const validate = require("../middlewares/validateErrors.middleware");

const dateRule = (field) =>
  field
    .notEmpty()
    .withMessage("date is required")
    .isDate({ format: "YYYY-MM-DD", strictMode: true })
    .withMessage("date must be YYYY-MM-DD");

const startTimeRule = (field) =>
  field
    .notEmpty()
    .withMessage("startTime is required")
    .matches(/^([01]\d|2[0-3]):[0-5]\d$/)
    .withMessage("startTime must be HH:mm, e.g. 18:00");

const venueIdRule = (field) =>
  field
    .notEmpty()
    .withMessage("venueId is required")
    .isInt({ min: 1, max: 2147483647 })
    .withMessage("venueId must be a number")
    .toInt();

const idParam = (name) =>
  param(name)
    .isInt({ min: 1, max: 2147483647 })
    .withMessage(`Invalid ${name}`)
    .toInt();

exports.getSlotsValidator = [idParam("id"), dateRule(query("date")), validate];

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
    .withMessage("Full name is required")
    .isLength({ min: 2, max: 100 })
    .withMessage("Full name must be 2-100 characters"),

  body("phone")
    .customSanitizer((value) => String(value ?? "").replace(/[\s-]/g, ""))
    .notEmpty()
    .withMessage("Phone is required")
    .isMobilePhone("ar-EG")
    .withMessage("Phone must be a valid Egyptian mobile number, e.g. 01012345678"),

  body("email")
    .trim()
    .toLowerCase()
    .notEmpty()
    .withMessage("Email is required")
    .isEmail()
    .withMessage("Invalid email address"),

  body("notes")
    .optional({ values: "falsy" })
    .trim()
    .isLength({ max: 500 })
    .withMessage("Note must be 500 characters or less"),

  body("receipt").custom((value, { req }) => {
    if (!req.file) throw new Error("Receipt file is required");
    return true;
  }),

  validate,
];

exports.myBookingsValidator = [
  query("status")
    .optional()
    .isIn(["all", "upcoming", "pending", "completed", "cancelled", "rejected"])
    .withMessage(
      "status must be all, upcoming, pending, completed, cancelled or rejected",
    ),
  query("limit")
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage("limit must be a number between 1 and 100"),
  validate,
];

exports.bookingIdValidator = [idParam("id"), validate];

exports.venueBookingsValidator = [
  idParam("venueId"),
  query("status")
    .optional()
    .isIn(["pending", "confirmed", "rejected", "cancelled"])
    .withMessage("status must be pending, confirmed, rejected or cancelled"),
  validate,
];

exports.updateStatusValidator = [
  idParam("id"),
  body("status")
    .isIn(["confirmed", "rejected"])
    .withMessage("status must be confirmed or rejected"),
  body("rejectionReason")
    .if(body("status").equals("rejected"))
    .trim()
    .notEmpty()
    .withMessage("rejectionReason is required when rejecting"),
  validate,
];
