const rateLimit = require("../../../src/middlewares/rateLimit.middleware");
const { mockReq, mockRes, nextError } = require("../../helpers/http");

beforeEach(() => {
  jest.useFakeTimers({ now: new Date("2026-12-15T10:00:00Z") });
});

const hit = (limiter, req = mockReq({ ip: "1.1.1.1" }), res = mockRes()) => {
  const next = jest.fn();
  limiter(req, res, next);
  return { error: nextError(next), res };
};

test("lets requests through up to the limit", () => {
  const limiter = rateLimit({ max: 3, windowMinutes: 15 });

  for (let i = 0; i < 3; i++) expect(hit(limiter).error).toBeUndefined();
});

test("blocks the next request with 429 and Retry-After", () => {
  const limiter = rateLimit({ max: 2, windowMinutes: 15 });
  hit(limiter);
  hit(limiter);
  jest.advanceTimersByTime(60 * 1000);

  const { error, res } = hit(limiter);

  expect(error).toMatchObject({ statusCode: 429, message: "Too many requests. Try again in 14 minute(s)." });
  expect(res.set).toHaveBeenCalledWith("Retry-After", String(14 * 60));
});

test("uses the custom message when given", () => {
  const limiter = rateLimit({ max: 1, windowMinutes: 15, message: "Slow down" });
  hit(limiter);

  expect(hit(limiter).error).toMatchObject({ statusCode: 429, message: "Slow down" });
});

test("counts each IP separately", () => {
  const limiter = rateLimit({ max: 1, windowMinutes: 15 });
  hit(limiter, mockReq({ ip: "1.1.1.1" }));

  expect(hit(limiter, mockReq({ ip: "2.2.2.2" })).error).toBeUndefined();
  expect(hit(limiter, mockReq({ ip: "1.1.1.1" })).error).toMatchObject({ statusCode: 429 });
});

test("counts a logged-in user by account, not by IP", () => {
  const limiter = rateLimit({ max: 1, windowMinutes: 15 });
  hit(limiter, mockReq({ ip: "1.1.1.1", user: { id: 1 } }));

  expect(hit(limiter, mockReq({ ip: "1.1.1.1", user: { id: 2 } })).error).toBeUndefined();
  expect(hit(limiter, mockReq({ ip: "9.9.9.9", user: { id: 1 } })).error).toMatchObject({ statusCode: 429 });
});

test("starts a new window once the old one ends", () => {
  const limiter = rateLimit({ max: 1, windowMinutes: 15 });
  hit(limiter);
  expect(hit(limiter).error).toMatchObject({ statusCode: 429 });

  jest.advanceTimersByTime(15 * 60 * 1000);

  expect(hit(limiter).error).toBeUndefined();
});

test("limiters do not share counts", () => {
  const first = rateLimit({ max: 1, windowMinutes: 15 });
  const second = rateLimit({ max: 1, windowMinutes: 15 });
  hit(first);

  expect(hit(second).error).toBeUndefined();
});

describe("onlyFailures (used for login)", () => {
  // A response double that can report when it finished, like Express's.
  const finishingRes = (statusCode) => {
    const res = mockRes();
    res.on = jest.fn((event, listener) => {
      if (event === "finish") res.finish = () => listener();
    });
    res.statusCode = statusCode;
    return res;
  };
  const attempt = (limiter, statusCode, req = mockReq({ ip: "1.1.1.1" })) => {
    const res = finishingRes(statusCode);
    const result = hit(limiter, req, res);
    if (!result.error) res.finish();
    return result.error;
  };

  test("counts only requests that end with an error status", () => {
    const limiter = rateLimit({ max: 2, windowMinutes: 15, onlyFailures: true });

    for (let i = 0; i < 5; i++) expect(attempt(limiter, 200)).toBeUndefined();
    expect(attempt(limiter, 401)).toBeUndefined();
    expect(attempt(limiter, 400)).toBeUndefined();
    expect(attempt(limiter, 200)).toMatchObject({ statusCode: 429 });
  });

  test("a custom key decides who is counted together", () => {
    const limiter = rateLimit({ max: 1, windowMinutes: 15, onlyFailures: true, key: (req) => req.body.email });

    attempt(limiter, 401, mockReq({ ip: "1.1.1.1", body: { email: "a@x.com" } }));

    expect(attempt(limiter, 401, mockReq({ ip: "1.1.1.1", body: { email: "b@x.com" } }))).toBeUndefined();
    expect(attempt(limiter, 401, mockReq({ ip: "2.2.2.2", body: { email: "a@x.com" } }))).toMatchObject({ statusCode: 429 });
  });
});
