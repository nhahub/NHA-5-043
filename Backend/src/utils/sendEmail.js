const { Resend } = require("resend");

const resend = new Resend(process.env.RESEND_API_KEY);

exports.sendEmail = async ({ to, resetCode }) => {
  const { data, error } = await resend.emails.send({
    from: "Your App <onboarding@resend.dev>",
    to,
    subject: "Password Reset Code",
    html: `
    <h2>Password Reset</h2>
    <p>Your password reset code is:</p>
    <h1>${resetCode}</h1>
    <p>This code expires in 10 minutes.</p>
  `,
  });

  if (error) throw new Error(error.message);

  return data;
};

const escapeHtml = (text) =>
  String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

exports.sendContactNotification = async (msg) => {
  const to = process.env.SUPPORT_EMAIL;
  if (!to || !process.env.RESEND_API_KEY) return null;

  const { data, error } = await resend.emails.send({
    from: "El3abha <onboarding@resend.dev>",
    to,
    replyTo: msg.email || undefined,
    subject: `New contact message from ${msg.name}`,
    html: `
    <h2>New message #${msg.id}</h2>
    <p><b>Name:</b> ${escapeHtml(msg.name)}</p>
    <p><b>Phone:</b> ${escapeHtml(msg.phone)}</p>
    ${msg.email ? `<p><b>Email:</b> ${escapeHtml(msg.email)}</p>` : ""}
    <p style="white-space:pre-wrap">${escapeHtml(msg.message)}</p>
  `,
  });

  if (error) throw new Error(error.message);
  return data;
};
