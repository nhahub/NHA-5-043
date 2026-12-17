const {
  registerValidator,
  loginValidator,
  forgotPasswordValidator,
  verifyResetCodeValidator,
  changePasswordValidator,
  resetPasswordValidator,
} = require("../../../src/validators/auth.validator");
const { updateProfileValidator } = require("../../../src/validators/user.validator");
const { runValidators } = require("../../helpers/validators");

const validSignup = {
  name: "Omar",
  email: "  Omar@Example.COM ",
  phone: "01012345678",
  password: "secret123",
  role: "player",
};

describe("registerValidator", () => {
  test("accepts a valid signup and cleans the values", async () => {
    const { error, req } = await runValidators(registerValidator, { body: { ...validSignup } });

    expect(error).toBeUndefined();
    expect(req.body.email).toBe("omar@example.com");
    expect(req.body.role).toBe("PLAYER");
  });

  test("reports every missing field", async () => {
    const { error } = await runValidators(registerValidator, { body: {} });

    expect(error.statusCode).toBe(400);
    for (const message of [
      "Name is required",
      "Email is required",
      "Phone is required",
      "Password is required",
      "Role is required",
    ]) {
      expect(error.message).toContain(message);
    }
  });

  test.each([
    ["name", "O", "Name must be 2-30 characters"],
    ["name", "x".repeat(31), "Name must be 2-30 characters"],
    ["email", "not-an-email", "Invalid email address"],
    ["phone", "12345", "Phone must be a valid Egyptian mobile number"],
    ["phone", "+14155552671", "Phone must be a valid Egyptian mobile number"],
    ["password", "short1", "Password must be 8-20 characters"],
    ["password", "a".repeat(21) + "1", "Password must be 8-20 characters"],
    ["password", "12345678", "Password must contain a letter"],
    ["password", "abcdefgh", "Password must contain a number"],
    ["role", "ADMIN", "Role must be PLAYER or OWNER"],
  ])("rejects %s = %p", async (field, value, message) => {
    const { error } = await runValidators(registerValidator, { body: { ...validSignup, [field]: value } });
    expect(error.message).toContain(message);
  });

  test.each(["01012345678", "01112345678", "01212345678", "01512345678", "+201012345678"])(
    "accepts the Egyptian number %s",
    async (phone) => {
      const { error } = await runValidators(registerValidator, { body: { ...validSignup, phone } });
      expect(error).toBeUndefined();
    },
  );

  test("accepts OWNER in any case", async () => {
    const { error, req } = await runValidators(registerValidator, { body: { ...validSignup, role: " Owner " } });
    expect(error).toBeUndefined();
    expect(req.body.role).toBe("OWNER");
  });
});

describe("loginValidator", () => {
  test("accepts an email and password", async () => {
    const { error } = await runValidators(loginValidator, { body: { email: "a@b.com", password: "x" } });
    expect(error).toBeUndefined();
  });

  test("does not check password strength on login", async () => {
    const { error } = await runValidators(loginValidator, { body: { email: "a@b.com", password: "1" } });
    expect(error).toBeUndefined();
  });

  test("requires both fields", async () => {
    const { error } = await runValidators(loginValidator, { body: {} });
    expect(error.message).toContain("Email is required");
    expect(error.message).toContain("Password is required");
  });
});

describe("forgotPasswordValidator", () => {
  test("needs a valid email", async () => {
    expect((await runValidators(forgotPasswordValidator, { body: { email: "a@b.com" } })).error).toBeUndefined();
    expect((await runValidators(forgotPasswordValidator, { body: { email: "nope" } })).error.message).toBe(
      "Invalid email address",
    );
  });
});

describe("verifyResetCodeValidator", () => {
  test.each(["123456", " 123456 "])("accepts %p", async (resetCode) => {
    const { error } = await runValidators(verifyResetCodeValidator, { body: { resetCode } });
    expect(error).toBeUndefined();
  });

  test.each(["12345", "1234567", "abcdef", undefined])("rejects %p", async (resetCode) => {
    const { error } = await runValidators(verifyResetCodeValidator, { body: { resetCode } });
    expect(error.message).toBe("Code must be 6 digits");
  });
});

describe("changePasswordValidator", () => {
  const valid = { currentPassword: "old-pass1", newPassword: "new-pass1", confirmNewPassword: "new-pass1" };

  test("accepts matching new passwords", async () => {
    expect((await runValidators(changePasswordValidator, { body: valid })).error).toBeUndefined();
  });

  test("requires every field", async () => {
    const { error } = await runValidators(changePasswordValidator, { body: {} });
    expect(error.message).toBe(
      "Current password is required, New password is required, Confirm new password is required",
    );
  });

  test.each([
    ["short1", "New password must be 8-20 characters"],
    ["12345678", "New password must contain a letter"],
    ["abcdefgh", "New password must contain a number"],
  ])("rejects a weak new password %p", async (newPassword, message) => {
    const { error } = await runValidators(changePasswordValidator, {
      body: { ...valid, newPassword, confirmNewPassword: newPassword },
    });
    expect(error.message).toContain(message);
  });

  test("rejects a confirmation that doesn't match", async () => {
    const { error } = await runValidators(changePasswordValidator, {
      body: { ...valid, confirmNewPassword: "other-pass1" },
    });
    expect(error.message).toBe("New passwords do not match");
  });
});

describe("resetPasswordValidator", () => {
  test("accepts a strong, confirmed password", async () => {
    const { error } = await runValidators(resetPasswordValidator, {
      body: { password: "secret123", confirmPassword: "secret123" },
    });
    expect(error).toBeUndefined();
  });

  test("requires the confirmation", async () => {
    const { error } = await runValidators(resetPasswordValidator, { body: { password: "secret123" } });
    expect(error.message).toContain("Confirm password is required");
  });

  test("rejects a confirmation that doesn't match", async () => {
    const { error } = await runValidators(resetPasswordValidator, {
      body: { password: "secret123", confirmPassword: "secret124" },
    });
    expect(error.message).toBe("Passwords do not match");
  });

  test("checks password strength", async () => {
    const { error } = await runValidators(resetPasswordValidator, {
      body: { password: "abc", confirmPassword: "abc" },
    });
    expect(error.message).toContain("Password must be 8-20 characters");
  });
});

describe("updateProfileValidator", () => {
  test.each([{ name: "Omar" }, { email: "A@B.com" }, { phone: "01012345678" }])(
    "accepts %p on its own",
    async (body) => {
      expect((await runValidators(updateProfileValidator, { body })).error).toBeUndefined();
    },
  );

  test("lower-cases the email", async () => {
    const { req } = await runValidators(updateProfileValidator, { body: { email: " A@B.COM " } });
    expect(req.body.email).toBe("a@b.com");
  });

  test("needs at least one field", async () => {
    const { error } = await runValidators(updateProfileValidator, { body: { role: "ADMIN" } });
    expect(error.message).toBe("Send at least one of: name, email, phone");
  });

  test.each([
    [{ name: "O" }, "Name must be 2-30 characters"],
    [{ email: "bad" }, "Invalid email address"],
    [{ phone: "0101" }, "Phone must be a valid Egyptian mobile number"],
  ])("rejects %p", async (body, message) => {
    expect((await runValidators(updateProfileValidator, { body })).error.message).toBe(message);
  });
});
