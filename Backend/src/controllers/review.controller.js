const AppError = require("../utils/appError");
const { sendSuccess } = require("../utils/apiResponse");
const { getRating, refreshVenueRating } = require("../utils/rating");
const { getBookingTimes } = require("../utils/bookingTime");
const { findPage } = require("../utils/dbList");
const db = require("../prismaClient");

const Venue = db.orm.public.Venue;
const Booking = db.orm.public.Booking;
const Review = db.orm.public.Review;

exports.getVenueReviews = async (req, res) => {
  const venueId = Number(req.params.venueId);
  const venue = Number.isInteger(venueId) ? await Venue.whereUnique({ id: venueId }).first() : null;
  if (!venue) throw new AppError("venue.notFound", 404);

  // Only the page of reviews is read; the average and count are saved on the venue.
  const { items, meta } = await findPage(Review.where({ venueId }), req.query, {
    model: "Review",
    filters: { rating: "number" },
    sorts: ["createdAt", "rating"],
    defaultSort: "-createdAt",
    include: (reviews) => reviews.include("user", (user) => user.select("id", "name")),
    map: (review) => ({
      id: review.id,
      rating: review.rating,
      comment: review.comment,
      createdAt: review.createdAt,
      user: { id: review.user.id, name: review.user.name },
    }),
  });

  return sendSuccess(
    res,
    { ...getRating(venue), reviews: items },
    "review.fetched",
    200,
    meta,
  );
};

exports.addReview = async (req, res) => {
  const venueId = Number(req.params.venueId);
  const { rating, comment } = req.body;

  const venue = await Venue.whereUnique({ id: venueId }).first();
  if (!venue) throw new AppError("venue.notFound", 404);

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
    throw new AppError("review.onlyAfterPlaying", 403);
  }

  const data = { rating, comment: comment || null };
  const existing = await Review.where({ userId: req.user.id, venueId }).first();

  let review;
  if (existing) {
    review = await Review.whereUnique({ id: existing.id }).update(data);
  } else {
    review = await Review.create({ ...data, userId: req.user.id, venueId });
  }
  await refreshVenueRating(venueId);

  return sendSuccess(
    res,
    { review },
    existing ? "review.updated" : "review.added",
    existing ? 200 : 201,
  );
};

exports.deleteReview = async (req, res) => {
  const venueId = Number(req.params.venueId);

  const review = await Review.where({ userId: req.user.id, venueId }).first();
  if (!review) throw new AppError("review.notReviewed", 404);

  await Review.whereUnique({ id: review.id }).delete();
  await refreshVenueRating(venueId);

  return sendSuccess(res, { venueId }, "review.deleted");
};
