const { Router } = require("express");

const {
  signup,
  login,
  forgotPassword,
  verifyPassResetCode,
  resetPassword,
  logout,
  refresh,
} = require("../controllers/auth.controller");

const {
  registerValidator,
  loginValidator,
  forgotPasswordValidator,
  verifyResetCodeValidator,
  resetPasswordValidator,
} = require("../validators/auth.validator");

const { protect } = require("../middlewares/auth.middleware");
const rateLimit = require("../middlewares/rateLimit.middleware");

const router = Router();

// Slows down password guessing. Only failed logins count, so a user who types the
// right password is never blocked: 10 wrong tries on one account from one IP, or 50
// wrong tries on any accounts from one IP, in 15 minutes.
const loginEmail = (req) => String(req.body?.email || "").trim().toLowerCase();
const loginLimits = [
  rateLimit({ max: 10, windowMinutes: 15, onlyFailures: true, key: (req) => `login:${req.ip}:${loginEmail(req)}` }),
  rateLimit({ max: 50, windowMinutes: 15, onlyFailures: true, key: (req) => `login:${req.ip}` }),
];

router.post("/signup", registerValidator, signup);
router.post("/login", ...loginLimits, loginValidator, login);

router.post("/forgotPassword", forgotPasswordValidator, forgotPassword);
router.post("/verifyResetCode", verifyResetCodeValidator, verifyPassResetCode);
router.post("/resetPassword", resetPasswordValidator, resetPassword);

router.post("/refresh", refresh);
router.post("/logout", protect, logout);

module.exports = router;
