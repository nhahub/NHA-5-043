const AppError = require("../utils/appError");

const notFound = (req, res, next) => {
  next(new AppError("common.routeNotFound", 404, { url: req.originalUrl }));
};

module.exports = notFound;
