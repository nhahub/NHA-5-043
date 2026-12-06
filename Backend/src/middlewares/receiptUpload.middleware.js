const multer = require("multer");

const AppError = require("../utils/appError");

// Payment receipts: JPG, PNG or PDF, max 10 MB
const uploadReceipt = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ["image/jpeg", "image/png", "application/pdf"];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new AppError("Receipt must be a JPG, PNG or PDF", 400), false);
  },
});

module.exports = uploadReceipt;
