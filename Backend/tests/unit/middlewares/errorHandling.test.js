const { body } = require("express-validator");

const AppError = require("../../../src/utils/appError");
const errorHandler = require("../../../src/middlewares/errorHandler.middleware");
const notFound = require("../../../src/middlewares/notFound.middleware");
const validate = require("../../../src/middlewares/validateErrors.middleware");
const { mockReq, mockRes, sent, nextError } = require("../../helpers/http");
const { runValidators } = require("../../helpers/validators");

describe("errorHandler", () => {
  afterEach(() => {
    process.env.NODE_ENV = "test";
  });

  const handle = (err) => {
    const res = mockRes();
    errorHandler(err, mockReq({ method: "POST", originalUrl: "/api/v1/x" }), res, jest.fn());
    return sent(res);
  };

  test("sends an AppError's status and message", () => {
    expect(handle(new AppError("Venue not found", 404))).toEqual({
      status: 404,
      body: { success: false, error: { message: "Venue not found" } },
    });
    expect(console.warn).toHaveBeenCalledWith("POST /api/v1/x - 404 - Venue not found");
  });

  test("hides the message of a server error outside development", () => {
    const result = handle(new Error("database password is wrong"));

    expect(result.status).toBe(500);
    expect(result.body.error).toEqual({ code: "common.internal", message: "Internal Server Error" });
    expect(console.error).toHaveBeenCalled();
  });

  test("shows the message and stack in development", () => {
    process.env.NODE_ENV = "development";

    const { status, body } = handle(new Error("database password is wrong"));

    expect(status).toBe(500);
    expect(body.error.message).toBe("database password is wrong");
    expect(body.error.details).toEqual({ name: "Error", stack: expect.any(String) });
  });

  test("uses err.status when there is no statusCode", () => {
    const err = Object.assign(new Error("bad json"), { status: 400 });
    expect(handle(err)).toMatchObject({ status: 400, body: { error: { message: "bad json" } } });
  });

  test.each([200, 302, 600, "404", 404.5])("turns an invalid status %p into 500", (status) => {
    const err = Object.assign(new Error("x"), { statusCode: status });
    expect(handle(err).status).toBe(500);
  });

  test("falls back to a generic message", () => {
    const err = Object.assign(new Error(""), { statusCode: 400 });
    expect(handle(err).body.error.message).toBe("Request failed");
  });

  test("turns a too-large upload into 413", () => {
    const err = Object.assign(new Error("File too large"), { name: "MulterError", code: "LIMIT_FILE_SIZE" });
    expect(handle(err)).toMatchObject({ status: 413, body: { error: { message: "File too large" } } });
  });

  test("turns other upload errors into 400", () => {
    const err = Object.assign(new Error("Unexpected field"), { name: "MulterError", code: "LIMIT_UNEXPECTED_FILE" });
    expect(handle(err).status).toBe(400);
  });

  test("passes the error on when the response has already started", () => {
    const res = mockRes();
    res.headersSent = true;
    const next = jest.fn();
    const err = new Error("late");

    errorHandler(err, mockReq(), res, next);

    expect(next).toHaveBeenCalledWith(err);
    expect(res.status).not.toHaveBeenCalled();
  });
});

describe("notFound", () => {
  test("passes a 404 naming the route", () => {
    const next = jest.fn();

    notFound(mockReq({ originalUrl: "/api/v1/nothing" }), mockRes(), next);

    expect(nextError(next)).toMatchObject({ statusCode: 404, message: "Route not found: /api/v1/nothing" });
  });
});

describe("validate", () => {
  test("continues when there are no validation errors", async () => {
    const { error } = await runValidators([body("a").notEmpty(), validate], { body: { a: "x" } });
    expect(error).toBeUndefined();
  });

  test("joins every validation message into one 400 error", async () => {
    const chain = [
      body("a").notEmpty().withMessage("a is required"),
      body("b").isInt().withMessage("b must be a number"),
      validate,
    ];

    const { error } = await runValidators(chain, { body: { b: "x" } });

    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({ statusCode: 400, message: "a is required, b must be a number" });
  });
});
