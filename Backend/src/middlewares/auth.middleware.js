const db = require("../prismaClient");
const AppError = require("../utils/appError");

const jwt = require("jsonwebtoken");

const User = db.orm.public.User;

exports.protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith("Bearer")
  ) {
    token = req.headers.authorization.split(" ")[1];
  }

  if (!token) {
    return next(
      new AppError("auth.notLoggedIn", 401),
    );
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
  } catch (error) {
    const message =
      error.name === "TokenExpiredError"
        ? "auth.sessionExpired"
        : "auth.tokenInvalid";
    return next(new AppError(message, 401));
  }

  const currentUser = await User.first({ id: decoded.userId });

  if (!currentUser) {
    return next(
      new AppError("auth.userGone", 401),
    );
  }

  if (!currentUser.isActive) {
    return next(
      new AppError("auth.accountSuspended", 403),
    );
  }

  if (currentUser.passwordChangedAt) {
    const changedTimestamp = parseInt(
      currentUser.passwordChangedAt.getTime() / 1000,
      10,
    );

    if (decoded.iat < changedTimestamp) {
      return next(
        new AppError(
          "auth.passwordChangedRecently",
          401,
        ),
      );
    }
  }

  req.user = currentUser;

  next();
};

exports.allowedTo =
  (...roles) =>
  (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return next(
        new AppError("auth.noPermission", 403),
      );
    }
    next();
  };
