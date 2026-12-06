const AppError = require("../utils/appError");
const { sendSuccess } = require("../utils/apiResponse");
const ApiFeatures = require("../utils/ApiFeatures");
const { getRating } = require("../utils/rating");
const db = require("../prismaClient");

const {
  uploadToCloudinary,
  getOptimizedImageUrl,
  deleteFromCloudinary,
} = require("../utils/cloudinary");

const Venue = db.orm.public.Venue;

const loadVenues = (filter) =>
  Venue.where(filter)
    .include("photos", (photo) => photo.select("id", "imageUrl"))
    .include("reviews", (review) => review.select("rating"))
    .all();

const venueRow = (venue) => {
  const { photos, reviews, ...fields } = venue;
  return {
    ...fields,
    imageUrl: photos[0] ? photos[0].imageUrl : null,
    ...getRating(venue),
  };
};

const VENUE_FILTERS = {
  sportCategory: "exact",
  pitchSize: "exact",
  surface: "exact",
  city: "text",
  neighborhood: "text",
  hourlyPrice: "number",
  bookingDuration: "number",
  rating: "number",
  facilities: "array",
};

const VENUE_SEARCH = ["name", "city", "neighborhood", "streetAddress"];
const VENUE_SORTS = [
  "name",
  "hourlyPrice",
  "rating",
  "reviewsCount",
  "createdAt",
];

const sendVenueList = (req, res, venues, extraFilters = {}) => {
  const { items, meta } = new ApiFeatures(venues.map(venueRow), req.query)
    .filter({ ...VENUE_FILTERS, ...extraFilters })
    .search(VENUE_SEARCH)
    .sort(VENUE_SORTS, "-createdAt")
    .paginate()
    .selectFields()
    .result();

  return sendSuccess(
    res,
    { results: items.length, data: { venues: items } },
    "data retrieved successfully",
    200,
    meta,
  );
};

const findOwnedVenue = async (req) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id)) {
    throw new AppError("Venue ID is required", 400);
  }

  const venue = await Venue.whereUnique({ id }).first();

  if (!venue) {
    throw new AppError("No venue found with that ID", 404);
  }

  if (venue.ownerId !== req.user.id && req.user.role !== "ADMIN") {
    throw new AppError("You are not authorized to perform this action", 403);
  }

  return venue;
};

exports.createVenue = async (req, res, next) => {
  const publicIds = [];

  try {
    for (const file of req.files) {
      const result = await uploadToCloudinary(file.buffer, "venues");
      publicIds.push(result.public_id);
    }

    const {
      name,
      description,
      sportCategory,
      pitchSize,
      surface,
      hourlyPrice,
      bookingDuration,
      city,
      neighborhood,
      streetAddress,
      contactPhone,
      latitude,
      longitude,
      facilities,
      openingTime,
      closingTime,
      instapayAddress,
    } = req.body;

    const venue = await Venue.include("photos").create({
      ownerId: req.user.id,
      name,
      description,
      sportCategory,
      pitchSize,
      surface,
      hourlyPrice,
      bookingDuration,
      city,
      neighborhood,
      streetAddress,
      contactPhone,
      latitude,
      longitude,
      facilities,
      openingTime,
      closingTime,
      instapayAddress: instapayAddress || null,
      photos: (photos) =>
        photos.create(
          publicIds.map((publicId) => ({
            imageUrl: getOptimizedImageUrl(publicId),
            publicId,
          })),
        ),
    });

    return sendSuccess(
      res,
      { data: { venue } },
      "venue submitted for approval",
      201,
    );
  } catch (error) {
    await Promise.all(
      publicIds.map((publicId) =>
        deleteFromCloudinary(publicId).catch(console.error),
      ),
    );
    next(error);
  }
};

exports.getAllVenues = async (req, res, next) => {
  const venues = await loadVenues({ status: "approved", isActive: true });
  return sendVenueList(req, res, venues);
};

exports.getVenue = async (req, res, next) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id)) {
    return next(new AppError("Venue ID is required", 400));
  }

  const venue = await Venue.whereUnique({ id })
    .include("photos", (photo) => photo.select("id", "imageUrl"))
    .include("reviews", (review) => review.select("rating"))
    .first();

  if (!venue) {
    return next(new AppError("No venue found with that ID", 404));
  }

  const isPublic = venue.status === "approved" && venue.isActive;
  const isOwner = req.user && venue.ownerId === req.user.id;
  const isAdmin = req.user && req.user.role === "ADMIN";

  if (!isPublic && !isOwner && !isAdmin) {
    return next(new AppError("No venue found with that ID", 404));
  }

  const { reviews, ...details } = venue;
  return sendSuccess(
    res,
    { data: { venue: { ...details, ...getRating(venue) } } },
    "data retrieved successfully",
    200,
  );
};

exports.getMyVenues = async (req, res, next) => {
  const venues = await loadVenues({ ownerId: req.user.id });
  return sendVenueList(req, res, venues, {
    status: "exact",
    isActive: "boolean",
  });
};

exports.pauseVenue = async (req, res, next) => {
  const venue = await findOwnedVenue(req);

  const pausedVenue = await Venue.whereUnique({ id: venue.id }).update({
    isActive: false,
  });

  return sendSuccess(
    res,
    { data: { venue: pausedVenue } },
    "Venue paused",
    200,
  );
};

exports.resumeVenue = async (req, res, next) => {
  const venue = await findOwnedVenue(req);

  const resumedVenue = await Venue.whereUnique({ id: venue.id }).update({
    isActive: true,
  });

  return sendSuccess(
    res,
    { data: { venue: resumedVenue } },
    "Venue resumed",
    200,
  );
};

exports.deleteVenue = async (req, res, next) => {
  const venue = await findOwnedVenue(req);

  await Venue.whereUnique({ id: venue.id }).delete();

  return res.status(204).send();
};

exports.getAllVenuesAdmin = async (req, res, next) => {
  const venues = await loadVenues({});
  return sendVenueList(req, res, venues, {
    status: "exact",
    isActive: "boolean",
    ownerId: "number",
  });
};

exports.approveVenue = async (req, res, next) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id)) {
    return next(new AppError("Venue ID is required", 400));
  }

  const venue = await Venue.whereUnique({ id }).update({
    status: "approved",
    rejectionReason: null,
  });

  if (!venue) {
    return next(new AppError("No venue found with that ID", 404));
  }

  return sendSuccess(res, { data: { venue } }, "Venue approved", 200);
};

exports.rejectVenue = async (req, res, next) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id)) {
    return next(new AppError("Venue ID is required", 400));
  }

  const venue = await Venue.whereUnique({ id }).update({
    status: "rejected",
    rejectionReason: req.body.rejectionReason,
  });

  if (!venue) {
    return next(new AppError("No venue found with that ID", 404));
  }

  return sendSuccess(res, null, "Venue rejected", 200);
};
