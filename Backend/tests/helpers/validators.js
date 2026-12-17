/**
 * Runs a validator array from src/validators (express-validator chains + the `validate`
 * middleware at the end) against a fake request, the same way Express would.
 * Returns the error passed to next() (an AppError with all messages joined) and the
 * request, whose body/query/params now hold the sanitized values.
 */
async function runValidators(chain, reqParts = {}) {
  const req = { body: {}, params: {}, query: {}, cookies: {}, headers: {}, ...reqParts };

  for (const middleware of chain) {
    const error = await new Promise((resolve, reject) => {
      try {
        middleware(req, {}, (err) => resolve(err));
      } catch (err) {
        reject(err);
      }
    });
    if (error) return { error, req };
  }

  return { error: undefined, req };
}

module.exports = { runValidators };
