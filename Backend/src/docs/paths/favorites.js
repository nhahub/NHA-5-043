const { META, ok, fail, authErrors, bearer, pathId, q, pageParams, sortParam, listQueryErrors } = require("../helpers");
const ex = require("../examples");

const tags = ["Favorites"];
const SORTS = ["name", "hourlyPrice", "rating", "favoritedAt"];
const venueId = pathId("venueId", "Venue id");

const card = {
  id: 3,
  name: "Greenfield Arena",
  sportCategory: "football",
  city: "Cairo",
  neighborhood: "Nasr City",
  hourlyPrice: 600,
  imageUrl: ex.photo.imageUrl,
  rating: 4.8,
  reviewsCount: 124,
  isFavorite: true,
  favoritedAt: "2026-12-01T18:00:00.000Z",
};

module.exports = {
  "/favorites": {
    get: {
      tags,
      summary: "My favorite stadiums (player)",
      description: "Only stadiums that can still be booked (approved and active).",
      security: bearer,
      parameters: [
        q("sport", "The tab", { type: "string", enum: ["football", "padel", "basketball", "tennis", "squash", "volleyball"] }),
        q("city", "City contains", { type: "string" }),
        q("hourlyPrice[lte]", "Max price", { type: "number" }),
        q("rating[gte]", "Min rating", { type: "number" }),
        q("search", "Name, city or neighborhood", { type: "string" }),
        sortParam(SORTS, "-favoritedAt"),
        ...pageParams,
      ],
      responses: {
        200: ok("Favorites", "favorites fetched", {
          counts: { all: 4, football: 2, padel: 2 },
          favorites: [card],
        }, META),
        400: fail("Bad query", {
          sport: "sport must be one of: football, padel, basketball, tennis, squash, volleyball",
          ...listQueryErrors(SORTS),
        }),
        ...authErrors(),
      },
    },
  },

  "/favorites/{venueId}": {
    post: {
      tags,
      summary: "Add to favorites, heart button (player)",
      security: bearer,
      parameters: [venueId],
      responses: {
        201: ok("Added", "added to favorites", { venueId: 3, isFavorite: true }),
        400: fail("Bad id", "Invalid venueId"),
        ...authErrors(),
        404: fail("Venue missing, not approved or paused", "Venue not found"),
        409: fail("Already a favorite", "Venue is already in your favorites"),
      },
    },
    delete: {
      tags,
      summary: "Remove from favorites (player)",
      security: bearer,
      parameters: [venueId],
      responses: {
        200: ok("Removed", "removed from favorites", { venueId: 3, isFavorite: false }),
        400: fail("Bad id", "Invalid venueId"),
        ...authErrors(),
        404: fail("Not a favorite", "Venue is not in your favorites"),
      },
    },
  },
};
