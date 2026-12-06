const { body, param, query } = require("express-validator");

const validate = require("../middlewares/validateErrors.middleware");

const STATUSES = ["new", "read", "resolved"];

exports.sendMessageValidator = [
  body("name")
    .trim()
    .notEmpty()
    .withMessage("Name is required")
    .bail()
    .isLength({ min: 2, max: 60 })
    .withMessage("Name must be 2-60 characters"),
  body("phone")
    .trim()
    .customSanitizer((value) => String(value ?? "").replace(/[\s-]/g, ""))
    .notEmpty()
    .withMessage("Phone is required")
    .bail()
    .isMobilePhone("ar-EG")
    .withMessage("Phone must be a valid Egyptian mobile number"),
  body("email")
    .optional({ values: "falsy" })
    .trim()
    .isEmail()
    .withMessage("Email is not valid")
    .bail()
    .isLength({ max: 100 })
    .withMessage("Email must be 100 characters or less")
    .normalizeEmail({ gmail_remove_dots: false }),
  body("message")
    .trim()
    .notEmpty()
    .withMessage("Message is required")
    .bail()
    .isLength({ min: 10, max: 2000 })
    .withMessage("Message must be 10-2000 characters"),
  validate,
];

exports.listMessagesValidator = [
  query("status")
    .optional()
    .isIn(["all", ...STATUSES])
    .withMessage("status must be all, new, read or resolved"),
  query("search").optional().isLength({ max: 100 }).withMessage("search must be 100 characters or less"),
  query("page").optional().isInt({ min: 1 }).withMessage("page must be a positive number"),
  query("limit").optional().isInt({ min: 1, max: 50 }).withMessage("limit must be between 1 and 50"),
  validate,
];

const messageId = param("id")
  .isInt({ min: 1, max: 2147483647 })
  .withMessage("Invalid message id");

exports.updateMessageValidator = [
  messageId,
  body("status")
    .notEmpty()
    .withMessage("status is required")
    .bail()
    .isIn(STATUSES)
    .withMessage("status must be new, read or resolved"),
  validate,
];

exports.messageIdValidator = [messageId, validate];
