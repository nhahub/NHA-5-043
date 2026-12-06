const AppError = require("../utils/appError");
const { sendSuccess } = require("../utils/apiResponse");
const { getRating } = require("../utils/rating");
const {
  uploadToCloudinary,
  deleteFromCloudinary,
  getOptimizedImageUrl,
} = require("../utils/cloudinary");
const {
  getSlots,
  getBookingTimes,
  getPageStatus,
  venueMinutes,
  isSlotBlocked,
} = require("../utils/bookingTime");
const {
  toDay,
  today,
  monthOf,
  previousMonth,
  lastDayOf,
  addDays,
  percentChange,
} = require("../utils/dashboard");
const ApiFeatures = require("../utils/ApiFeatures");
const db = require("../prismaClient");

const Venue = db.orm.public.Venue;
const VenuePhoto = db.orm.public.VenuePhoto;
const Booking = db.orm.public.Booking;
const BlockedSlot = db.orm.public.BlockedSlot;

const ACTIVE_STATUSES = ["pending", "confirmed"]; // these bookings hold a slot
const MAX_PHOTOS = 10;

// =================================================================
// Small helpers
// =================================================================

// All stadiums of the logged in owner
async function getMyVenues(ownerId) {
  return Venue.where({ ownerId })
    .include("photos", (photo) => photo.select("id", "imageUrl"))
    .include("reviews", (review) => review.select("rating"))
    .orderBy((v) => v.createdAt.desc())
    .all();
}

// One stadium of the logged in owner (404 if it belongs to someone else)
async function getMyVenue(req, id) {
  const venue = await Venue.whereUnique({ id: Number(id) })
    .include("photos", (photo) => photo.select("id", "imageUrl", "publicId"))
    .first();
  if (!venue || venue.ownerId !== req.user.id) {
    throw new AppError("Venue not found", 404);
  }
  return venue;
}

// The bookings of these stadiums between two days ("2026-12-01" -> "2026-12-31")
async function loadBookings(venueIds, from, to) {
  if (venueIds.length === 0) return []; // owner has no stadiums yet

  return Booking.where((b) => b.venueId.in(venueIds))
    .where((b) => b.date.gte(from))
    .where((b) => b.date.lte(to))
    .include("venue", (venue) => venue.select("id", "name", "openingTime"))
    .include("player", (player) => player.select("id", "name", "email"))
    .all();
}

// Adds up one field: sum(bookings, "totalPrice")
function sum(bookings, field) {
  return bookings.reduce((total, booking) => total + booking[field], 0);
}

// One row of the bookings table
function bookingRow(booking) {
  return {
    id: booking.id,
    date: toDay(booking.date),
    startTime: booking.startTime,
    endTime: booking.endTime,
    status: getPageStatus(booking), // pending / upcoming / completed / cancelled / rejected
    venue: { id: booking.venue.id, name: booking.venue.name },
    player: {
      id: booking.player.id,
      name: booking.contactName, // the name written on the checkout form
      phone: booking.contactPhone,
      email: booking.contactEmail,
    },
    totalPrice: booking.totalPrice,
    depositPaid: booking.depositPaid,
    remaining: booking.remaining,
    receiptUrl: booking.receiptUrl,
    notes: booking.notes,
    reason: booking.rejectionReason, // why it was rejected / cancelled
    createdAt: booking.createdAt,
  };
}

// "Active" / "Pending" / "Paused" / "Rejected" in the listings page
function listingStatus(venue) {
  if (venue.status === "rejected") return "rejected";
  if (venue.status === "pending") return "pending";
  return venue.isActive ? "active" : "paused";
}

// soonest game first
function soonestFirst(a, b) {
  return `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`);
}

// ?sort= for the bookings table
const BOOKING_SORTS = {
  date: (row) => `${row.date} ${row.startTime}`,
  totalPrice: (row) => row.totalPrice,
  createdAt: (row) => row.createdAt,
};

// =================================================================
// 1) OVERVIEW PAGE
// GET /owners/overview
// =================================================================
exports.getOverview = async (req, res) => {
  const day = today();
  const thisMonth = monthOf(day);
  const lastMonth = previousMonth(thisMonth);
  const now = new Date();

  // 1) load my stadiums and their bookings
  //    (from the start of last month until 30 days after this month, for "upcoming")
  const venues = await getMyVenues(req.user.id);
  const venueIds = venues.map((v) => v.id);
  const all = await loadBookings(
    venueIds,
    `${lastMonth}-01`,
    addDays(lastDayOf(thisMonth), 30),
  );

  // cancelled and rejected bookings don't count anywhere here
  const bookings = all.filter((b) => ACTIVE_STATUSES.includes(b.status));
  const confirmed = bookings.filter((b) => b.status === "confirmed");

  // ---- card 1: earnings this month vs last month ----
  const earnedThisMonth = sum(confirmed.filter((b) => monthOf(toDay(b.date)) === thisMonth), "totalPrice");
  const earnedLastMonth = sum(confirmed.filter((b) => monthOf(toDay(b.date)) === lastMonth), "totalPrice");

  // ---- card 2: bookings this month + new ones in the last 7 days ----
  const thisMonthBookings = bookings.filter((b) => monthOf(toDay(b.date)) === thisMonth);
  const weekAgo = addDays(day, -7);
  const newThisWeek = bookings.filter((b) => toDay(b.createdAt) > weekAgo).length;

  // ---- card 3: active stadiums ----
  const activeVenues = venues.filter((v) => listingStatus(v) === "active");

  // ---- card 4: occupancy = booked slots / all slots this month ----
  const daysInMonth = Number(lastDayOf(thisMonth).slice(8, 10));
  let allSlots = 0;
  for (const venue of activeVenues) {
    allSlots += getSlots(venue).length * daysInMonth;
  }
  const bookedSlots = thisMonthBookings.filter((b) =>
    activeVenues.some((v) => v.id === b.venueId),
  ).length;
  const occupancyRate = allSlots === 0 ? 0 : Math.round((bookedSlots / allSlots) * 100);

  // ---- earnings of the last 7 days, per day ----
  const weekly = {}; // { "2026-11-27": 0, ..., "2026-12-03": 1200 }
  for (let i = 6; i >= 0; i--) {
    weekly[addDays(day, -i)] = 0;
  }
  for (const booking of confirmed) {
    const bookingDay = toDay(booking.date);
    if (weekly[bookingDay] !== undefined) weekly[bookingDay] += booking.totalPrice;
  }
  const weekTotal = Object.values(weekly).reduce((a, b) => a + b, 0);

  // ---- today at a glance ----
  const todayGames = confirmed.filter((b) => toDay(b.date) === day);
  const checkInsLeft = todayGames.filter((b) => getBookingTimes(b).start > now);
  const toReview = bookings.filter((b) => b.status === "pending");

  // ---- latest booking + the next 3 games ----
  const latest = [...bookings].sort((a, b) =>
    String(b.createdAt).localeCompare(String(a.createdAt)),
  )[0];
  const nextGames = confirmed
    .filter((b) => getBookingTimes(b).start > now)
    .map(bookingRow)
    .sort(soonestFirst)
    .slice(0, 3);

  return sendSuccess(
    res,
    {
      cards: {
        earningsThisMonth: {
          month: thisMonth,
          currency: "EGP",
          total: earnedThisMonth,
          changePercent: percentChange(earnedThisMonth, earnedLastMonth),
        },
        bookingsThisMonth: {
          total: thisMonthBookings.length,
          newLast7Days: newThisWeek,
        },
        stadiums: {
          active: activeVenues.length,
          total: venues.length,
        },
        occupancyRate, // percent
      },
      earningsThisWeek: { currency: "EGP", total: weekTotal, daily: weekly },
      todayAtAGlance: {
        gamesToday: todayGames.length,
        checkInsRemaining: checkInsLeft.length,
        bookingsToReview: toReview.length,
      },
      latestBooking: latest ? bookingRow(latest) : null,
      nextGames,
    },
    "overview fetched",
  );
};

// =================================================================
// 2) BOOKINGS PAGE
// GET /owners/bookings?status=all&search=omar&from=2026-12-01&to=2026-12-31&venueId=3&page=1&limit=10
//   status:    all | pending | upcoming | completed | cancelled | rejected
//   search:    booking id (#12), player name, phone or stadium name
//   from / to: the game date (default: this month)
//   filters:   ?totalPrice[gte]=500  ?date=2026-12-10
//   sort:      date, totalPrice, createdAt   (default -date = newest game first)
//   fields:    ?fields=date,startTime,status,player
// ("Details" uses getBookingDetails, "Accept / Reject" uses updateBookingStatus
//  from booking.controller)
// =================================================================
exports.listBookings = async (req, res) => {
  const search = String(req.query.search || "").trim().toLowerCase();
  const thisMonth = monthOf(today());
  const from = req.query.from || `${thisMonth}-01`;
  const to = req.query.to || lastDayOf(thisMonth);

  // 1) load the bookings of my stadiums (or only one stadium)
  const venues = await Venue.where({ ownerId: req.user.id }).select("id", "name").all();
  let venueIds = venues.map((v) => v.id);
  if (req.query.venueId) {
    venueIds = venueIds.filter((id) => id === Number(req.query.venueId));
  }
  const bookings = await loadBookings(venueIds, from, to);
  let rows = bookings.map(bookingRow);

  // 2) filter by search
  if (search) {
    rows = rows.filter(
      (row) =>
        String(row.id) === search.replace("#", "") ||
        row.player.name.toLowerCase().includes(search) ||
        row.player.phone.includes(search) ||
        row.venue.name.toLowerCase().includes(search),
    );
  }

  // 3) the numbers in the tabs
  const counts = { all: rows.length, pending: 0, upcoming: 0, completed: 0, cancelled: 0, rejected: 0 };
  for (const row of rows) {
    counts[row.status] += 1;
  }

  // 4) keep only the chosen tab, sort, then take one page
  const { items, meta } = new ApiFeatures(rows, req.query)
    .filter({ status: "exact", date: "date", totalPrice: "number" })
    .sort(BOOKING_SORTS, "-date")
    .paginate()
    .selectFields()
    .result();

  return sendSuccess(
    res,
    { from, to, venues, counts, bookings: items },
    "bookings fetched",
    200,
    meta,
  );
};

// =================================================================
// 3) AVAILABILITY PAGE
// GET /owners/availability?venueId=3&from=2026-12-07
// A week (7 days) of slots for one stadium. Each slot is:
//   available | pending | booked | blocked | past
// (Opening hours are changed with PATCH /owners/venues/:id)
// =================================================================
exports.getAvailability = async (req, res) => {
  const venue = await getMyVenue(req, req.query.venueId);
  const from = req.query.from || today();
  const to = addDays(from, 6);
  const now = new Date();

  // 1) load the bookings and the blocks of this week
  const bookings = await Booking.where({ venueId: venue.id })
    .where((b) => b.status.in(ACTIVE_STATUSES))
    .where((b) => b.date.gte(from))
    .where((b) => b.date.lte(to))
    .include("player", (player) => player.select("id", "name"))
    .all();
  const blocks = await BlockedSlot.where({ venueId: venue.id })
    .where((b) => b.date.gte(from))
    .where((b) => b.date.lte(to))
    .all();

  // 2) build the grid: 7 days x all slots
  const price = Math.round((venue.hourlyPrice * venue.bookingDuration) / 60);
  const counts = { available: 0, pending: 0, booked: 0, blocked: 0, past: 0 };
  const days = [];

  for (let i = 0; i < 7; i++) {
    const date = addDays(from, i);
    const dayBookings = bookings.filter((b) => toDay(b.date) === date);
    const dayBlocks = blocks.filter((b) => toDay(b.date) === date);

    const slots = getSlots(venue).map((slot) => {
      const booking = dayBookings.find((b) => b.startTime === slot.startTime);
      const block = dayBlocks.find((b) => isSlotBlocked(slot, [b], venue));
      const start = new Date(`${date}T00:00:00`);
      start.setMinutes(slot.start);

      let status = "available";
      if (booking) status = booking.status === "pending" ? "pending" : "booked";
      else if (block) status = "blocked";
      else if (start < now) status = "past";
      counts[status] += 1;

      return {
        startTime: slot.startTime,
        endTime: slot.endTime,
        price,
        status,
        booking: booking ? { id: booking.id, playerName: booking.contactName } : null,
        block: block ? { id: block.id, reason: block.reason } : null,
      };
    });

    const dayName = new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
      weekday: "short",
      timeZone: "UTC",
    });
    days.push({ date, dayName, slots });
  }

  return sendSuccess(
    res,
    {
      venue: {
        id: venue.id,
        name: venue.name,
        openingTime: venue.openingTime,
        closingTime: venue.closingTime,
        bookingDuration: venue.bookingDuration,
        hourlyPrice: venue.hourlyPrice,
      },
      from,
      to,
      counts,
      days,
    },
    "availability fetched",
  );
};

// POST /owners/venues/:id/blocks
// body: { "date": "2026-12-10", "startTime": "18:00", "endTime": "20:00", "reason": "Maintenance" }
exports.createBlock = async (req, res) => {
  const venue = await getMyVenue(req, req.params.id);
  const { date, startTime, endTime, reason } = req.body;

  // a block can't cover a booking that already exists
  const bookings = await Booking.where({ venueId: venue.id })
    .where((b) => b.status.in(ACTIVE_STATUSES))
    .where((b) => b.date.eq(date))
    .all();
  const newBlock = { startTime, endTime };
  const clash = bookings.find((booking) =>
    isSlotBlocked({ start: venueMinutes(booking.startTime, venue) }, [newBlock], venue),
  );
  if (clash) {
    throw new AppError(
      `Booking #${clash.id} (${clash.startTime}) is inside this time. Pick another time to block.`,
      409,
    );
  }

  const block = await BlockedSlot.create({
    venueId: venue.id,
    date: new Date(date),
    startTime,
    endTime,
    reason,
  });

  return sendSuccess(res, { block }, "time blocked", 201);
};

// DELETE /owners/blocks/:id
exports.deleteBlock = async (req, res) => {
  const block = await BlockedSlot.whereUnique({ id: Number(req.params.id) })
    .include("venue", (venue) => venue.select("id", "ownerId"))
    .first();
  if (!block || block.venue.ownerId !== req.user.id) {
    throw new AppError("Block not found", 404);
  }

  await BlockedSlot.whereUnique({ id: block.id }).delete();

  return sendSuccess(res, null, "block removed");
};

// =================================================================
// 4) EARNINGS PAGE
// GET /owners/earnings?month=2026-12&page=1&limit=10
//   transactions table: ?status=pending  ?stadium=arena  ?amount[gte]=100
//                       ?search=omar (name, email or phone)
//                       ?sort=-paidAt | amount | gameDate   ?fields=fullName,amount,receiptUrl
// Players pay a 20% deposit with InstaPay and upload the receipt,
// the rest is paid at the stadium. So there is no bank card here:
// every transaction is an InstaPay receipt (amount, full name, email).
// =================================================================
exports.getEarnings = async (req, res) => {
  const month = req.query.month || monthOf(today());
  const lastMonth = previousMonth(month);

  // 1) load my stadiums and the bookings of this month and last month
  const venues = await Venue.where({ ownerId: req.user.id })
    .select("id", "name", "instapayAddress")
    .all();
  const all = await loadBookings(
    venues.map((v) => v.id),
    `${lastMonth}-01`,
    lastDayOf(month),
  );
  const bookings = all.filter((b) => monthOf(toDay(b.date)) === month);
  const confirmed = bookings.filter((b) => b.status === "confirmed");
  const pending = bookings.filter((b) => b.status === "pending");
  const lastMonthConfirmed = all.filter(
    (b) => b.status === "confirmed" && monthOf(toDay(b.date)) === lastMonth,
  );

  // 2) the cards
  const gross = sum(confirmed, "totalPrice");
  const summary = {
    currency: "EGP",
    grossEarnings: gross, // full price of the confirmed bookings
    receivedViaInstapay: sum(confirmed, "depositPaid"), // deposits already sent to you
    toCollectAtVenue: sum(confirmed, "remaining"), // cash the players pay at the stadium
    pendingReceipts: {
      count: pending.length,
      amount: sum(pending, "depositPaid"), // receipts you still have to check
    },
    changePercent: percentChange(gross, sum(lastMonthConfirmed, "totalPrice")),
  };

  // 3) earnings per day (for the chart)
  const daily = {};
  for (let day = `${month}-01`; day <= lastDayOf(month); day = addDays(day, 1)) {
    daily[day] = 0;
  }
  for (const booking of confirmed) {
    daily[toDay(booking.date)] += booking.totalPrice;
  }

  // 4) the transactions table = the InstaPay receipts
  const transactions = bookings.map((booking) => ({
      bookingId: booking.id,
      paidAt: booking.createdAt,
      gameDate: toDay(booking.date),
      stadium: booking.venue.name,
      amount: booking.depositPaid,
      fullName: booking.contactName,
      email: booking.contactEmail,
      phone: booking.contactPhone,
      receiptUrl: booking.receiptUrl,
      status: getPageStatus(booking),
    }));
  const { items, meta } = new ApiFeatures(transactions, req.query)
    .filter({ status: "exact", stadium: "text", amount: "number" })
    .search(["fullName", "email", "phone"])
    .sort(["paidAt", "amount", "gameDate"], "-paidAt")
    .paginate()
    .selectFields()
    .result();

  return sendSuccess(
    res,
    {
      month,
      summary,
      daily,
      // where the players send the money (one InstaPay address per stadium)
      instapayAccounts: venues.map((v) => ({
        venueId: v.id,
        venueName: v.name,
        instapayAddress: v.instapayAddress,
      })),
      transactions: items,
    },
    "earnings fetched",
    200,
    meta,
  );
};

// =================================================================
// 5) STADIUM LISTINGS PAGE
// GET /owners/venues?status=all&search=arena&page=1&limit=10
//   status:  all | active | pending | paused | rejected
//   filters: ?sportCategory=football  ?city=cairo  ?hourlyPrice[lte]=800
//   sort:    name, hourlyPrice, rating, bookingsThisMonth, createdAt   (default -createdAt)
// =================================================================
exports.listVenues = async (req, res) => {
  const search = String(req.query.search || "").trim().toLowerCase();
  const thisMonth = monthOf(today());

  // 1) load my stadiums and this month's bookings
  const venues = await getMyVenues(req.user.id);
  const bookings = await loadBookings(
    venues.map((v) => v.id),
    `${thisMonth}-01`,
    lastDayOf(thisMonth),
  );

  // make each stadium a simple card
  let rows = venues.map((venue) => ({
    id: venue.id,
    name: venue.name,
    sportCategory: venue.sportCategory,
    pitchSize: venue.pitchSize,
    city: venue.city,
    neighborhood: venue.neighborhood,
    coverImage: venue.photos[0] ? venue.photos[0].imageUrl : null,
    ...getRating(venue), // rating + reviewsCount
    bookingsThisMonth: bookings.filter(
      (b) => b.venueId === venue.id && ACTIVE_STATUSES.includes(b.status),
    ).length,
    hourlyPrice: venue.hourlyPrice,
    status: listingStatus(venue),
    rejectionReason: venue.rejectionReason,
    createdAt: venue.createdAt,
  }));

  // 2) filter by search
  if (search) {
    rows = rows.filter(
      (row) =>
        row.name.toLowerCase().includes(search) ||
        row.city.toLowerCase().includes(search) ||
        row.neighborhood.toLowerCase().includes(search),
    );
  }

  // 3) the numbers in the tabs
  const counts = { all: rows.length, active: 0, pending: 0, paused: 0, rejected: 0 };
  for (const row of rows) {
    counts[row.status] += 1;
  }

  // 4) keep only the chosen tab, sort, then take one page
  const { items, meta } = new ApiFeatures(rows, req.query)
    .filter({ status: "exact", sportCategory: "exact", city: "text", hourlyPrice: "number" })
    .sort(["name", "hourlyPrice", "rating", "bookingsThisMonth", "createdAt"], "-createdAt")
    .paginate()
    .selectFields()
    .result();

  return sendSuccess(res, { counts, venues: items }, "venues fetched", 200, meta);
};

// =================================================================
// 6) ADD / EDIT STADIUM PAGE
// (Add uses createVenue, Pause / Resume / Delete use venue.controller)
// =================================================================

// GET /owners/venues/:id   -> fills the edit form
exports.getVenue = async (req, res) => {
  const venue = await getMyVenue(req, req.params.id);
  const photos = venue.photos.map((p) => ({ id: p.id, imageUrl: p.imageUrl }));

  return sendSuccess(
    res,
    { venue: { ...venue, photos, status: listingStatus(venue) } },
    "venue fetched",
  );
};

// The fields an owner may change
const EDITABLE_FIELDS = [
  "name", "description", "sportCategory", "pitchSize", "surface",
  "hourlyPrice", "bookingDuration", "openingTime", "closingTime",
  "city", "neighborhood", "streetAddress", "latitude", "longitude",
  "contactPhone", "facilities", "instapayAddress",
];
// Changing these sends the stadium back to the admin for review
const LOCATION_FIELDS = ["city", "neighborhood", "streetAddress", "latitude", "longitude"];

// PATCH /owners/venues/:id
// body: any of the EDITABLE_FIELDS, e.g. { "hourlyPrice": 650, "closingTime": "01:00" }
exports.updateVenue = async (req, res) => {
  const venue = await getMyVenue(req, req.params.id);

  // 1) keep only the fields that were sent
  const changes = {};
  for (const field of EDITABLE_FIELDS) {
    if (req.body[field] !== undefined) changes[field] = req.body[field];
  }
  if (Object.keys(changes).length === 0) {
    throw new AppError("Send at least one field to update", 400);
  }

  // 2) new opening hours: the upcoming bookings must still fit in them
  const newVenue = { ...venue, ...changes };
  if (newVenue.openingTime === newVenue.closingTime) {
    throw new AppError("Closing time must differ from opening time", 400);
  }
  if (changes.openingTime || changes.closingTime || changes.bookingDuration) {
    const upcoming = await Booking.where({ venueId: venue.id })
      .where((b) => b.status.in(ACTIVE_STATUSES))
      .where((b) => b.date.gte(today()))
      .all();
    const newSlots = getSlots(newVenue);
    const broken = upcoming.filter(
      (b) => !newSlots.some((s) => s.startTime === b.startTime && s.endTime === b.endTime),
    );
    if (broken.length > 0) {
      throw new AppError(
        `${broken.length} upcoming booking(s) don't fit the new hours. Keep the old hours until those games are played.`,
        409,
      );
    }
  }

  // 3) a new address must be checked by the admin again,
  //    and a rejected stadium is sent for review again after the edit
  const locationChanged = LOCATION_FIELDS.some(
    (field) => changes[field] !== undefined && changes[field] !== venue[field],
  );
  if ((venue.status === "approved" && locationChanged) || venue.status === "rejected") {
    changes.status = "pending";
    changes.rejectionReason = null;
  }

  const updated = await Venue.whereUnique({ id: venue.id })
    .include("photos", (photo) => photo.select("id", "imageUrl"))
    .update(changes);

  const message =
    changes.status === "pending" ? "venue updated and sent for review" : "venue updated";
  return sendSuccess(res, { venue: { ...updated, status: listingStatus(updated) } }, message);
};

// POST /owners/venues/:id/photos   (form-data, field "images", up to 10 files)
exports.addPhotos = async (req, res) => {
  const venue = await getMyVenue(req, req.params.id);
  if (venue.photos.length + req.files.length > MAX_PHOTOS) {
    throw new AppError(
      `A stadium can have ${MAX_PHOTOS} photos. You can add ${MAX_PHOTOS - venue.photos.length} more.`,
      400,
    );
  }

  const photos = [];
  for (const file of req.files) {
    const result = await uploadToCloudinary(file.buffer, "venues");
    const photo = await VenuePhoto.create({
      venueId: venue.id,
      imageUrl: getOptimizedImageUrl(result.public_id),
      publicId: result.public_id,
    });
    photos.push({ id: photo.id, imageUrl: photo.imageUrl });
  }

  return sendSuccess(res, { photos }, "photos added", 201);
};

// DELETE /owners/venues/:id/photos/:photoId
exports.deletePhoto = async (req, res) => {
  const venue = await getMyVenue(req, req.params.id);
  const photo = venue.photos.find((p) => p.id === Number(req.params.photoId));
  if (!photo) throw new AppError("Photo not found", 404);
  if (venue.photos.length === 1) {
    throw new AppError("A stadium needs at least one photo", 400);
  }

  await VenuePhoto.whereUnique({ id: photo.id }).delete();
  deleteFromCloudinary(photo.publicId).catch(console.error);

  return sendSuccess(res, null, "photo deleted");
};
