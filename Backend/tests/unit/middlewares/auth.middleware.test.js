jest.mock("../../../src/prismaClient", () => require("../../helpers/mockDb").db);

const jwt = require("jsonwebtoken");
const { db, resetDb } = require("../../helpers/mockDb");
const { mockReq, mockRes, nextError } = require("../../helpers/http");
const { protect, allowedTo } = require("../../../src/middlewares/auth.middleware");

const { User } = db.orm.public;
const SECRET = process.env.JWT_ACCESS_SECRET;

const activeUser = { id: 5, name: "Omar", role: "PLAYER", isActive: true, passwordChangedAt: null };
const bearer = (token) => mockReq({ headers: { authorization: `Bearer ${token}` } });

beforeEach(resetDb);

describe("protect", () => {
  test.each([
    ["no Authorization header", mockReq()],
    ["a non-Bearer header", mockReq({ headers: { authorization: "Basic abc" } })],
    ["an empty Bearer token", mockReq({ headers: { authorization: "Bearer" } })],
  ])("rejects a request with %s", async (_, req) => {
    const next = jest.fn();

    await protect(req, mockRes(), next);

    expect(nextError(next)).toMatchObject({
      statusCode: 401,
      message: "You are not logged in! Please log in to get access.",
    });
    expect(User.first).not.toHaveBeenCalled();
  });

  test("rejects a token signed with another secret", async () => {
    const next = jest.fn();
    const token = jwt.sign({ userId: 5 }, "another-secret");

    await protect(bearer(token), mockRes(), next);

    expect(nextError(next)).toMatchObject({ statusCode: 401, message: "Invalid token. Please log in again." });
  });

  test("rejects an expired token with its own message", async () => {
    const next = jest.fn();
    const token = jwt.sign({ userId: 5, exp: Math.floor(Date.now() / 1000) - 60 }, SECRET);

    await protect(bearer(token), mockRes(), next);

    expect(nextError(next)).toMatchObject({
      statusCode: 401,
      message: "Your session has expired. Please log in again.",
    });
  });

  test("rejects a token whose user no longer exists", async () => {
    const next = jest.fn();
    User.first.mockResolvedValueOnce(null);

    await protect(bearer(jwt.sign({ userId: 5 }, SECRET)), mockRes(), next);

    expect(User.first).toHaveBeenCalledWith({ id: 5 });
    expect(nextError(next)).toMatchObject({
      statusCode: 401,
      message: "The user belonging to this token no longer exists.",
    });
  });

  test("rejects a suspended user with 403", async () => {
    const next = jest.fn();
    User.first.mockResolvedValueOnce({ ...activeUser, isActive: false });

    await protect(bearer(jwt.sign({ userId: 5 }, SECRET)), mockRes(), next);

    expect(nextError(next)).toMatchObject({
      statusCode: 403,
      message: "Your account has been suspended. Please contact support.",
    });
  });

  test("rejects a token issued before the password was changed", async () => {
    const next = jest.fn();
    const issuedAt = Math.floor(Date.now() / 1000) - 3600;
    User.first.mockResolvedValueOnce({ ...activeUser, passwordChangedAt: new Date() });

    await protect(bearer(jwt.sign({ userId: 5, iat: issuedAt }, SECRET)), mockRes(), next);

    expect(nextError(next)).toMatchObject({
      statusCode: 401,
      message: "User recently changed their password! Please log in again.",
    });
  });

  test("accepts a token issued after the password was changed", async () => {
    const next = jest.fn();
    const req = bearer(jwt.sign({ userId: 5 }, SECRET));
    const user = { ...activeUser, passwordChangedAt: new Date(Date.now() - 3600 * 1000) };
    User.first.mockResolvedValueOnce(user);

    await protect(req, mockRes(), next);

    expect(next).toHaveBeenCalledWith();
    expect(req.user).toBe(user);
  });

  test("puts the user on the request and continues", async () => {
    const next = jest.fn();
    const req = bearer(jwt.sign({ userId: 5 }, SECRET));
    User.first.mockResolvedValueOnce(activeUser);

    await protect(req, mockRes(), next);

    expect(next).toHaveBeenCalledWith();
    expect(req.user).toBe(activeUser);
  });
});

describe("allowedTo", () => {
  test("lets a user with an allowed role through", () => {
    const next = jest.fn();

    allowedTo("OWNER", "ADMIN")(mockReq({ user: { role: "ADMIN" } }), mockRes(), next);

    expect(next).toHaveBeenCalledWith();
  });

  test("stops a user with another role with 403", () => {
    const next = jest.fn();

    allowedTo("OWNER")(mockReq({ user: { role: "PLAYER" } }), mockRes(), next);

    expect(nextError(next)).toMatchObject({
      statusCode: 403,
      message: "You do not have permission to perform this action",
    });
  });
});
