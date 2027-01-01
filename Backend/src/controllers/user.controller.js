const AppError = require("../utils/appError");
const { sendSuccess } = require("../utils/apiResponse");
const { PUBLIC_USER_FIELDS, sanitizeUser } = require("../utils/sanitizeUser");
const db = require("../prismaClient");

const {
  uploadToCloudinary,
  deleteFromCloudinary,
  getOptimizedImageUrl,
} = require("../utils/cloudinary");

const User = db.orm.public.User;
const Venue = db.orm.public.Venue;
const Booking = db.orm.public.Booking;

exports.getUserProfile = async (req, res, next) => {
  const user = await User.whereUnique({ id: req.user.id })
    .select(...PUBLIC_USER_FIELDS)
    .first();

  if (!user) {
    return next(new AppError("auth.userNotFound", 404));
  }

  return sendSuccess(
    res,
    { user: sanitizeUser(user) },
    "user.profileFetched",
    200,
  );
};

exports.updateUserProfile = async (req, res, next) => {
  const { name, email, phone } = req.body;

  const updates = {};
  let hasUpdates = false;

  if (name) {
    updates.name = name;
    hasUpdates = true;
  }

  if (phone) {
    updates.phone = phone;
    hasUpdates = true;
  }

  if (email) {
    const existing = await User.select("id")
      .where({ email })
      .where((u) => u.id.neq(req.user.id))
      .first();

    if (existing) {
      return next(new AppError("auth.emailExists", 409));
    }

    updates.email = email;
    hasUpdates = true;
  }

  const query = User.whereUnique({ id: req.user.id }).select(
    ...PUBLIC_USER_FIELDS,
  );

  const updatedUser = hasUpdates
    ? await query.update(updates)
    : await query.first();

  if (!updatedUser) {
    return next(new AppError("auth.userNotFound", 404));
  }

  return sendSuccess(
    res,
    { user: sanitizeUser(updatedUser) },
    "user.profileUpdated",
    200,
  );
};

exports.uploadProfilePicture = async (req, res, next) => {
  if (!req.file) {
    return next(new AppError("user.pictureRequired", 400));
  }

  const currentUser = await User.whereUnique({ id: req.user.id })
    .select("id", "profilePicturePublicId")
    .first();

  if (!currentUser) {
    return next(new AppError("auth.userNotFound", 404));
  }

  let publicId;

  try {
    const result = await uploadToCloudinary(
      req.file.buffer,
      "profile_pictures",
    );
    publicId = result.public_id;
  } catch {
    return next(new AppError("user.pictureUploadFailed", 500));
  }

  let updatedUser;
  try {
    updatedUser = await User.whereUnique({ id: req.user.id })
      .select(...PUBLIC_USER_FIELDS)
      .update({
        profilePicture: getOptimizedImageUrl(publicId),
        profilePicturePublicId: publicId,
      });
  } catch (error) {
    await deleteFromCloudinary(publicId);
    throw error;
  }

  if (currentUser.profilePicturePublicId) {
    await deleteFromCloudinary(currentUser.profilePicturePublicId).catch(
      console.error,
    );
  }

  return sendSuccess(
    res,
    { user: sanitizeUser(updatedUser) },
    "user.pictureUploaded",
    200,
  );
};

exports.deleteProfilePicture = async (req, res, next) => {
  const user = await User.whereUnique({ id: req.user.id })
    .select("id", "profilePicture", "profilePicturePublicId")
    .first();

  if (!user.profilePicture) {
    return next(new AppError("user.noPictureToDelete", 400));
  }

  if (user.profilePicturePublicId) {
    try {
      await deleteFromCloudinary(user.profilePicturePublicId);
    } catch {
      return next(
        new AppError("user.pictureDeleteFailed", 500),
      );
    }
  }

  await User.whereUnique({ id: req.user.id }).update({
    profilePicture: null,
    profilePicturePublicId: null,
  });

  return res.status(204).send();
};
