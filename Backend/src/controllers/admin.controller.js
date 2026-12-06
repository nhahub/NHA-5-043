const AppError = require("../utils/appError");
const { sendSuccess } = require("../utils/apiResponse");
const { getRating } = require("../utils/rating");
const { getPageStatus } = require("../utils/bookingTime");
const {
  toDay,
  today,
  monthOf,
  previousMonth,
  lastDayOf,
  percentChange,
} = require("../utils/dashboard");
const ApiFeatures = require("../utils/ApiFeatures");
const db = require("../prismaClient");

const User = db.orm.public.User;
const Venue = db.orm.public.Venue;
const Booking = db.orm.public.Booking;

// The user fields we send to the dashboard (never the password!)
const USER_FIELDS = ["id", "name", "email", "phone", "role", "isActive", "createdAt"];

// =================================================================
// Small helpers
// =================================================================

// User 86 with role OWNER -> "O-0086",  player 12 -> "U-0012"
function accountCode(user) {
  const letter = user.role === "OWNER" ? "O" : "U";
  return `${letter}-${String(user.id).padStart(4, "0")}`;
}

// One row in the "Account directory"
function userRow(user) {
  return {
    id: user.id,
    accountCode: accountCode(user),
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    status: user.isActive ? "active" : "suspended",
    joinedAt: user.createdAt,
  };
}

// =================================================================
// 1) OVERVIEW PAGE
// GET /admins/overview
// =================================================================
exports.getOverview = async (req, res) => {
  const thisMonth = monthOf(today());
  const lastMonth = previousMonth(thisMonth);

  // load what we need (only the fields we use)
  const users = await User.select("id", "name", "role", "isActive", "createdAt").all();
  const venues = await Venue.select("id", "name", "status", "createdAt")
    .include("owner", (owner) => owner.select("id", "name"))
    .all();
  const bookings = await Booking.select("id", "date", "startTime", "endTime", "status", "totalPrice", "createdAt")
    .where((b) => b.date.gte(`${lastMonth}-01`))
    .where((b) => b.date.lte(lastDayOf(thisMonth)))
    .include("venue", (venue) => venue.select("id", "name", "openingTime"))
    .include("player", (player) => player.select("id", "name"))
    .all();

  // ---- card 1: active players ----
  const players = users.filter((u) => u.role === "PLAYER" && u.isActive);
  const newPlayers = players.filter((u) => monthOf(toDay(u.createdAt)) === thisMonth);

  // ---- card 2: owners ----
  const owners = users.filter((u) => u.role === "OWNER" && u.isActive);
  const newOwners = owners.filter((u) => monthOf(toDay(u.createdAt)) === thisMonth);

  // ---- card 3: stadiums ----
  const approvedVenues = venues.filter((v) => v.status === "approved");
  const pendingVenues = venues.filter((v) => v.status === "pending");

  // ---- card 4: bookings this month vs last month ----
  const thisMonthBookings = bookings.filter((b) => monthOf(toDay(b.date)) === thisMonth);
  const lastMonthBookings = bookings.filter((b) => monthOf(toDay(b.date)) === lastMonth);

  // ---- booking activity: money of confirmed bookings this month, per day ----
  let grossValue = 0;
  const daily = {}; // { "2026-12-01": 1200, "2026-12-05": 600 }
  for (const booking of thisMonthBookings) {
    if (booking.status === "confirmed") {
      const day = toDay(booking.date);
      grossValue += booking.totalPrice;
      daily[day] = (daily[day] || 0) + booking.totalPrice;
    }
  }

  // ---- recent activity: newest stadiums, bookings and owners, mixed ----
  const activity = [];
  for (const venue of venues) {
    activity.push({
      type: "stadium_submitted",
      id: venue.id,
      title: "Stadium submitted",
      name: venue.owner.name,
      detail: venue.name,
      status: venue.status,
      createdAt: venue.createdAt,
    });
  }
  for (const booking of thisMonthBookings) {
    activity.push({
      type: "booking",
      id: booking.id,
      title: `Booking #${booking.id}`,
      name: booking.player.name,
      detail: booking.venue.name,
      status: getPageStatus(booking),
      createdAt: booking.createdAt,
    });
  }
  for (const owner of owners) {
    activity.push({
      type: "owner_joined",
      id: owner.id,
      title: "Owner joined",
      name: owner.name,
      detail: accountCode(owner),
      status: "active",
      createdAt: owner.createdAt,
    });
  }
  // newest first ("2026-12-03 13:42" > "2026-12-01 09:00"), keep 8
  activity.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const recentActivity = activity.slice(0, 8);

  return sendSuccess(
    res,
    {
      cards: {
        activePlayers: {
          total: players.length,
          joinedThisMonth: newPlayers.length,
          growthPercent: percentChange(players.length, players.length - newPlayers.length),
        },
        owners: {
          total: owners.length,
          joinedThisMonth: newOwners.length,
        },
        stadiums: {
          approved: approvedVenues.length,
          awaitingReview: pendingVenues.length,
        },
        bookingsThisMonth: {
          month: thisMonth,
          total: thisMonthBookings.length,
          changePercent: percentChange(thisMonthBookings.length, lastMonthBookings.length),
        },
      },
      bookingActivity: {
        month: thisMonth,
        currency: "EGP",
        grossBookingValue: grossValue,
        daily,
      },
      actionRequired: {
        stadiumApprovals: pendingVenues.length,
      },
      recentActivity,
    },
    "overview fetched",
  );
};

// =================================================================
// 2) USERS & OWNERS PAGE
// GET /admins/users?tab=all&search=omar&from=2026-10-01&to=2026-10-31&page=1&limit=10
//   tab:       all | players | owners | suspended
//   search:    name, email, id or account code (O-0086)
//   from / to: the day the account was created
//   sort:      name, email, joinedAt   (default -joinedAt = newest first)
//   fields:    ?fields=name,email,status
// =================================================================
exports.listUsers = async (req, res) => {
  const tab = req.query.tab || "all";
  const search = String(req.query.search || "").trim().toLowerCase();
  const { from, to } = req.query;

  // 1) load players and owners (admins are not shown here)
  let users = await User.where((u) => u.role.in(["PLAYER", "OWNER"]))
    .select(...USER_FIELDS)
    .orderBy((u) => u.createdAt.desc())
    .all();

  // 2) filter by search and dates
  if (search) {
    users = users.filter(
      (user) =>
        user.name.toLowerCase().includes(search) ||
        user.email.toLowerCase().includes(search) ||
        String(user.id) === search ||
        accountCode(user).toLowerCase() === search,
    );
  }
  if (from) users = users.filter((user) => toDay(user.createdAt) >= from);
  if (to) users = users.filter((user) => toDay(user.createdAt) <= to);

  // 3) the numbers in the tabs
  const counts = {
    all: users.length,
    players: users.filter((user) => user.role === "PLAYER").length,
    owners: users.filter((user) => user.role === "OWNER").length,
    suspended: users.filter((user) => !user.isActive).length,
  };

  // 4) keep only the chosen tab, then take one page
  if (tab === "players") users = users.filter((user) => user.role === "PLAYER");
  if (tab === "owners") users = users.filter((user) => user.role === "OWNER");
  if (tab === "suspended") users = users.filter((user) => !user.isActive);

  const { items, meta } = new ApiFeatures(users.map(userRow), req.query)
    .sort(["name", "email", "joinedAt"], "-joinedAt")
    .paginate()
    .selectFields()
    .result();

  return sendSuccess(
    res,
    { counts, users: items },
    "accounts fetched",
    200,
    meta,
  );
};

// PATCH /admins/users/:id/suspend
exports.suspendUser = async (req, res) => {
  const id = Number(req.params.id);

  const user = await User.whereUnique({ id }).first();
  if (!user) throw new AppError("Account not found", 404);
  if (user.role === "ADMIN") throw new AppError("Admin accounts can't be suspended", 403);
  if (!user.isActive) throw new AppError("Account is already suspended", 409);

  const updated = await User.whereUnique({ id })
    .select(...USER_FIELDS)
    .update({ isActive: false });

  // an owner's stadiums must stop taking bookings while the owner is suspended
  // (after the restore, the owner turns them on again with PATCH /venues/:id/resume)
  if (user.role === "OWNER") {
    await Venue.where({ ownerId: id }).select("id").updateAll({ isActive: false });
  }

  return sendSuccess(res, { user: userRow(updated) }, "account suspended");
};

// PATCH /admins/users/:id/restore
exports.restoreUser = async (req, res) => {
  const id = Number(req.params.id);

  const user = await User.whereUnique({ id }).first();
  if (!user) throw new AppError("Account not found", 404);
  if (user.isActive) throw new AppError("Account is not suspended", 409);

  const updated = await User.whereUnique({ id })
    .select(...USER_FIELDS)
    .update({ isActive: true });

  return sendSuccess(res, { user: userRow(updated) }, "account restored");
};

// =================================================================
// 3) STADIUM APPROVALS PAGE
// GET /admins/venues?status=pending&search=greenfield&page=1&limit=10
//   status: pending | approved | rejected
//   search: stadium name or owner name
//   filters: ?sportCategory=football  ?city=cairo  ?hourlyPrice[gte]=300
//   sort:    name, hourlyPrice, createdAt   (default -createdAt)
// (Approve / Reject use approveVenue and rejectVenue from venue.controller)
// =================================================================
exports.listVenues = async (req, res) => {
  const search = String(req.query.search || "").trim().toLowerCase();

  // 1) load all stadiums with their owner, newest first
  let venues = await Venue.select(
    "id", "name", "sportCategory", "hourlyPrice", "city", "neighborhood",
    "status", "isActive", "rejectionReason", "createdAt",
  )
    .include("owner", (owner) => owner.select("id", "name"))
    .orderBy((v) => v.createdAt.desc())
    .all();

  // 2) filter by search (stadium name or owner name)
  if (search) {
    venues = venues.filter(
      (venue) =>
        venue.name.toLowerCase().includes(search) ||
        venue.owner.name.toLowerCase().includes(search),
    );
  }

  // 3) the numbers in the tabs: Pending (8) Approved (48) Rejected (4)
  const counts = {
    pending: venues.filter((venue) => venue.status === "pending").length,
    approved: venues.filter((venue) => venue.status === "approved").length,
    rejected: venues.filter((venue) => venue.status === "rejected").length,
  };

  // 4) keep only the chosen tab (pending by default), sort, then take one page
  const { items, meta } = new ApiFeatures(venues, { status: "pending", ...req.query })
    .filter({ status: "exact", sportCategory: "exact", city: "text", hourlyPrice: "number" })
    .sort(["name", "hourlyPrice", "createdAt"], "-createdAt")
    .paginate()
    .selectFields()
    .result();

  return sendSuccess(res, { counts, venues: items }, "venues fetched", 200, meta);
};

// GET /admins/venues/:id
// The "Review" card: all details, photos, owner and rating
exports.getVenueForReview = async (req, res) => {
  const venue = await Venue.whereUnique({ id: Number(req.params.id) })
    .include("photos", (photo) => photo.select("id", "imageUrl"))
    .include("owner", (owner) => owner.select(...USER_FIELDS))
    .include("reviews", (review) => review.select("rating"))
    .first();
  if (!venue) throw new AppError("Venue not found", 404);

  const { reviews, owner, ...details } = venue;

  return sendSuccess(
    res,
    {
      venue: {
        ...details,
        ...getRating(venue), // rating + reviewsCount
        owner: userRow(owner),
      },
    },
    "venue fetched",
  );
};

// =================================================================
// 4) BOOKINGS PAGE
// GET /admins/bookings?status=all&search=omar&from=2026-12-01&to=2026-12-31&page=1&limit=10
//   status:    all | pending | upcoming | completed | cancelled | rejected
//              ("upcoming" is the "Confirmed" tab: confirmed and not played yet)
//   search:    booking id, player name, stadium name or owner name
//   from / to: the game date (default: this month)
//   filters:   ?totalPrice[gte]=500  ?venue.city=cairo
//   sort:      date, totalPrice, id   (default -date = newest game first)
// ("Inspect" uses getBookingDetails from booking.controller)
// =================================================================
exports.listBookings = async (req, res) => {
  const search = String(req.query.search || "").trim().toLowerCase();
  const thisMonth = monthOf(today());
  const from = req.query.from || `${thisMonth}-01`;
  const to = req.query.to || lastDayOf(thisMonth);

  // 1) load the bookings between from and to
  const bookings = await Booking.where((b) => b.date.gte(from))
    .where((b) => b.date.lte(to))
    .include("venue", (venue) =>
      venue
        .select("id", "name", "city", "openingTime")
        .include("owner", (owner) => owner.select("id", "name")),
    )
    .include("player", (player) => player.select("id", "name", "email"))
    .all();

  // make each booking a simple table row
  let rows = bookings.map((booking) => ({
    id: booking.id,
    date: toDay(booking.date),
    startTime: booking.startTime,
    endTime: booking.endTime,
    status: getPageStatus(booking), // pending / upcoming / completed / ...
    totalPrice: booking.totalPrice,
    depositPaid: booking.depositPaid,
    player: booking.player,
    venue: { id: booking.venue.id, name: booking.venue.name, city: booking.venue.city },
    owner: booking.venue.owner,
  }));

  // 2) filter by search
  if (search) {
    rows = rows.filter(
      (row) =>
        String(row.id) === search.replace("#", "") ||
        row.player.name.toLowerCase().includes(search) ||
        row.venue.name.toLowerCase().includes(search) ||
        row.owner.name.toLowerCase().includes(search),
    );
  }

  // 3) the numbers in the tabs
  const counts = { all: rows.length, pending: 0, upcoming: 0, completed: 0, cancelled: 0, rejected: 0 };
  for (const row of rows) {
    counts[row.status] += 1;
  }

  // 4) keep only the chosen tab, sort, then take one page
  const { items, meta } = new ApiFeatures(rows, req.query)
    .filter({ status: "exact", totalPrice: "number", "venue.city": "text" })
    .sort({ date: (r) => `${r.date} ${r.startTime}`, totalPrice: (r) => r.totalPrice, id: (r) => r.id }, "-date")
    .paginate()
    .selectFields()
    .result();

  return sendSuccess(
    res,
    { from, to, counts, bookings: items },
    "bookings fetched",
    200,
    meta,
  );
};
