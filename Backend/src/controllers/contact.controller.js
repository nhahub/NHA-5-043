const AppError = require("../utils/appError");
const { sendSuccess } = require("../utils/apiResponse");
const { sendContactNotification } = require("../utils/sendEmail");
const ApiFeatures = require("../utils/ApiFeatures");
const db = require("../prismaClient");

const ContactMessage = db.orm.public.ContactMessage;

const STATUSES = ["new", "read", "resolved"];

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

exports.sendMessage = async (req, res) => {
  const { name, phone, email, message } = req.body;

  const msg = await ContactMessage.create({
    name,
    phone,
    email: email || null,
    message,
  });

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

exports.updateMessageStatus = async (req, res) => {
  const msg = await findMessage(req.params.id);

  const updated = await ContactMessage.whereUnique({ id: msg.id }).update({
    status: req.body.status,
  });

  return sendSuccess(res, { message: { id: updated.id, status: updated.status } }, `message marked ${updated.status}`);
};

exports.deleteMessage = async (req, res) => {
  const msg = await findMessage(req.params.id);
  await ContactMessage.whereUnique({ id: msg.id }).delete();
  return res.status(204).send();
};
