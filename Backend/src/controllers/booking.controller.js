const AppError = require("../utils/appError");
const { sendSuccess } = require("../utils/apiResponse");
const { isUniqueViolation } = require("../utils/isUniqueViolation");
const {
  uploadToCloudinary,
  deleteFromCloudinary,
} = require("../utils/cloudinary");
const {
  getSlots,
  getPageStatus,
  isSlotBlocked,
} = require("../utils/bookingTime");
const ApiFeatures = require("../utils/ApiFeatures");
const db = require("../prismaClient");

const Venue = db.orm.public.Venue;
const Booking = db.orm.public.Booking;
const Favorite = db.orm.public.Favorite;
const BlockedSlot = db.orm.public.BlockedSlot;

const DEPOSIT_PERCENT = 0.2;
const ACTIVE_STATUSES = ["pending", "confirmed"];

function isPastSlot(date, slot) {
  const slotStart = new Date(`${date}T00:00:00`);
  slotStart.setMinutes(slot.start);
  return slotStart < new Date();
}

function getPrices(venue) {
  const total = Math.round((venue.hourlyPrice * venue.bookingDuration) / 60);
  const deposit = Math.round(total * DEPOSIT_PERCENT);
  return { total, deposit, payAtVenue: total - deposit };
}

function venueSummary(venue) {
  return {
    id: venue.id,
    name: venue.name,
    city: venue.city,
    neighborhood: venue.neighborhood,
    streetAddress: venue.streetAddress,
    latitude: venue.latitude ?? null,
    longitude: venue.longitude ?? null,
    sportCategory: venue.sportCategory,
    imageUrl: venue.photos?.[0]?.imageUrl || null,
  };
}

function hideInternalFields(booking) {
  const { receiptPublicId, ...rest } = booking;
  return rest;
}

function historyRow(booking) {
  return {
    id: booking.id,
    venue: venueSummary(booking.venue),
    date: new Date(booking.date).toISOString().slice(0, 10),
    startTime: booking.startTime,
    endTime: booking.endTime,
    paid: booking.depositPaid,
    totalPrice: booking.totalPrice,
    status: getPageStatus(booking),
  };
}

async function checkSlot(venueId, date, startTime) {
  const venue = await Venue.whereUnique({ id: Number(venueId) })
    .include("photos")
    .first();
  if (!venue || venue.status !== "approved" || !venue.isActive) {
    throw new AppError("Venue not found", 404);
  }

  const slot = getSlots(venue).find((s) => s.startTime === startTime);
  if (!slot) {
    throw new AppError(
      `Invalid time. Venue is open ${venue.openingTime} - ${venue.closingTime}`,
      400,
    );
  }
  if (isPastSlot(date, slot)) {
    throw new AppError("This time has already passed", 400);
  }

  const blocks = await BlockedSlot.where({ venueId: venue.id, date }).all();
  if (isSlotBlocked(slot, blocks, venue)) {
    throw new AppError("This time is not available", 409);
  }

  const existing = await Booking.where({
    venueId: venue.id,
    date: new Date(date),
    startTime,
  }).first();
  if (existing && ACTIVE_STATUSES.includes(existing.status)) {
    throw new AppError("This slot is already booked", 409);
  }

  return { venue, slot, existing };
}

exports.getVenueSlots = async (req, res) => {
  const { date } = req.query;

  const venue = await Venue.whereUnique({ id: Number(req.params.id) }).first();
  if (!venue || venue.status !== "approved" || !venue.isActive) {
    throw new AppError("Venue not found", 404);
  }

  const bookings = await Booking.where({
    venueId: venue.id,
    date: new Date(date),
  })
    .where((b) => b.status.in(ACTIVE_STATUSES))
    .all();
  const takenTimes = bookings.map((b) => b.startTime);
  const blocks = await BlockedSlot.where({ venueId: venue.id, date }).all();

  const slots = getSlots(venue).map((slot) => ({
    startTime: slot.startTime,
    endTime: slot.endTime,
    available:
      !takenTimes.includes(slot.startTime) &&
      !isPastSlot(date, slot) &&
      !isSlotBlocked(slot, blocks, venue),
  }));

  return sendSuccess(res, { price: venue.hourlyPrice, slots }, "slots fetched");
};

exports.getCheckout = async (req, res) => {
  const { venueId, date, startTime } = req.query;
  const { venue, slot } = await checkSlot(venueId, date, startTime);
  const prices = getPrices(venue);

  return sendSuccess(
    res,
    {
      // "Player details" form (pre-filled from the logged in user)
      player: {
        fullName: req.user.name,
        phone: req.user.phone,
        email: req.user.email,
      },
      // "Booking summary" card
      summary: {
        venue: venueSummary(venue),
        date,
        startTime: slot.startTime,
        endTime: slot.endTime,
        durationMinutes: venue.bookingDuration,
        currency: "EGP",
        total: prices.total,
        depositToPayNow: prices.deposit,
        payAtVenue: prices.payAtVenue,
        totalToPay: prices.deposit,
      },
      // "Transfer with InstaPay" box
      payment: {
        method: "instapay",
        amountToTransfer: prices.deposit,
        instapayAddress: venue.instapayAddress,
        recipientName: venue.name,
      },
    },
    "checkout ready",
  );
};

// ---------------------------------------------------------------
// POST /bookings   (form-data)
// "Confirm booking" button
// fields: venueId, date, startTime, fullName, phone, email, notes
// file:   receipt (JPG, PNG or PDF, max 10 MB)
// ---------------------------------------------------------------
exports.createBooking = async (req, res) => {
  // already validated and cleaned by createBookingValidator
  const { venueId, date, startTime, fullName, phone, email, notes } = req.body;

  // 1) check the venue and the slot
  const { venue, slot, existing } = await checkSlot(venueId, date, startTime);
  const prices = getPrices(venue);

  // 2) upload the receipt
  const receipt = await uploadToCloudinary(req.file.buffer, "receipts");

  try {
    // a rejected booking still holds this slot in the table, remove it
    if (existing) {
      await Booking.whereUnique({ id: existing.id }).delete();
      deleteFromCloudinary(existing.receiptPublicId).catch(console.error);
    }

    // 3) save the booking
    const booking = await Booking.create({
      playerId: req.user.id,
      venueId: venue.id,
      date: new Date(date),
      startTime: slot.startTime,
      endTime: slot.endTime,
      totalPrice: prices.total,
      depositPaid: prices.deposit,
      remaining: prices.payAtVenue,
      contactName: fullName,
      contactPhone: phone,
      contactEmail: email,
      notes: notes || null,
      receiptUrl: receipt.secure_url,
      receiptPublicId: receipt.public_id,
    });

    return sendSuccess(
      res,
      {
        booking: { ...hideInternalFields(booking), venue: venueSummary(venue) },
      },
      "booking submitted, waiting for the owner to review your payment",
      201,
    );
  } catch (error) {
    // the booking was not saved, so delete the uploaded receipt
    deleteFromCloudinary(receipt.public_id).catch(console.error);

    // two players booked the same slot at the same moment
    if (isUniqueViolation(error)) {
      throw new AppError("This slot was just booked, please pick another", 409);
    }
    throw error;
  }
};

// ---------------------------------------------------------------
// GET /bookings/my?status=upcoming&sort=-date&page=1&limit=7
// "Booking History" page: top cards, tab counts and the table
// status: all | upcoming | pending | completed | cancelled | rejected
// filters: ?date[gte]=2026-12-01&date[lte]=2026-12-31  ?venue.sportCategory=football
//          ?venue.city=cairo  ?totalPrice[lte]=800  ?search=arena (stadium name)
// sort:    date, totalPrice, paid   (default -date = newest first)
// fields:  ?fields=id,date,status
// ---------------------------------------------------------------
exports.getMyBookings = async (req, res) => {
  const bookings = await Booking.where({ playerId: req.user.id })
    .include("venue", (venue) => venue.include("photos"))
    .all();

  // newest first
  const rows = bookings
    .map(historyRow)
    .sort((a, b) =>
      `${b.date} ${b.startTime}`.localeCompare(`${a.date} ${a.startTime}`),
    );

  // numbers in the tabs: All (7) Upcoming (2) ...
  const counts = {
    all: rows.length,
    upcoming: rows.filter((r) => r.status === "upcoming").length,
    pending: rows.filter((r) => r.status === "pending").length,
    completed: rows.filter((r) => r.status === "completed").length,
    cancelled: rows.filter((r) => r.status === "cancelled").length,
    rejected: rows.filter((r) => r.status === "rejected").length,
  };

  // top cards
  const upcoming = rows
    .filter((r) => r.status === "upcoming")
    .sort((a, b) =>
      `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`),
    );
  const thisMonth = new Date().toLocaleDateString("en-CA").slice(0, 7); // "2026-12"

  // "Favorite stadiums" card (same rule as the Favorites page: only bookable venues)
  const favorites = await Favorite.where({ userId: req.user.id })
    .include("venue")
    .all();
  const favoriteStadiums = favorites.filter(
    (f) => f.venue.status === "approved" && f.venue.isActive,
  ).length;

  const stats = {
    favoriteStadiums,
    upcomingGames: upcoming.length,
    nextGame: upcoming[0] ? upcoming[0].date : null,
    gamesPlayed: counts.completed,
    gamesPlayedThisMonth: rows.filter(
      (r) => r.status === "completed" && r.date.startsWith(thisMonth),
    ).length,
  };

  // the table: tab + filters, sort, page and fields from the url
  const { items, meta } = new ApiFeatures(rows, req.query)
    .filter({
      status: "exact",
      date: "date",
      totalPrice: "number",
      "venue.sportCategory": "exact",
      "venue.city": "text",
    })
    .search(["venue.name"])
    .sort(
      {
        date: (r) => `${r.date} ${r.startTime}`,
        totalPrice: (r) => r.totalPrice,
        paid: (r) => r.paid,
      },
      "-date",
    )
    .paginate()
    .selectFields()
    .result();

  return sendSuccess(
    res,
    { stats, counts, bookings: items },
    "bookings fetched",
    200,
    meta,
  );
};

// ---------------------------------------------------------------
// GET /bookings/:id
// "Details" button. The player who booked, the venue owner or an admin.
// ---------------------------------------------------------------
exports.getBookingDetails = async (req, res) => {
  const booking = await Booking.whereUnique({ id: Number(req.params.id) })
    .include("venue", (venue) => venue.include("photos"))
    .first();
  if (!booking) throw new AppError("Booking not found", 404);

  const isPlayer = booking.playerId === req.user.id;
  const isOwner = booking.venue.ownerId === req.user.id;
  if (!isPlayer && !isOwner && req.user.role !== "ADMIN") {
    throw new AppError("Booking not found", 404);
  }

  return sendSuccess(
    res,
    {
      booking: {
        ...hideInternalFields(booking),
        ...historyRow(booking),
        venue: {
          ...venueSummary(booking.venue),
          streetAddress: booking.venue.streetAddress,
          contactPhone: booking.venue.contactPhone,
        },
      },
    },
    "booking fetched",
  );
};

// ---------------------------------------------------------------
// GET /bookings/venue/:venueId?status=pending&date[gte]=2026-12-01&sort=-date&page=1
// Owner (or admin) sees the bookings of one venue
// filters: status, date, totalPrice, ?search= (name, phone or email on the booking)
// sort:    date, createdAt, totalPrice   (default -date)
// ---------------------------------------------------------------
exports.getVenueBookings = async (req, res) => {
  const venue = await Venue.whereUnique({
    id: Number(req.params.venueId),
  }).first();
  if (!venue) throw new AppError("Venue not found", 404);
  if (req.user.role !== "ADMIN" && venue.ownerId !== req.user.id) {
    throw new AppError("You are not the owner of this venue", 403);
  }

  const bookings = await Booking.where({ venueId: venue.id }).all();
  const rows = bookings.map((booking) => ({
    ...hideInternalFields(booking),
    date: new Date(booking.date).toISOString().slice(0, 10),
  }));

  const { items, meta } = new ApiFeatures(rows, req.query)
    .filter({ status: "exact", date: "date", totalPrice: "number" })
    .search(["contactName", "contactPhone", "contactEmail"])
    .sort(
      {
        date: (b) => `${b.date} ${b.startTime}`,
        createdAt: (b) => b.createdAt,
        totalPrice: (b) => b.totalPrice,
      },
      "-date",
    )
    .paginate()
    .selectFields()
    .result();

  return sendSuccess(res, { bookings: items }, "bookings fetched", 200, meta);
};

// ---------------------------------------------------------------
// PATCH /bookings/:id/status
// body: { "status": "confirmed" }
//   or  { "status": "rejected", "rejectionReason": "..." }
// ---------------------------------------------------------------
exports.updateBookingStatus = async (req, res) => {
  // already validated by updateStatusValidator
  const { status, rejectionReason } = req.body;

  const booking = await Booking.whereUnique({
    id: Number(req.params.id),
  }).first();
  if (!booking) throw new AppError("Booking not found", 404);

  const venue = await Venue.whereUnique({ id: booking.venueId }).first();
  if (req.user.role !== "ADMIN" && venue.ownerId !== req.user.id) {
    throw new AppError("You are not the owner of this venue", 403);
  }

  if (booking.status !== "pending") {
    throw new AppError(`Booking is already ${booking.status}`, 409);
  }

  const updated = await Booking.whereUnique({ id: booking.id }).update({
    status,
    rejectionReason: status === "rejected" ? rejectionReason : null,
  });

  return sendSuccess(
    res,
    { booking: hideInternalFields(updated) },
    `booking ${status}`,
  );
};
