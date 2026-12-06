const { Router } = require("express");

const { protect, allowedTo } = require("../middlewares/auth.middleware");
const upload = require("../middlewares/upload.middleware");

const {
  listBookingsValidator,
  availabilityValidator,
  createBlockValidator,
  blockIdValidator,
  earningsValidator,
  listVenuesValidator,
  venueIdValidator,
  addPhotosValidator,
  photoIdValidator,
} = require("../validators/owner.validator");
const {
  createVenueValidator,
  updateVenueValidator,
} = require("../validators/venue.validator");
const {
  bookingIdValidator,
  updateStatusValidator,
} = require("../validators/booking.validator");

const {
  getOverview,
  listBookings,
  getAvailability,
  createBlock,
  deleteBlock,
  getEarnings,
  listVenues,
  getVenue,
  updateVenue,
  addPhotos,
  deletePhoto,
} = require("../controllers/owner.controller");
const {
  createVenue,
  pauseVenue,
  resumeVenue,
  deleteVenue,
} = require("../controllers/venue.controller");
const {
  getBookingDetails,
  updateBookingStatus,
} = require("../controllers/booking.controller");

const router = Router();

router.use(protect, allowedTo("OWNER"));

router.get("/overview", getOverview);

router.get("/bookings", listBookingsValidator, listBookings);
router.get("/bookings/:id", bookingIdValidator, getBookingDetails);
router.patch("/bookings/:id/status", updateStatusValidator, updateBookingStatus);

router.get("/availability", availabilityValidator, getAvailability);
router.post("/venues/:id/blocks", createBlockValidator, createBlock);
router.delete("/blocks/:id", blockIdValidator, deleteBlock);

router.get("/earnings", earningsValidator, getEarnings);

router.get("/venues", listVenuesValidator, listVenues);
router.patch("/venues/:id/pause", venueIdValidator, pauseVenue);
router.patch("/venues/:id/resume", venueIdValidator, resumeVenue);
router.delete("/venues/:id", venueIdValidator, deleteVenue);

router.post("/venues", upload.venuePhotos(), createVenueValidator, createVenue);
router.get("/venues/:id", venueIdValidator, getVenue);
router.patch("/venues/:id", updateVenueValidator, updateVenue);
router.post("/venues/:id/photos", upload.array("images", 10), addPhotosValidator, addPhotos);
router.delete("/venues/:id/photos/:photoId", photoIdValidator, deletePhoto);

module.exports = router;
