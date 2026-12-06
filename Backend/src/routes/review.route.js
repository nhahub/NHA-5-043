const { Router } = require("express");

const { protect, allowedTo } = require("../middlewares/auth.middleware");

const {
  venueIdValidator,
  addReviewValidator,
} = require("../validators/review.validator");

const {
  getVenueReviews,
  addReview,
  deleteReview,
} = require("../controllers/review.controller");

const router = Router();

router.get("/venue/:venueId", venueIdValidator, getVenueReviews);

router.post(
  "/venue/:venueId",
  protect,
  allowedTo("PLAYER"),
  addReviewValidator,
  addReview,
);
router.delete(
  "/venue/:venueId",
  protect,
  allowedTo("PLAYER"),
  venueIdValidator,
  deleteReview,
);

module.exports = router;
