const { Router } = require("express");

const { protect, allowedTo } = require("../middlewares/auth.middleware");
const uploadReceipt = require("../middlewares/receiptUpload.middleware");

const {
  getSlotsValidator,
  checkoutValidator,
  createBookingValidator,
  venueBookingsValidator,
  updateStatusValidator,
  myBookingsValidator,
  bookingIdValidator,
} = require("../validators/booking.validator");

const {
  getVenueSlots,
  getCheckout,
  createBooking,
  getMyBookings,
  getVenueBookings,
  updateBookingStatus,
  getBookingDetails,
} = require("../controllers/booking.controller");

const router = Router();
router.get("/venues/:id/slots", getSlotsValidator, getVenueSlots);

router.get("/checkout", protect, checkoutValidator, getCheckout);

router.post(
  "/",
  protect,
  allowedTo("PLAYER"),
  uploadReceipt.single("receipt"),
  createBookingValidator,
  createBooking,
);

router.get(
  "/my",
  protect,
  allowedTo("PLAYER"),
  myBookingsValidator,
  getMyBookings,
);

router.get(
  "/venue/:venueId",
  protect,
  allowedTo("OWNER", "ADMIN"),
  venueBookingsValidator,
  getVenueBookings,
);

router.patch(
  "/:id/status",
  protect,
  allowedTo("OWNER", "ADMIN"),
  updateStatusValidator,
  updateBookingStatus,
);

router.get("/:id", protect, bookingIdValidator, getBookingDetails);

module.exports = router;
