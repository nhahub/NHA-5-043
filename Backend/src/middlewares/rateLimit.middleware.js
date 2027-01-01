const AppError = require("../utils/appError");

const byUserOrIp = (req) => (req.user ? `user:${req.user.id}` : `ip:${req.ip}`);

/**
 * Allows `max` requests per key in each window of `windowMinutes`, then answers 429.
 *
 * key          who is counted (default: the logged-in user, else the IP)
 * onlyFailures count only requests that end with an error status, so people who get
 *              it right are never slowed down (used for login)
 */
module.exports = function rateLimit({
  max,
  windowMinutes,
  message,
  key = byUserOrIp,
  onlyFailures = false,
}) {
  const windowMs = windowMinutes * 60 * 1000;
  const hits = new Map();

  setInterval(() => {
    const now = Date.now();
    for (const [id, entry] of hits) if (entry.resetAt <= now) hits.delete(id);
  }, windowMs).unref();

  return (req, res, next) => {
    const id = key(req);
    const now = Date.now();
    let entry = hits.get(id);

    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(id, entry);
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

    if (onlyFailures) {
      const counted = entry;
      res.on("finish", () => {
        if (res.statusCode >= 400) counted.count += 1;
      });
    } else {
      entry.count += 1;
    }
    next();
  };
};
