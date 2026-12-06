const AppError = require("../utils/appError");

// A small in-memory limiter (one server process): at most `max` requests
// per `windowMinutes` for each signed in user, or for each IP for guests.
//   router.post("/", rateLimit({ max: 5, windowMinutes: 15 }), handler)
module.exports = function rateLimit({ max, windowMinutes, message }) {
  const windowMs = windowMinutes * 60 * 1000;
  const hits = new Map(); // key -> { count, resetAt }

  // forget old entries so the map doesn't grow forever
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
        new AppError(message || `Too many requests. Try again in ${minutes} minute(s).`, 429),
      );
    }
    entry.count += 1;
    next();
  };
};
