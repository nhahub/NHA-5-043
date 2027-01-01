const multer = require("multer");

const AppError = require("../utils/appError");

const uploadReceipt = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ["image/jpeg", "image/png", "application/pdf"];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new AppError("upload.receiptType", 400), false);
  },
});

module.exports = uploadReceipt;
