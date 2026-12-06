const { Router } = require("express");

const { protect, allowedTo } = require("../middlewares/auth.middleware");

const {
  getFavoritesValidator,
  venueIdValidator,
} = require("../validators/favorite.validator");

const {
  getMyFavorites,
  addFavorite,
  removeFavorite,
} = require("../controllers/favorite.controller");

const router = Router();

router.use(protect, allowedTo("PLAYER"));

router.get("/", getFavoritesValidator, getMyFavorites);
router.post("/:venueId", venueIdValidator, addFavorite);
router.delete("/:venueId", venueIdValidator, removeFavorite);

module.exports = router;
