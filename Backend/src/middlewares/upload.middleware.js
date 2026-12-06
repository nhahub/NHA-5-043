const multer = require("multer");

const AppError = require("../utils/appError");

const MAX_VENUE_PHOTOS = 10;

const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new AppError("Only JPEG, PNG, and WebP images are allowed", 400), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 1024 * 1024 * 5 },
});

upload.venuePhotos = () => {
  const parse = upload.fields([
    { name: "image", maxCount: 1 },
    { name: "images", maxCount: MAX_VENUE_PHOTOS },
  ]);
  return (req, res, next) =>
    parse(req, res, (error) => {
      if (error) {
        if (error.code === "LIMIT_UNEXPECTED_FILE" || error.code === "LIMIT_FILE_COUNT") {
          return next(new AppError(`A stadium can have up to ${MAX_VENUE_PHOTOS} photos`, 400));
        }
        return next(error);
      }
      const files = req.files || {};
      req.files = [...(files.image || []), ...(files.images || [])];
      if (req.files.length > MAX_VENUE_PHOTOS) {
        return next(new AppError(`A stadium can have up to ${MAX_VENUE_PHOTOS} photos`, 400));
      }
      next();
    });
};

module.exports = upload;
