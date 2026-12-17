const AppError = require("../../../src/utils/appError");
const { sendSuccess } = require("../../../src/utils/apiResponse");
const { isUniqueViolation } = require("../../../src/utils/isUniqueViolation");
const { getRating } = require("../../../src/utils/rating");
const { PUBLIC_USER_FIELDS, sanitizeUser } = require("../../../src/utils/sanitizeUser");
const { mockRes, sent } = require("../../helpers/http");

describe("AppError", () => {
  test("keeps the message and status code", () => {
    const error = new AppError("Venue not found", 404);

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toBe("Venue not found");
    expect(error.statusCode).toBe(404);
    expect(error.name).toBe("AppError");
    expect(error.stack).toEqual(expect.any(String));
  });

  test("defaults to 500", () => {
    expect(new AppError("boom").statusCode).toBe(500);
  });

  test.each([
    [400, true],
    [404, true],
    [499, true],
    [500, false],
    [503, false],
  ])("status %i is operational: %s", (status, operational) => {
    expect(new AppError("x", status).isOperational).toBe(operational);
  });
});

describe("sendSuccess", () => {
  test("sends a 200 success envelope by default", () => {
    const res = mockRes();

    sendSuccess(res, { a: 1 });

    expect(sent(res)).toEqual({
      status: 200,
      body: { success: true, message: "Success", data: { a: 1 } },
    });
  });

  test("uses the given message, status and meta", () => {
    const res = mockRes();
    const meta = { page: 1, limit: 10, total: 0, totalPages: 0 };

    sendSuccess(res, null, "created", 201, meta);

    expect(sent(res)).toEqual({
      status: 201,
      body: { success: true, message: "created", data: null, meta },
    });
  });

  test("leaves meta out when it is undefined", () => {
    const res = mockRes();
    sendSuccess(res, [], "ok", 200, undefined);
    expect(sent(res).body).not.toHaveProperty("meta");
  });
});

describe("isUniqueViolation", () => {
  test.each([
    ["a direct sqlState", { sqlState: "23505" }, true],
    ["a sqlState on the cause", { cause: { sqlState: "23505" } }, true],
    ["another SQL error", { sqlState: "23503" }, false],
    ["an error without sqlState", new Error("x"), false],
    ["null", null, false],
    ["undefined", undefined, false],
  ])("%s -> %s", (_, error, expected) => {
    expect(isUniqueViolation(error)).toBe(expected);
  });
});

describe("getRating", () => {
  test("returns no rating when there are no reviews", () => {
    expect(getRating({ reviews: [] })).toEqual({ rating: null, reviewsCount: 0 });
    expect(getRating({})).toEqual({ rating: null, reviewsCount: 0 });
  });

  test("averages the ratings, rounded to one decimal", () => {
    const venue = { reviews: [{ rating: 4 }, { rating: 5 }, { rating: 5 }] };
    expect(getRating(venue)).toEqual({ rating: 4.7, reviewsCount: 3 });
  });

  test("works for a single review", () => {
    expect(getRating({ reviews: [{ rating: 3 }] })).toEqual({ rating: 3, reviewsCount: 1 });
  });
});

describe("sanitizeUser", () => {
  const user = {
    id: 1,
    name: "Omar",
    email: "omar@example.com",
    phone: "01012345678",
    role: "PLAYER",
    isActive: true,
    profilePicture: null,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    password: "hashed:secret",
    passwordResetCode: "abc",
    profilePicturePublicId: "pp/1",
  };

  test("keeps only the public fields", () => {
    const result = sanitizeUser(user);

    expect(Object.keys(result)).toEqual(PUBLIC_USER_FIELDS);
    expect(result).not.toHaveProperty("password");
    expect(result).not.toHaveProperty("passwordResetCode");
    expect(result).not.toHaveProperty("profilePicturePublicId");
  });

  test("keeps null values but drops fields the user doesn't have", () => {
    const result = sanitizeUser({ id: 2, name: "Ali", profilePicture: null });
    expect(result).toEqual({ id: 2, name: "Ali", profilePicture: null });
  });
});
