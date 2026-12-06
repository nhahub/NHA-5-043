const AppError = require("../utils/appError");
const { sendSuccess } = require("../utils/apiResponse");
const { isUniqueViolation } = require("../utils/isUniqueViolation");
const { getRating } = require("../utils/rating");
const ApiFeatures = require("../utils/ApiFeatures");
const db = require("../prismaClient");

const Venue = db.orm.public.Venue;
const Favorite = db.orm.public.Favorite;

// One stadium card on the Favorites page
function venueCard(venue) {
  return {
    id: venue.id,
    name: venue.name,
    sportCategory: venue.sportCategory,
    city: venue.city,
    neighborhood: venue.neighborhood,
    hourlyPrice: venue.hourlyPrice,
    imageUrl: venue.photos?.[0]?.imageUrl || null,
    ...getRating(venue), // ★ 4.8 (124 reviews)
    isFavorite: true, // the filled heart
  };
}

// Only show venues that players can still book
function isVisible(venue) {
  return venue.status === "approved" && venue.isActive;
}

// ---------------------------------------------------------------
// GET /favorites?sport=football&sort=-rating&page=1&limit=10
// Favorites page: tab counts + the stadium cards
// filters: ?sport=football (the tabs)  ?city=cairo  ?hourlyPrice[lte]=800  ?rating[gte]=4
//          ?search=arena (name, city or neighborhood)
// sort:    name, hourlyPrice, rating, favoritedAt   (default -favoritedAt = last added first)
// ---------------------------------------------------------------
exports.getMyFavorites = async (req, res) => {
  const favorites = await Favorite.where({ userId: req.user.id })
    .include("venue", (venue) => venue.include("photos").include("reviews"))
    .orderBy((f) => f.createdAt.desc())
    .all();

  const visible = favorites.filter((f) => isVisible(f.venue));
  const venues = visible.map((f) => f.venue);

  // numbers in the tabs: All favorites (4), Football (2) ...
  const counts = { all: venues.length };
  for (const venue of venues) {
    counts[venue.sportCategory] = (counts[venue.sportCategory] || 0) + 1;
  }

  const cards = visible.map((f) => ({ ...venueCard(f.venue), favoritedAt: f.createdAt }));
  const query = { ...req.query, sportCategory: req.query.sport }; // ?sport= is the tab

  const { items, meta } = new ApiFeatures(cards, query)
    .filter({ sportCategory: "exact", city: "text", hourlyPrice: "number", rating: "number" })
    .search(["name", "city", "neighborhood"])
    .sort(["name", "hourlyPrice", "rating", "favoritedAt"], "-favoritedAt")
    .paginate()
    .selectFields()
    .result();

  return sendSuccess(res, { counts, favorites: items }, "favorites fetched", 200, meta);
};

// ---------------------------------------------------------------
// POST /favorites/:venueId
// Heart button: add to favorites
// ---------------------------------------------------------------
exports.addFavorite = async (req, res) => {
  const venueId = Number(req.params.venueId);

  const venue = await Venue.whereUnique({ id: venueId }).first();
  if (!venue || !isVisible(venue)) throw new AppError("Venue not found", 404);

  try {
    await Favorite.create({ userId: req.user.id, venueId });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError("Venue is already in your favorites", 409);
    }
    throw error;
  }

  return sendSuccess(res, { venueId, isFavorite: true }, "added to favorites", 201);
};

// ---------------------------------------------------------------
// DELETE /favorites/:venueId
// Heart button: remove from favorites
// ---------------------------------------------------------------
exports.removeFavorite = async (req, res) => {
  const venueId = Number(req.params.venueId);

  const favorite = await Favorite.where({ userId: req.user.id, venueId }).first();
  if (!favorite) throw new AppError("Venue is not in your favorites", 404);

  await Favorite.whereUnique({ id: favorite.id }).delete();

  return sendSuccess(res, { venueId, isFavorite: false }, "removed from favorites");
};
