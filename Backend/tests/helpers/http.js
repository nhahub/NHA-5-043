/** Minimal Express request/response doubles for calling controllers and middlewares directly. */

function mockReq(overrides = {}) {
  return {
    body: {},
    params: {},
    query: {},
    cookies: {},
    headers: {},
    method: "GET",
    originalUrl: "/test",
    ...overrides,
  };
}

function mockRes() {
  const res = {};
  for (const method of ["status", "json", "send", "cookie", "clearCookie", "set"]) {
    res[method] = jest.fn(() => res);
  }
  res.headersSent = false;
  return res;
}

/** What a controller sent: the status code and the JSON body (or undefined for 204). */
function sent(res) {
  return {
    status: res.status.mock.calls.at(-1)?.[0],
    body: res.json.mock.calls.at(-1)?.[0],
  };
}

/** The error a middleware passed to next(), or undefined. */
function nextError(next) {
  return next.mock.calls.at(-1)?.[0];
}

module.exports = { mockReq, mockRes, sent, nextError };
