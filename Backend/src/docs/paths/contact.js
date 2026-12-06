const { META, ok, fail, noContent, authErrors, bearer, pathId, q, pageParams, sortParam, listQueryErrors, jsonBody } = require("../helpers");

const SORTS = ["createdAt", "name"];

const row = {
  id: 12,
  name: "Ahmed Ali",
  phone: "01012345678",
  email: "ahmed@example.com",
  message: "I paid the deposit but my booking is still pending.",
  status: "new",
  userId: 47,
  sentBy: { id: 47, name: "Ahmed Ali", role: "PLAYER" },
  createdAt: "2026-12-04 14:30:00",
};

module.exports = {
  "/contact": {
    post: {
      tags: ["Contact"],
      summary: "Send a Contact us message",
      description:
        "Public, no token needed. " +
        "Limited to 5 messages per 15 minutes per IP. " +
        "If `SUPPORT_EMAIL` is set the support inbox also gets an email.",
      security: [],
      requestBody: jsonBody(
        {
          type: "object",
          required: ["name", "phone", "message"],
          properties: {
            name: { type: "string", minLength: 2, maxLength: 60 },
            phone: { type: "string", description: "Egyptian mobile number" },
            email: { type: "string", format: "email", maxLength: 100 },
            message: { type: "string", minLength: 10, maxLength: 2000 },
          },
        },
        { name: "Ahmed Ali", phone: "01012345678", email: "ahmed@example.com", message: "I paid the deposit but my booking is still pending." },
      ),
      responses: {
        201: ok("Saved", "message sent, our team will get back to you within 24 hours", {
          message: { id: 12, createdAt: "2026-12-04 14:30:00" },
        }),
        400: fail("Validation error", {
          name: "Name is required",
          phone: "Phone must be a valid Egyptian mobile number",
          email: "Email is not valid",
          message: "Message must be 10-2000 characters",
        }),
        429: fail("Too many messages", "You've sent several messages already. Please wait a few minutes before sending another."),
      },
    },
  },

  "/admins/messages": {
    get: {
      tags: ["Admin dashboard"],
      summary: "Messages page (Contact us inbox)",
      security: bearer,
      parameters: [
        q("status", "The tab", { type: "string", enum: ["all", "new", "read", "resolved"] }),
        q("search", "Name, phone, email or message text", { type: "string" }),
        sortParam(SORTS, "-createdAt"),
        ...pageParams,
      ],
      responses: {
        200: ok("Inbox", "messages fetched", { counts: { all: 9, new: 3, read: 4, resolved: 2 }, messages: [row] }, META),
        400: fail("Bad query", { status: "status must be all, new, read or resolved", ...listQueryErrors(SORTS) }),
        ...authErrors(),
      },
    },
  },

  "/admins/messages/{id}": {
    patch: {
      tags: ["Admin dashboard"],
      summary: "Mark a message new, read or resolved",
      security: bearer,
      parameters: [pathId("id", "Message id")],
      requestBody: jsonBody(
        { type: "object", required: ["status"], properties: { status: { type: "string", enum: ["new", "read", "resolved"] } } },
        { status: "resolved" },
      ),
      responses: {
        200: ok("Updated", "message marked resolved", { message: { id: 12, status: "resolved" } }),
        400: fail("Validation error", { badId: "Invalid message id", status: "status must be new, read or resolved" }),
        ...authErrors(),
        404: fail("Not found", "Message not found"),
      },
    },
    delete: {
      tags: ["Admin dashboard"],
      summary: "Delete a message",
      security: bearer,
      parameters: [pathId("id", "Message id")],
      responses: {
        204: noContent("Deleted"),
        400: fail("Bad id", "Invalid message id"),
        ...authErrors(),
        404: fail("Not found", "Message not found"),
      },
    },
  },
};
