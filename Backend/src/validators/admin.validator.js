const { param, query } = require("express-validator");

const validate = require("../middlewares/validateErrors.middleware");

const fromDate = query("from")
  .optional()
  .isDate({ format: "YYYY-MM-DD", strictMode: true })
  .withMessage("from must be YYYY-MM-DD");

const toDate = query("to")
  .optional()
  .isDate({ format: "YYYY-MM-DD", strictMode: true })
  .withMessage("to must be YYYY-MM-DD");

const search = query("search")
  .optional()
  .isLength({ max: 100 })
  .withMessage("search must be 100 characters or less");

const page = query("page")
  .optional()
  .isInt({ min: 1 })
  .withMessage("page must be a positive number");

const limit = query("limit")
  .optional()
  .isInt({ min: 1, max: 50 })
  .withMessage("limit must be between 1 and 50");

exports.listUsersValidator = [
  query("tab")
    .optional()
    .isIn(["all", "players", "owners", "suspended"])
    .withMessage("tab must be all, players, owners or suspended"),
  search,
  fromDate,
  toDate,
  page,
  limit,
  validate,
];

exports.userIdValidator = [
  param("id").isInt({ min: 1, max: 2147483647 }).withMessage("Invalid user id"),
  validate,
];

exports.listVenuesValidator = [
  query("status")
    .optional()
    .isIn(["pending", "approved", "rejected"])
    .withMessage("status must be pending, approved or rejected"),
  search,
  page,
  limit,
  validate,
];

exports.listBookingsValidator = [
  query("status")
    .optional()
    .isIn(["all", "pending", "upcoming", "completed", "cancelled", "rejected"])
    .withMessage("status must be all, pending, upcoming, completed, cancelled or rejected"),
  search,
  fromDate,
  toDate,
  page,
  limit,
  validate,
];
