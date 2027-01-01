const { param, query } = require("express-validator");

const validate = require("../middlewares/validateErrors.middleware");

const fromDate = query("from")
  .optional()
  .isDate({ format: "YYYY-MM-DD", strictMode: true })
  .withMessage("validation.fromFormat");

const toDate = query("to")
  .optional()
  .isDate({ format: "YYYY-MM-DD", strictMode: true })
  .withMessage("validation.toFormat");

const search = query("search")
  .optional()
  .isLength({ max: 100 })
  .withMessage("validation.searchLength");

const page = query("page")
  .optional()
  .isInt({ min: 1 })
  .withMessage("validation.pagePositive");

const limit = query("limit")
  .optional()
  .isInt({ min: 1, max: 50 })
  .withMessage("validation.limit50");

exports.listUsersValidator = [
  query("tab")
    .optional()
    .isIn(["all", "players", "owners", "suspended"])
    .withMessage("validation.usersTab"),
  search,
  fromDate,
  toDate,
  page,
  limit,
  validate,
];

exports.userIdValidator = [
  param("id").isInt({ min: 1, max: 2147483647 }).withMessage("validation.invalidUserId"),
  validate,
];

exports.listVenuesValidator = [
  query("status")
    .optional()
    .isIn(["pending", "approved", "rejected"])
    .withMessage("validation.adminVenuesStatus"),
  search,
  page,
  limit,
  validate,
];

exports.listBookingsValidator = [
  query("status")
    .optional()
    .isIn(["all", "pending", "upcoming", "completed", "cancelled", "rejected"])
    .withMessage("validation.bookingsListStatus"),
  search,
  fromDate,
  toDate,
  page,
  limit,
  validate,
];
