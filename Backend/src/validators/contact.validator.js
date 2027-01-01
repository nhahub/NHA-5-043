const { body, param, query } = require("express-validator");

const validate = require("../middlewares/validateErrors.middleware");

const STATUSES = ["new", "read", "resolved"];

exports.sendMessageValidator = [
  body("name")
    .trim()
    .notEmpty()
    .withMessage("validation.nameRequired")
    .bail()
    .isLength({ min: 2, max: 60 })
    .withMessage("validation.nameLength60"),
  body("phone")
    .trim()
    .customSanitizer((value) => String(value ?? "").replace(/[\s-]/g, ""))
    .notEmpty()
    .withMessage("validation.phoneRequired")
    .bail()
    .isMobilePhone("ar-EG")
    .withMessage("validation.phoneInvalid"),
  body("email")
    .optional({ values: "falsy" })
    .trim()
    .isEmail()
    .withMessage("validation.emailNotValid")
    .bail()
    .isLength({ max: 100 })
    .withMessage("validation.emailLength")
    .normalizeEmail({ gmail_remove_dots: false }),
  body("message")
    .trim()
    .notEmpty()
    .withMessage("validation.messageRequired")
    .bail()
    .isLength({ min: 10, max: 2000 })
    .withMessage("validation.messageLength"),
  validate,
];

exports.listMessagesValidator = [
  query("status")
    .optional()
    .isIn(["all", ...STATUSES])
    .withMessage("validation.messagesStatus"),
  query("search").optional().isLength({ max: 100 }).withMessage("validation.searchLength"),
  query("page").optional().isInt({ min: 1 }).withMessage("validation.pagePositive"),
  query("limit").optional().isInt({ min: 1, max: 50 }).withMessage("validation.limit50"),
  validate,
];

const messageId = param("id")
  .isInt({ min: 1, max: 2147483647 })
  .withMessage("validation.invalidMessageId");

exports.updateMessageValidator = [
  messageId,
  body("status")
    .notEmpty()
    .withMessage("validation.statusRequired")
    .bail()
    .isIn(STATUSES)
    .withMessage("validation.messageStatus"),
  validate,
];

exports.messageIdValidator = [messageId, validate];
