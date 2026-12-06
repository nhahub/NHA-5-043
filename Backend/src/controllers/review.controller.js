const AppError = require("../utils/appError");
const { sendSuccess } = require("../utils/apiResponse");
const { getRating } = require("../utils/rating");
const { getBookingTimes } = require("../utils/bookingTime");
const ApiFeatures = require("../utils/ApiFeatures");
const db = require("../prismaClient");

const Venue = db.orm.public.Venue;
const Booking = db.orm.public.Booking;
const Review = db.orm.public.Review;

exports.getVenueReviews = async (req, res) => {
  const venue = await Venue.whereUnique({ id: Number(req.params.venueId) })
    .include("reviews", (review) => review.include("user"))
    .first();
  if (!venue) throw new AppError("Venue not found", 404);

  const rows = venue.reviews.map((review) => ({
      id: review.id,
      rating: review.rating,
      comment: review.comment,
      createdAt: review.createdAt,
      user: { id: review.user.id, name: review.user.name },
    }));

  const { items, meta } = new ApiFeatures(rows, req.query)
    .filter({ rating: "number" })
    .sort(["createdAt", "rating"], "-createdAt")
    .paginate()
    .selectFields()
    .result();

  return sendSuccess(
    res,
    { ...getRating(venue), reviews: items },
    "reviews fetched",
    200,
    meta,
  );
};

exports.addReview = async (req, res) => {
  const venueId = Number(req.params.venueId);
  const { rating, comment } = req.body;

  const venue = await Venue.whereUnique({ id: venueId }).first();
  if (!venue) throw new AppError("Venue not found", 404);

  const confirmed = await Booking.where({
    playerId: req.user.id,
    venueId,
    status: "confirmed",
  }).all();
  const now = new Date();
  const played = confirmed.some(
    (booking) => getBookingTimes({ ...booking, venue }).end < now,
  );
  if (!played) {
    throw new AppError("You can only review a venue after playing there", 403);
  }

  const data = { rating, comment: comment || null };
  const existing = await Review.where({ userId: req.user.id, venueId }).first();

  let review;
  if (existing) {
    review = await Review.whereUnique({ id: existing.id }).update(data);
  } else {
    review = await Review.create({ ...data, userId: req.user.id, venueId });
  }

  return sendSuccess(
    res,
    { review },
    existing ? "review updated" : "review added",
    existing ? 200 : 201,
  );
};

exports.deleteReview = async (req, res) => {
  const venueId = Number(req.params.venueId);

  const review = await Review.where({ userId: req.user.id, venueId }).first();
  if (!review) throw new AppError("You have not reviewed this venue", 404);

  await Review.whereUnique({ id: review.id }).delete();

  return sendSuccess(res, { venueId }, "review deleted");
};
