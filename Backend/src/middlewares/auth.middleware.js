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
      new AppError("You are not logged in! Please log in to get access.", 401),
    );
  }

  // an expired or broken token is a 401 (so the app calls /auth/refresh), not a server crash
  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
  } catch (error) {
    const message =
      error.name === "TokenExpiredError"
        ? "Your session has expired. Please log in again."
        : "Invalid token. Please log in again.";
    return next(new AppError(message, 401));
  }

  const currentUser = await User.first({ id: decoded.userId });

  if (!currentUser) {
    return next(
      new AppError("The user belonging to this token no longer exists.", 401),
    );
  }

  // suspended by an admin from the dashboard
  if (!currentUser.isActive) {
    return next(
      new AppError("Your account has been suspended. Please contact support.", 403),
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
          "User recently changed their password! Please log in again.",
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
        new AppError("You do not have permission to perform this action", 403),
      );
    }
    next();
  };

// For public routes that also accept signed in users (e.g. the contact form):
// sets req.user when a valid token is sent, otherwise carries on as a guest.
exports.optionalAuth = async (req, res, next) => {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) return next();

  try {
    const decoded = jwt.verify(header.split(" ")[1], process.env.JWT_ACCESS_SECRET);
    const user = await User.first({ id: decoded.userId });
    if (user && user.isActive) req.user = user;
  } catch {
    // a bad or expired token on a public route is the same as no token
  }
  next();
};
