const crypto = require("crypto");

const jwt = require("jsonwebtoken");

const AppError = require("../utils/appError");
const { sendSuccess } = require("../utils/apiResponse");
const { sanitizeUser } = require("../utils/sanitizeUser");
const { sendEmail } = require("../utils/sendEmail");
const { deleteFromCloudinary } = require("../utils/cloudinary");
const {
  hashPassword,
  checkPassword,
  needsRehash,
  DUMMY_HASH,
} = require("../utils/password");
const { refreshVenueRating } = require("../utils/rating");
const db = require("../prismaClient");

const User = db.orm.public.User;
const Review = db.orm.public.Review;

const REFRESH_COOKIE = "refresh_token";
const REFRESH_DAYS = +process.env.JWT_REFRESH_EXPIRES_DAYS;

const signAccessToken = (user) =>
  jwt.sign({ userId: user.id }, process.env.JWT_ACCESS_SECRET, {
    expiresIn: process.env.JWT_ACCESS_EXPIRES_MINUTES,
  });

const signRefreshToken = (user) =>
  jwt.sign({ userId: user.id }, process.env.JWT_REFRESH_SECRET, {
    expiresIn: `${REFRESH_DAYS}d`,
  });

const refreshCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict",
  path: "/api/v1/auth",
  maxAge: REFRESH_DAYS * 24 * 60 * 60 * 1000,
};

const sendAuthResponse = (res, user, message, statusCode) => {
  res.cookie(REFRESH_COOKIE, signRefreshToken(user), refreshCookieOptions);

  return sendSuccess(
    res,
    { user: sanitizeUser(user), token: signAccessToken(user) },
    message,
    statusCode,
  );
};

exports.signup = async (req, res, next) => {
  const { name, email, phone, password, role } = req.body;

  const check = await User.first({ email });

  if (check) {
    return next(new AppError("auth.emailExists", 409));
  }

  const hashedPass = await hashPassword(password);

  const user = await User.select(
    "id",
    "name",
    "email",
    "phone",
    "role",
    "createdAt",
  ).create({
    name,
    email,
    phone,
    password: hashedPass,
    role,
  });

  return sendAuthResponse(res, user, "auth.userCreated", 201);
};

exports.login = async (req, res, next) => {
  const { email, password } = req.body;
  const user = await User.first({ email });

  // Unknown emails are checked against a dummy hash, so both cases take the same time.
  const isValid = await checkPassword(
    password,
    user ? user.password : DUMMY_HASH,
  );

  if (!user || !isValid) {
    return next(new AppError("auth.invalidCredentials", 401));
  }

  if (!user.isActive) {
    return next(
      new AppError(
        "auth.accountSuspended",
        403,
      ),
    );
  }

  if (needsRehash(user.password)) {
    // Saved with an older cost (12): save it again with the current one, so this
    // user's next logins are faster. A failure here must not block the login.
    try {
      await User.whereUnique({ id: user.id }).update({
        password: await hashPassword(password),
      });
    } catch (error) {
      console.error("Could not update the password hash:", error);
    }
  }

  return sendAuthResponse(res, user, "auth.loggedIn", 200);
};

exports.logout = (req, res) => {
  res.clearCookie(REFRESH_COOKIE, { path: refreshCookieOptions.path });
  return res.status(204).send();
};

exports.refresh = async (req, res, next) => {
  const refreshToken = req.cookies[REFRESH_COOKIE];
  if (!refreshToken) {
    return next(new AppError("auth.refreshTokenMissing", 401));
  }

  let payload;
  try {
    payload = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
  } catch {
    res.clearCookie(REFRESH_COOKIE, { path: refreshCookieOptions.path });
    return next(new AppError("auth.refreshTokenInvalid", 401));
  }

  const user = await User.first({ id: payload.userId });
  if (!user || !user.isActive) {
    res.clearCookie(REFRESH_COOKIE, { path: refreshCookieOptions.path });
    return next(new AppError("auth.sessionInvalid", 401));
  }

  return sendSuccess(
    res,
    { token: signAccessToken(user) },
    "auth.tokenRefreshed",
    200,
  );
};

const createHash = (data) =>
  crypto.createHash("sha256").update(data).digest("hex");

const FORGOT_PASSWORD_MESSAGE =
  "auth.forgotPasswordSent";

exports.forgotPassword = async (req, res, next) => {
  const { email } = req.body;
  const user = await User.first({ email });

  if (!user) {
    return sendSuccess(res, null, FORGOT_PASSWORD_MESSAGE, 200);
  }

  const resetCode = Math.floor(100000 + Math.random() * 900000).toString();
  const hashedResetCode = createHash(resetCode);

  await User.where({ email }).update({
    passwordResetCode: hashedResetCode,
    passwordResetExpires: new Date(Date.now() + 10 * 60 * 1000),
  });

  try {
    await sendEmail({ to: user.email, resetCode });
  } catch (err) {
    await User.where({ email }).update({
      passwordResetCode: null,
      passwordResetExpires: null,
      passwordResetVerified: false,
    });
    return next(new AppError("auth.emailSendFailed", 500));
  }

  return sendSuccess(res, null, FORGOT_PASSWORD_MESSAGE, 200);
};

const RESET_COOKIE = "resetToken";
const resetCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict",
  path: "/api/v1/auth",
  maxAge: 10 * 60 * 1000,
};

exports.verifyPassResetCode = async (req, res, next) => {
  const { resetCode } = req.body;
  const hashedResetCode = createHash(resetCode.toString());

  const user = await User.where((u) => u.passwordResetCode.eq(hashedResetCode))
    .where((u) => u.passwordResetExpires.gt(new Date()))
    .first();

  if (!user)
    return next(new AppError("auth.resetCodeInvalid", 400));

  const resetToken = crypto.randomBytes(32).toString("hex");

  await User.whereUnique({ id: user.id }).update({
    passwordResetVerified: true,
    passwordResetCode: null,
    passwordResetToken: createHash(resetToken),
    passwordResetExpires: new Date(Date.now() + 10 * 60 * 1000),
  });

  res.cookie(RESET_COOKIE, resetToken, resetCookieOptions);

  return sendSuccess(res, null, "auth.resetCodeVerified", 200);
};

exports.resetPassword = async (req, res, next) => {
  const { password } = req.body;
  const resetToken = req.cookies[RESET_COOKIE];

  if (!resetToken)
    return next(
      new AppError("auth.resetSessionExpired", 400),
    );

  const user = await User.where((u) =>
    u.passwordResetToken.eq(createHash(resetToken)),
  )
    .where((u) => u.passwordResetExpires.gt(new Date()))
    .where((u) => u.passwordResetVerified.eq(true))
    .first();

  if (!user) {
    res.clearCookie(RESET_COOKIE, { path: resetCookieOptions.path });
    return next(new AppError("auth.resetSessionInvalid", 400));
  }

  await User.whereUnique({ id: user.id }).update({
    password: await hashPassword(password),
    passwordResetCode: null,
    passwordResetToken: null,
    passwordResetExpires: null,
    passwordResetVerified: false,
  });

  res.clearCookie(RESET_COOKIE, { path: resetCookieOptions.path });

  return sendSuccess(res, null, "auth.passwordChanged", 200);
};

exports.changePassword = async (req, res, next) => {
  const { currentPassword, newPassword, confirmNewPassword } = req.body;

  if (!currentPassword || !newPassword || !confirmNewPassword) {
    return next(new AppError("auth.passwordFieldsMissing", 400));
  }

  const user = req.user;

  const isMatch = await checkPassword(currentPassword, user.password);
  if (!isMatch) {
    return next(new AppError("auth.currentPasswordIncorrect", 400));
  }

  if (newPassword !== confirmNewPassword) {
    return next(new AppError("auth.newPasswordsMismatch", 400));
  }

  if (await checkPassword(newPassword, user.password)) {
    return next(
      new AppError("auth.newPasswordSameAsOld", 400),
    );
  }

  const hashedPassword = await hashPassword(newPassword);

  const updatedUser = await User.whereUnique({ id: user.id }).update({
    password: hashedPassword,
  });

  return sendAuthResponse(
    res,
    updatedUser,
    "auth.passwordChanged",
    200,
  );
};

exports.deleteMe = async (req, res, next) => {
  const { currentPassword } = req.body;

  if (!currentPassword) {
    return next(new AppError("auth.currentPasswordMissing", 400));
  }

  const user = await User.whereUnique({ id: req.user.id }).first();
  if (!user) {
    return next(new AppError("auth.userNotFound", 404));
  }

  const isMatch = await checkPassword(currentPassword, user.password);
  if (!isMatch) {
    return next(new AppError("auth.currentPasswordIncorrect", 400));
  }

  // The user's reviews are deleted with them, so those venues' ratings change.
  const reviewed = await Review.where({ userId: user.id }).select("venueId").all();

  await User.whereUnique({ id: user.id }).delete();

  for (const { venueId } of reviewed) {
    await refreshVenueRating(venueId);
  }

  if (user.profilePicturePublicId) {
    deleteFromCloudinary(user.profilePicturePublicId).catch(console.error);
  }

  return res.status(204).send();
};
