const AppError = require("../utils/appError");
const { sendSuccess } = require("../utils/apiResponse");
const { sendContactNotification } = require("../utils/sendEmail");
const ApiFeatures = require("../utils/ApiFeatures");
const db = require("../prismaClient");

const ContactMessage = db.orm.public.ContactMessage;

const STATUSES = ["new", "read", "resolved"];

// One row of the admin "Messages" table
function messageRow(msg) {
  return {
    id: msg.id,
    name: msg.name,
    phone: msg.phone,
    email: msg.email,
    message: msg.message,
    status: msg.status,
    userId: msg.userId,
    sentBy: msg.user ? { id: msg.user.id, name: msg.user.name, role: msg.user.role } : null,
    createdAt: msg.createdAt,
  };
}

async function findMessage(id) {
  const msg = await ContactMessage.whereUnique({ id: Number(id) }).first();
  if (!msg) throw new AppError("Message not found", 404);
  return msg;
}

// ---------------------------------------------------------------
// POST /contact   body: { name, phone, email?, message }
// "Send message" on the Contact us page. Guests and signed in users.
// ---------------------------------------------------------------
exports.sendMessage = async (req, res) => {
  const { name, phone, email, message } = req.body; // validated + trimmed

  const msg = await ContactMessage.create({
    userId: req.user ? req.user.id : null,
    name,
    phone,
    email: email || (req.user ? req.user.email : null),
    message,
  });

  // email the support inbox in the background; the player doesn't wait for it
  sendContactNotification(msg).catch((error) =>
    console.error("Contact notification email failed:", error.message),
  );

  return sendSuccess(
    res,
    { message: { id: msg.id, createdAt: msg.createdAt } },
    "message sent, our team will get back to you within 24 hours",
    201,
  );
};

// ---------------------------------------------------------------
// GET /admins/messages?status=new&search=ahmed&page=1&limit=20
// Admin inbox: tab counts + one page of messages (newest first)
// search: name, phone, email or the message text
// ---------------------------------------------------------------
exports.listMessages = async (req, res) => {
  const status = req.query.status || "all";

  const all = await ContactMessage.include("user")
    .orderBy((m) => m.createdAt.desc())
    .all();
  const rows = all.map(messageRow);

  const counts = { all: rows.length };
  for (const s of STATUSES) counts[s] = rows.filter((r) => r.status === s).length;

  const { items, meta } = new ApiFeatures(rows, { ...req.query, status })
    .filter({ status: "exact" })
    .search(["name", "phone", "email", "message"])
    .sort(["createdAt", "name"], "-createdAt")
    .paginate()
    .selectFields()
    .result();

  return sendSuccess(res, { counts, messages: items }, "messages fetched", 200, meta);
};

// ---------------------------------------------------------------
// PATCH /admins/messages/:id   body: { "status": "resolved" }
// ---------------------------------------------------------------
exports.updateMessageStatus = async (req, res) => {
  const msg = await findMessage(req.params.id);

  const updated = await ContactMessage.whereUnique({ id: msg.id }).update({
    status: req.body.status,
  });

  return sendSuccess(res, { message: { id: updated.id, status: updated.status } }, `message marked ${updated.status}`);
};

// ---------------------------------------------------------------
// DELETE /admins/messages/:id
// ---------------------------------------------------------------
exports.deleteMessage = async (req, res) => {
  const msg = await findMessage(req.params.id);
  await ContactMessage.whereUnique({ id: msg.id }).delete();
  return res.status(204).send();
};
