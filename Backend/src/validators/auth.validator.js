const { body } = require("express-validator");

const validate = require("../middlewares/validateErrors.middleware");

const name = body("name")
  .trim()
  .notEmpty()
  .withMessage("validation.nameRequired")
  .isLength({ min: 2, max: 30 })
  .withMessage("validation.nameLength30");

const email = body("email")
  .trim()
  .toLowerCase()
  .notEmpty()
  .withMessage("validation.emailRequired")
  .isEmail()
  .withMessage("validation.emailInvalid");

const phone = body("phone")
  .trim()
  .notEmpty()
  .withMessage("validation.phoneRequired")
  .isMobilePhone("ar-EG")
  .withMessage("validation.phoneInvalid");

const password = body("password")
  .notEmpty()
  .withMessage("validation.passwordRequired")
  .isLength({ min: 8, max: 20 })
  .withMessage("validation.passwordLength")
  .matches(/[A-Za-z]/)
  .withMessage("validation.passwordLetter")
  .matches(/\d/)
  .withMessage("validation.passwordNumber");

const role = body("role")
  .trim()
  .toUpperCase()
  .notEmpty()
  .withMessage("validation.roleRequired")
  .isIn(["PLAYER", "OWNER"])
  .withMessage("validation.roleInvalid");

exports.registerValidator = [name, email, phone, password, role, validate];

exports.loginValidator = [
  email,
  body("password").notEmpty().withMessage("validation.passwordRequired"),
  validate,
];

exports.forgotPasswordValidator = [email, validate];

exports.verifyResetCodeValidator = [
  body("resetCode")
    .trim()
    .matches(/^\d{6}$/)
    .withMessage("validation.resetCodeFormat"),
  validate,
];

exports.changePasswordValidator = [
  body("currentPassword").notEmpty().withMessage("validation.currentPasswordRequired"),
  body("newPassword")
    .notEmpty()
    .withMessage("validation.newPasswordRequired")
    .bail()
    .isLength({ min: 8, max: 20 })
    .withMessage("validation.newPasswordLength")
    .matches(/[A-Za-z]/)
    .withMessage("validation.newPasswordLetter")
    .matches(/\d/)
    .withMessage("validation.newPasswordNumber"),
  body("confirmNewPassword")
    .notEmpty()
    .withMessage("validation.confirmNewPasswordRequired")
    .bail()
    .custom((value, { req }) => value === req.body.newPassword)
    .withMessage("auth.newPasswordsMismatch"),
  validate,
];

exports.resetPasswordValidator = [
  password,
  body("confirmPassword")
    .notEmpty()
    .withMessage("validation.confirmPasswordRequired")
    .custom((value, { req }) => value === req.body.password)
    .withMessage("validation.passwordsMismatch"),
  validate,
];
