const AppError = require("../utils/appError");

module.exports = function rateLimit({ max, windowMinutes, message }) {
  const windowMs = windowMinutes * 60 * 1000;
  const hits = new Map();

  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits) if (entry.resetAt <= now) hits.delete(key);
  }, windowMs).unref();

  return (req, res, next) => {
    const key = req.user ? `user:${req.user.id}` : `ip:${req.ip}`;
    const now = Date.now();
    const entry = hits.get(key);

    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (entry.count >= max) {
      const minutes = Math.ceil((entry.resetAt - now) / 60000);
      res.set("Retry-After", String(Math.ceil((entry.resetAt - now) / 1000)));
      return next(
        message
          ? new AppError(message, 429)
          : new AppError("common.tooManyRequests", 429, { count: minutes }),
      );
    }
    entry.count += 1;
    next();
  };
};
