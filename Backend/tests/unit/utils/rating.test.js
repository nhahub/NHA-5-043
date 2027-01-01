jest.mock("../../../src/prismaClient", () => require("../../helpers/mockDb").db);

const { resetDb, rawCalls } = require("../../helpers/mockDb");
const { refreshVenueRating, refreshAllVenueRatings, getRating } = require("../../../src/utils/rating");

beforeEach(resetDb);

test("refreshVenueRating recomputes one venue's average and count from its reviews", async () => {
  await refreshVenueRating("12");

  const [plan] = rawCalls();
  expect(plan.values).toEqual([12, 12, 12]);
  expect(plan.sql).toContain('"rating" = (SELECT ROUND(AVG("rating")::numeric, 1)::float8 FROM "Review"');
  expect(plan.sql).toContain('"reviewsCount" = (SELECT COUNT(*)::int4 FROM "Review"');
});

test("refreshAllVenueRatings updates every venue in one statement", async () => {
  await refreshAllVenueRatings();

  const [plan] = rawCalls();
  expect(plan.values).toEqual([]);
  expect(plan.sql).toMatch(/^UPDATE "Venue" AS v SET/);
  expect(plan.sql).toContain('GROUP BY "venueId"');
});

test("getRating reads the saved columns, with defaults for a venue without them", () => {
  expect(getRating({ rating: 4.5, reviewsCount: 2 })).toEqual({ rating: 4.5, reviewsCount: 2 });
  expect(getRating({})).toEqual({ rating: null, reviewsCount: 0 });
});
