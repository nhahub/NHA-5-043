// A venue's average rating and review count are saved on the venue itself
// (Venue.rating and Venue.reviewsCount), so lists can filter and sort by them in the
// database instead of loading every review. Call refreshVenueRating after any change
// to a venue's reviews.
const db = require("../prismaClient");

const run = (plan) => db.runtime().execute(plan);

/**
 * Works out the venue's average (rounded to one decimal, null when it has no reviews)
 * and count from its reviews, in one statement so the two always agree.
 */
const refreshVenueRating = (venueId) => {
  const id = Number(venueId);
  return run(
    db.raw.sql`
      UPDATE "Venue" SET
        "rating" = (SELECT ROUND(AVG("rating")::numeric, 1)::float8 FROM "Review" WHERE "venueId" = ${id}::int4),
        "reviewsCount" = (SELECT COUNT(*)::int4 FROM "Review" WHERE "venueId" = ${id}::int4)
      WHERE "id" = ${id}::int4
    `.affectedCount().build(),
  );
};

/** Same as refreshVenueRating, for every venue at once (used after seeding). */
const refreshAllVenueRatings = () =>
  run(
    db.raw.sql`
      UPDATE "Venue" AS v SET
        "rating" = t."rating",
        "reviewsCount" = COALESCE(t."count", 0)
      FROM "Venue" AS all_venues
      LEFT JOIN (
        SELECT "venueId", ROUND(AVG("rating")::numeric, 1)::float8 AS "rating", COUNT(*)::int4 AS "count"
        FROM "Review" GROUP BY "venueId"
      ) AS t ON t."venueId" = all_venues."id"
      WHERE v."id" = all_venues."id"
    `.affectedCount().build(),
  );

/** The rating fields of a venue row, for responses that pick fields by hand. */
const getRating = (venue) => ({
  rating: venue.rating ?? null,
  reviewsCount: venue.reviewsCount ?? 0,
});

module.exports = { refreshVenueRating, refreshAllVenueRatings, getRating };
