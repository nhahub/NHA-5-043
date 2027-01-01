jest.mock("../../../src/prismaClient", () => require("../../helpers/mockDb").db);
jest.mock("bcrypt", () => require("../../helpers/fakeBcrypt"));
jest.mock("../../../src/utils/sendEmail", () => ({
  sendEmail: jest.fn(),
  sendContactNotification: jest.fn(),
}));
jest.mock("../../../src/utils/cloudinary", () => ({
  uploadToCloudinary: jest.fn(),
  deleteFromCloudinary: jest.fn(() => Promise.resolve()),
  getOptimizedImageUrl: jest.fn(),
}));

const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcrypt");

const { db, resetDb, ops, rawCalls } = require("../../helpers/mockDb");
const { mockReq, mockRes, sent, nextError } = require("../../helpers/http");
const { sendEmail } = require("../../../src/utils/sendEmail");
const { deleteFromCloudinary } = require("../../../src/utils/cloudinary");
const auth = require("../../../src/controllers/auth.controller");

const { User, Review } = db.orm.public;
const sha256 = (text) => crypto.createHash("sha256").update(text).digest("hex");

const REFRESH_OPTIONS = {
  httpOnly: true,
  secure: false,
  sameSite: "strict",
  path: "/api/v1/auth",
  maxAge: 30 * 24 * 60 * 60 * 1000,
};

const storedUser = (overrides = {}) => ({
  id: 5,
  name: "Omar",
  email: "omar@example.com",
  phone: "01012345678",
  role: "PLAYER",
  isActive: true,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  password: "hashed:secret123",
  profilePicturePublicId: null,
  ...overrides,
});

beforeEach(resetDb);

function expectAuthResponse(res, status, message) {
  const { status: code, body } = sent(res);
  expect(code).toBe(status);
  expect(body).toMatchObject({ success: true, message });
  expect(body.data.user).not.toHaveProperty("password");
  expect(jwt.verify(body.data.token, process.env.JWT_ACCESS_SECRET)).toMatchObject({ userId: 5 });

  const [name, refreshToken, options] = res.cookie.mock.calls[0];
  expect(name).toBe("refresh_token");
  expect(jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET)).toMatchObject({ userId: 5 });
  expect(options).toEqual(REFRESH_OPTIONS);
  return body;
}

describe("signup", () => {
  const body = { name: "Omar", email: "omar@example.com", phone: "01012345678", password: "secret123", role: "PLAYER" };

  test("refuses an email that is already registered", async () => {
    User.first.mockResolvedValueOnce(storedUser());
    const next = jest.fn();

    await auth.signup(mockReq({ body }), mockRes(), next);

    expect(User.first).toHaveBeenCalledWith({ email: "omar@example.com" });
    expect(nextError(next)).toMatchObject({ statusCode: 409, message: "Email already exists" });
    expect(User.create).not.toHaveBeenCalled();
  });

  test("creates the user with a hashed password and logs them in", async () => {
    User.create.mockImplementationOnce(async (data) => ({ id: 5, createdAt: new Date(), ...data }));
    const res = mockRes();

    await auth.signup(mockReq({ body }), res, jest.fn());

    expect(bcrypt.hash).toHaveBeenCalledWith("secret123", 10);
    expect(User.create).toHaveBeenCalledWith({ ...body, password: "hashed:secret123" });
    const response = expectAuthResponse(res, 201, "User created successfully");
    expect(response.data.user).toMatchObject({ id: 5, name: "Omar", role: "PLAYER" });
  });
});

describe("login", () => {
  const body = { email: "omar@example.com", password: "secret123" };

  test("refuses an unknown email, still running a password check", async () => {
    const next = jest.fn();

    await auth.login(mockReq({ body }), mockRes(), next);

    expect(bcrypt.compare).toHaveBeenCalledWith("secret123", "hashed:dummy-password");
    expect(nextError(next)).toMatchObject({ statusCode: 401, message: "Invalid email or password" });
  });

  test("refuses a wrong password with the same message", async () => {
    User.first.mockResolvedValueOnce(storedUser());
    const next = jest.fn();

    await auth.login(mockReq({ body: { ...body, password: "wrong" } }), mockRes(), next);

    expect(nextError(next)).toMatchObject({ statusCode: 401, message: "Invalid email or password" });
  });

  test("refuses a suspended account", async () => {
    User.first.mockResolvedValueOnce(storedUser({ isActive: false }));
    const next = jest.fn();

    await auth.login(mockReq({ body }), mockRes(), next);

    expect(nextError(next)).toMatchObject({
      statusCode: 403,
      message: "Your account has been suspended. Please contact support.",
    });
  });

  test("logs a user in", async () => {
    User.first.mockResolvedValueOnce(storedUser());
    const res = mockRes();

    await auth.login(mockReq({ body }), res, jest.fn());

    expectAuthResponse(res, 200, "User logged in successfully");
    expect(User.update).not.toHaveBeenCalled(); // the hash already has the current cost
  });

  test("saves an old-cost hash again with the current cost", async () => {
    User.first.mockResolvedValueOnce(storedUser());
    bcrypt.getRounds.mockReturnValueOnce(12);
    const res = mockRes();

    await auth.login(mockReq({ body }), res, jest.fn());

    expect(bcrypt.hash).toHaveBeenCalledWith("secret123", 10);
    expect(User.update).toHaveBeenCalledWith({ password: "hashed:secret123" });
    expectAuthResponse(res, 200, "User logged in successfully");
  });

  test("still logs the user in when saving the new hash fails", async () => {
    User.first.mockResolvedValueOnce(storedUser());
    bcrypt.getRounds.mockReturnValueOnce(12);
    User.update.mockRejectedValueOnce(new Error("db down"));
    const res = mockRes();

    await auth.login(mockReq({ body }), res, jest.fn());

    expect(console.error).toHaveBeenCalled();
    expectAuthResponse(res, 200, "User logged in successfully");
  });
});

describe("logout", () => {
  test("clears the refresh cookie and sends 204", () => {
    const res = mockRes();

    auth.logout(mockReq(), res);

    expect(res.clearCookie).toHaveBeenCalledWith("refresh_token", { path: "/api/v1/auth" });
    expect(res.status).toHaveBeenCalledWith(204);
    expect(res.send).toHaveBeenCalled();
  });
});

describe("refresh", () => {
  const refreshToken = (payload = { userId: 5 }, secret = process.env.JWT_REFRESH_SECRET) =>
    jwt.sign(payload, secret);

  test("needs the refresh cookie", async () => {
    const next = jest.fn();

    await auth.refresh(mockReq(), mockRes(), next);

    expect(nextError(next)).toMatchObject({ statusCode: 401, message: "Refresh token not found" });
  });

  test("clears an invalid refresh token", async () => {
    const res = mockRes();
    const next = jest.fn();

    await auth.refresh(mockReq({ cookies: { refresh_token: refreshToken({ userId: 5 }, "wrong") } }), res, next);

    expect(res.clearCookie).toHaveBeenCalledWith("refresh_token", { path: "/api/v1/auth" });
    expect(nextError(next)).toMatchObject({ statusCode: 401, message: "Invalid or expired refresh token" });
  });

  test("refuses an access token used as a refresh token", async () => {
    const next = jest.fn();
    const accessToken = jwt.sign({ userId: 5 }, process.env.JWT_ACCESS_SECRET);

    await auth.refresh(mockReq({ cookies: { refresh_token: accessToken } }), mockRes(), next);

    expect(nextError(next)).toMatchObject({ statusCode: 401 });
  });

  test.each([
    ["deleted", null],
    ["suspended", storedUser({ isActive: false })],
  ])("ends the session of a %s user", async (_, user) => {
    User.first.mockResolvedValueOnce(user);
    const res = mockRes();
    const next = jest.fn();

    await auth.refresh(mockReq({ cookies: { refresh_token: refreshToken() } }), res, next);

    expect(res.clearCookie).toHaveBeenCalled();
    expect(nextError(next)).toMatchObject({ statusCode: 401, message: "Session is no longer valid" });
  });

  test("returns a new access token", async () => {
    User.first.mockResolvedValueOnce(storedUser());
    const res = mockRes();

    await auth.refresh(mockReq({ cookies: { refresh_token: refreshToken() } }), res, jest.fn());

    expect(User.first).toHaveBeenCalledWith({ id: 5 });
    const { status, body } = sent(res);
    expect(status).toBe(200);
    expect(body.message).toBe("Token refreshed successfully");
    expect(jwt.verify(body.data.token, process.env.JWT_ACCESS_SECRET)).toMatchObject({ userId: 5 });
  });
});

describe("forgotPassword", () => {
  const GENERIC = "If an account exists for this email, a reset code has been sent to it";
  const req = () => mockReq({ body: { email: "omar@example.com" } });

  test("answers the same way for an unknown email without sending anything", async () => {
    const res = mockRes();

    await auth.forgotPassword(req(), res, jest.fn());

    expect(sent(res)).toMatchObject({ status: 200, body: { message: GENERIC, data: null } });
    expect(sendEmail).not.toHaveBeenCalled();
    expect(User.update).not.toHaveBeenCalled();
  });

  test("stores a hashed 6-digit code that expires in 10 minutes and emails it", async () => {
    jest.spyOn(Math, "random").mockReturnValueOnce(0.5);
    User.first.mockResolvedValueOnce(storedUser());
    const before = Date.now();
    const res = mockRes();

    await auth.forgotPassword(req(), res, jest.fn());

    expect(sendEmail).toHaveBeenCalledWith({ to: "omar@example.com", resetCode: "550000" });
    expect(User.where).toHaveBeenCalledWith({ email: "omar@example.com" });
    const update = User.update.mock.calls[0][0];
    expect(update.passwordResetCode).toBe(sha256("550000"));
    expect(update.passwordResetExpires.getTime()).toBeGreaterThanOrEqual(before + 10 * 60 * 1000);
    expect(sent(res)).toMatchObject({ status: 200, body: { message: GENERIC } });
  });

  test("removes the code again when the email can't be sent", async () => {
    User.first.mockResolvedValueOnce(storedUser());
    sendEmail.mockRejectedValueOnce(new Error("Resend is down"));
    const next = jest.fn();

    await auth.forgotPassword(req(), mockRes(), next);

    expect(User.update).toHaveBeenLastCalledWith({
      passwordResetCode: null,
      passwordResetExpires: null,
      passwordResetVerified: false,
    });
    expect(nextError(next)).toMatchObject({ statusCode: 500, message: "Error sending the email. Try again later." });
  });
});

describe("verifyPassResetCode", () => {
  test("refuses a wrong or expired code", async () => {
    const next = jest.fn();

    await auth.verifyPassResetCode(mockReq({ body: { resetCode: "123456" } }), mockRes(), next);

    expect(nextError(next)).toMatchObject({ statusCode: 400, message: "Reset code is invalid or has expired" });
  });

  test("looks the user up by the hashed code and an unexpired date", async () => {
    await auth.verifyPassResetCode(mockReq({ body: { resetCode: 123456 } }), mockRes(), jest.fn());

    const where = ops(User, "where");
    expect(where).toContainEqual({ path: "passwordResetCode.eq", args: [sha256("123456")] });
    expect(where).toContainEqual({ path: "passwordResetExpires.gt", args: [expect.any(Date)] });
  });

  test("marks the reset as verified and sets a reset-session cookie", async () => {
    User.first.mockResolvedValueOnce(storedUser());
    const res = mockRes();

    await auth.verifyPassResetCode(mockReq({ body: { resetCode: "123456" } }), res, jest.fn());

    const [cookieName, resetToken, options] = res.cookie.mock.calls[0];
    expect(cookieName).toBe("resetToken");
    expect(resetToken).toMatch(/^[0-9a-f]{64}$/);
    expect(options).toEqual({ ...REFRESH_OPTIONS, maxAge: 10 * 60 * 1000 });

    expect(User.whereUnique).toHaveBeenCalledWith({ id: 5 });
    expect(User.update).toHaveBeenCalledWith({
      passwordResetVerified: true,
      passwordResetCode: null,
      passwordResetToken: sha256(resetToken),
      passwordResetExpires: expect.any(Date),
    });
    expect(sent(res)).toMatchObject({ status: 200, body: { message: "Reset code verified" } });
  });
});

describe("resetPassword", () => {
  const body = { password: "newpass123", confirmPassword: "newpass123" };

  test("needs the reset-session cookie", async () => {
    const next = jest.fn();

    await auth.resetPassword(mockReq({ body }), mockRes(), next);

    expect(nextError(next)).toMatchObject({
      statusCode: 400,
      message: "Reset session expired. Please verify your code again",
    });
  });

  test("refuses an unknown or expired reset session", async () => {
    const res = mockRes();
    const next = jest.fn();

    await auth.resetPassword(mockReq({ body, cookies: { resetToken: "abc" } }), res, next);

    expect(ops(User, "where")).toEqual([
      { path: "passwordResetToken.eq", args: [sha256("abc")] },
      { path: "passwordResetExpires.gt", args: [expect.any(Date)] },
      { path: "passwordResetVerified.eq", args: [true] },
    ]);
    expect(res.clearCookie).toHaveBeenCalledWith("resetToken", { path: "/api/v1/auth" });
    expect(nextError(next)).toMatchObject({ statusCode: 400, message: "Invalid or expired reset session" });
  });

  test("saves the new hashed password and clears the reset fields", async () => {
    User.first.mockResolvedValueOnce(storedUser());
    const res = mockRes();

    await auth.resetPassword(mockReq({ body, cookies: { resetToken: "abc" } }), res, jest.fn());

    expect(User.update).toHaveBeenCalledWith({
      password: "hashed:newpass123",
      passwordResetCode: null,
      passwordResetToken: null,
      passwordResetExpires: null,
      passwordResetVerified: false,
    });
    expect(res.clearCookie).toHaveBeenCalledWith("resetToken", { path: "/api/v1/auth" });
    expect(sent(res)).toMatchObject({ status: 200, body: { message: "Password changed successfully" } });
  });
});

describe("changePassword", () => {
  const body = { currentPassword: "secret123", newPassword: "newpass123", confirmNewPassword: "newpass123" };
  const run = async (overrides) => {
    const res = mockRes();
    const next = jest.fn();
    await auth.changePassword(mockReq({ user: storedUser(), body: { ...body, ...overrides } }), res, next);
    return { res, error: nextError(next) };
  };

  test.each(["currentPassword", "newPassword", "confirmNewPassword"])("needs %s", async (field) => {
    expect((await run({ [field]: "" })).error).toMatchObject({
      statusCode: 400,
      message: "Please provide all password fields",
    });
  });

  test("refuses a wrong current password", async () => {
    expect((await run({ currentPassword: "nope" })).error).toMatchObject({
      statusCode: 400,
      message: "Current password is incorrect",
    });
  });

  test("refuses new passwords that don't match", async () => {
    expect((await run({ confirmNewPassword: "other" })).error).toMatchObject({
      statusCode: 400,
      message: "New passwords do not match",
    });
  });

  test("refuses reusing the current password", async () => {
    expect((await run({ newPassword: "secret123", confirmNewPassword: "secret123" })).error).toMatchObject({
      statusCode: 400,
      message: "New password must differ from the current one",
    });
  });

  test("saves the new password and returns fresh tokens", async () => {
    User.update.mockResolvedValueOnce(storedUser({ password: "hashed:newpass123" }));

    const { res, error } = await run();

    expect(error).toBeUndefined();
    expect(User.whereUnique).toHaveBeenCalledWith({ id: 5 });
    expect(User.update).toHaveBeenCalledWith({ password: "hashed:newpass123" });
    expectAuthResponse(res, 200, "Password changed successfully");
  });
});

describe("deleteMe", () => {
  const run = async (body = { currentPassword: "secret123" }) => {
    const res = mockRes();
    const next = jest.fn();
    await auth.deleteMe(mockReq({ user: { id: 5 }, body }), res, next);
    return { res, error: nextError(next) };
  };

  test("needs the current password", async () => {
    expect((await run({})).error).toMatchObject({ statusCode: 400, message: "Please provide your current password" });
  });

  test("404s when the user is gone", async () => {
    expect((await run()).error).toMatchObject({ statusCode: 404, message: "User not found" });
  });

  test("refuses a wrong password", async () => {
    User.first.mockResolvedValueOnce(storedUser());

    const { error } = await run({ currentPassword: "nope" });

    expect(error).toMatchObject({ statusCode: 400, message: "Current password is incorrect" });
    expect(User.delete).not.toHaveBeenCalled();
  });

  test("deletes the account and its profile picture", async () => {
    User.first.mockResolvedValueOnce(storedUser({ profilePicturePublicId: "profile_pictures/5" }));

    const { res } = await run();

    expect(User.delete).toHaveBeenCalled();
    expect(deleteFromCloudinary).toHaveBeenCalledWith("profile_pictures/5");
    expect(res.status).toHaveBeenCalledWith(204);
  });

  test("updates the rating of every venue the user had reviewed", async () => {
    User.first.mockResolvedValueOnce(storedUser());
    Review.all.mockResolvedValueOnce([{ venueId: 3 }, { venueId: 8 }]);

    await run();

    expect(Review.where).toHaveBeenCalledWith({ userId: 5 });
    // Read before the user (and with them their reviews) is deleted.
    expect(Review.all.mock.invocationCallOrder[0]).toBeLessThan(User.delete.mock.invocationCallOrder[0]);
    expect(rawCalls().map((plan) => plan.values)).toEqual([[3, 3, 3], [8, 8, 8]]);
  });

  test("still deletes the account when removing the picture fails", async () => {
    User.first.mockResolvedValueOnce(storedUser({ profilePicturePublicId: "profile_pictures/5" }));
    deleteFromCloudinary.mockRejectedValueOnce(new Error("cloud down"));

    const { res } = await run();
    await new Promise(setImmediate);

    expect(res.status).toHaveBeenCalledWith(204);
    expect(console.error).toHaveBeenCalledWith(new Error("cloud down"));
  });

  test("skips Cloudinary when there is no picture", async () => {
    User.first.mockResolvedValueOnce(storedUser());

    await run();

    expect(deleteFromCloudinary).not.toHaveBeenCalled();
  });
});
