const AppError = require("../utils/appError");
const { sendSuccess } = require("../utils/apiResponse");
const { getRating } = require("../utils/rating");
const { getBookingTimes } = require("../utils/bookingTime");
const ApiFeatures = require("../utils/ApiFeatures");
const db = require("../prismaClient");

const Venue = db.orm.public.Venue;
const Booking = db.orm.public.Booking;
const Review = db.orm.public.Review;

// ---------------------------------------------------------------
// GET /reviews/venue/:venueId?rating=5&sort=-createdAt&page=1&limit=10
// All reviews of a venue + the average rating (public)
// filters: ?rating=5  ?rating[gte]=4   sort: createdAt, rating (default -createdAt)
// ---------------------------------------------------------------
exports.getVenueReviews = async (req, res) => {
  const venue = await Venue.whereUnique({ id: Number(req.params.venueId) })
    .include("reviews", (review) => review.include("user"))
    .first();
  if (!venue) throw new AppError("Venue not found", 404);

  // only send safe user fields (never the password)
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
    { ...getRating(venue), reviews: items }, // the average uses all reviews
    "reviews fetched",
    200,
    meta,
  );
};

// ---------------------------------------------------------------
// POST /reviews/venue/:venueId
// body: { "rating": 5, "comment": "..." }
// A player can review a venue after playing there.
// One review per player per venue: posting again updates it.
// ---------------------------------------------------------------
exports.addReview = async (req, res) => {
  const venueId = Number(req.params.venueId);
  const { rating, comment } = req.body;

  const venue = await Venue.whereUnique({ id: venueId }).first();
  if (!venue) throw new AppError("Venue not found", 404);

  // did this player play here? (a confirmed booking whose game has ended)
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

// ---------------------------------------------------------------
// DELETE /reviews/venue/:venueId
// The player removes their own review
// ---------------------------------------------------------------
exports.deleteReview = async (req, res) => {
  const venueId = Number(req.params.venueId);

  const review = await Review.where({ userId: req.user.id, venueId }).first();
  if (!review) throw new AppError("You have not reviewed this venue", 404);

  await Review.whereUnique({ id: review.id }).delete();

  return sendSuccess(res, { venueId }, "review deleted");
};
