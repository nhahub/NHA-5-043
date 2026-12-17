jest.mock("resend", () => {
  const send = jest.fn();
  return { Resend: jest.fn(() => ({ emails: { send } })), send };
});

const { send } = require("resend");
const { sendEmail, sendContactNotification } = require("../../../src/utils/sendEmail");

describe("sendEmail (password reset)", () => {
  test("sends the reset code and returns Resend's data", async () => {
    send.mockResolvedValueOnce({ data: { id: "email_1" }, error: null });

    await expect(sendEmail({ to: "omar@example.com", resetCode: "123456" })).resolves.toEqual({
      id: "email_1",
    });

    const email = send.mock.calls[0][0];
    expect(email.to).toBe("omar@example.com");
    expect(email.subject).toBe("Password Reset Code");
    expect(email.html).toContain("<h1>123456</h1>");
    expect(email.html).toContain("expires in 10 minutes");
  });

  test("throws when Resend returns an error", async () => {
    send.mockResolvedValueOnce({ data: null, error: { message: "domain not verified" } });

    await expect(sendEmail({ to: "a@b.com", resetCode: "1" })).rejects.toThrow("domain not verified");
  });
});

describe("sendContactNotification", () => {
  const message = {
    id: 7,
    name: "Ali <script>",
    phone: "01012345678",
    email: "ali@example.com",
    message: `Hi "team" & 'friends'`,
  };

  afterEach(() => {
    process.env.SUPPORT_EMAIL = "";
    process.env.RESEND_API_KEY = "re_test";
  });

  test("does nothing when SUPPORT_EMAIL is not set", async () => {
    process.env.SUPPORT_EMAIL = "";

    await expect(sendContactNotification(message)).resolves.toBeNull();
    expect(send).not.toHaveBeenCalled();
  });

  test("does nothing when RESEND_API_KEY is not set", async () => {
    process.env.SUPPORT_EMAIL = "support@el3abha.com";
    delete process.env.RESEND_API_KEY;

    await expect(sendContactNotification(message)).resolves.toBeNull();
    expect(send).not.toHaveBeenCalled();
  });

  test("emails support with the message, escaping HTML", async () => {
    process.env.SUPPORT_EMAIL = "support@el3abha.com";
    send.mockResolvedValueOnce({ data: { id: "email_2" }, error: null });

    await expect(sendContactNotification(message)).resolves.toEqual({ id: "email_2" });

    const email = send.mock.calls[0][0];
    expect(email.to).toBe("support@el3abha.com");
    expect(email.replyTo).toBe("ali@example.com");
    expect(email.subject).toBe("New contact message from Ali <script>");
    expect(email.html).toContain("New message #7");
    expect(email.html).toContain("Ali &lt;script&gt;");
    expect(email.html).toContain("Hi &quot;team&quot; &amp; &#39;friends&#39;");
    expect(email.html).toContain("<b>Email:</b> ali@example.com");
    expect(email.html).not.toContain("<script>");
  });

  test("leaves out the email line and replyTo when the sender gave no email", async () => {
    process.env.SUPPORT_EMAIL = "support@el3abha.com";
    send.mockResolvedValueOnce({ data: {}, error: null });

    await sendContactNotification({ ...message, email: null });

    const email = send.mock.calls[0][0];
    expect(email.replyTo).toBeUndefined();
    expect(email.html).not.toContain("<b>Email:</b>");
  });

  test("throws when Resend returns an error", async () => {
    process.env.SUPPORT_EMAIL = "support@el3abha.com";
    send.mockResolvedValueOnce({ data: null, error: { message: "rate limited" } });

    await expect(sendContactNotification(message)).rejects.toThrow("rate limited");
  });
});
