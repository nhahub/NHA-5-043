const { body } = require("express-validator");

const validate = require("../middlewares/validateErrors.middleware");

exports.updateProfileValidator = [
  body("name")
    .optional()
    .trim()
    .isLength({ min: 2, max: 30 })
    .withMessage("validation.nameLength30"),

  body("email")
    .optional()
    .trim()
    .toLowerCase()
    .isEmail()
    .withMessage("validation.emailInvalid"),

  body("phone")
    .optional()
    .trim()
    .isMobilePhone("ar-EG")
    .withMessage("validation.phoneInvalid"),

  body()
    .custom((value) => ["name", "email", "phone"].some((field) => value[field] !== undefined))
    .withMessage("validation.profileAtLeastOne"),

  validate,
];
