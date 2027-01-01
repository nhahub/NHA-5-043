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

const USER_FIELDS = ["id", "name", "email", "phone", "role", "isActive", "createdAt"];

function accountCode(user) {
  const letter = user.role === "OWNER" ? "O" : "U";
  return `${letter}-${String(user.id).padStart(4, "0")}`;
}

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

exports.getOverview = async (req, res) => {
  const thisMonth = monthOf(today());
  const lastMonth = previousMonth(thisMonth);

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

  const players = users.filter((u) => u.role === "PLAYER" && u.isActive);
  const newPlayers = players.filter((u) => monthOf(toDay(u.createdAt)) === thisMonth);

  const owners = users.filter((u) => u.role === "OWNER" && u.isActive);
  const newOwners = owners.filter((u) => monthOf(toDay(u.createdAt)) === thisMonth);

  const approvedVenues = venues.filter((v) => v.status === "approved");
  const pendingVenues = venues.filter((v) => v.status === "pending");

  const thisMonthBookings = bookings.filter((b) => monthOf(toDay(b.date)) === thisMonth);
  const lastMonthBookings = bookings.filter((b) => monthOf(toDay(b.date)) === lastMonth);

  let grossValue = 0;
  const daily = {};
  for (const booking of thisMonthBookings) {
    if (booking.status === "confirmed") {
      const day = toDay(booking.date);
      grossValue += booking.totalPrice;
      daily[day] = (daily[day] || 0) + booking.totalPrice;
    }
  }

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
  activity.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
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
    "common.overviewFetched",
  );
};

exports.listUsers = async (req, res) => {
  const tab = req.query.tab || "all";
  const search = String(req.query.search || "").trim().toLowerCase();
  const { from, to } = req.query;

  let users = await User.where((u) => u.role.in(["PLAYER", "OWNER"]))
    .select(...USER_FIELDS)
    .orderBy((u) => u.createdAt.desc())
    .all();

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

  const counts = {
    all: users.length,
    players: users.filter((user) => user.role === "PLAYER").length,
    owners: users.filter((user) => user.role === "OWNER").length,
    suspended: users.filter((user) => !user.isActive).length,
  };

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
    "admin.accountsFetched",
    200,
    meta,
  );
};

exports.suspendUser = async (req, res) => {
  const id = Number(req.params.id);

  const user = await User.whereUnique({ id }).first();
  if (!user) throw new AppError("admin.accountNotFound", 404);
  if (user.role === "ADMIN") throw new AppError("admin.adminCantBeSuspended", 403);
  if (!user.isActive) throw new AppError("admin.alreadySuspended", 409);

  const updated = await User.whereUnique({ id })
    .select(...USER_FIELDS)
    .update({ isActive: false });

  if (user.role === "OWNER") {
    await Venue.where({ ownerId: id }).select("id").updateAll({ isActive: false });
  }

  return sendSuccess(res, { user: userRow(updated) }, "admin.accountSuspended");
};

exports.restoreUser = async (req, res) => {
  const id = Number(req.params.id);

  const user = await User.whereUnique({ id }).first();
  if (!user) throw new AppError("admin.accountNotFound", 404);
  if (user.isActive) throw new AppError("admin.notSuspended", 409);

  const updated = await User.whereUnique({ id })
    .select(...USER_FIELDS)
    .update({ isActive: true });

  return sendSuccess(res, { user: userRow(updated) }, "admin.accountRestored");
};

exports.listVenues = async (req, res) => {
  const search = String(req.query.search || "").trim().toLowerCase();

  let venues = await Venue.select(
    "id", "name", "sportCategory", "hourlyPrice", "city", "neighborhood",
    "status", "isActive", "rejectionReason", "createdAt",
  )
    .include("owner", (owner) => owner.select("id", "name"))
    .orderBy((v) => v.createdAt.desc())
    .all();

  if (search) {
    venues = venues.filter(
      (venue) =>
        venue.name.toLowerCase().includes(search) ||
        venue.owner.name.toLowerCase().includes(search),
    );
  }

  const counts = {
    pending: venues.filter((venue) => venue.status === "pending").length,
    approved: venues.filter((venue) => venue.status === "approved").length,
    rejected: venues.filter((venue) => venue.status === "rejected").length,
  };

  const { items, meta } = new ApiFeatures(venues, { status: "pending", ...req.query })
    .filter({ status: "exact", sportCategory: "exact", city: "text", hourlyPrice: "number" })
    .sort(["name", "hourlyPrice", "createdAt"], "-createdAt")
    .paginate()
    .selectFields()
    .result();

  return sendSuccess(res, { counts, venues: items }, "common.venuesFetched", 200, meta);
};

exports.getVenueForReview = async (req, res) => {
  const venue = await Venue.whereUnique({ id: Number(req.params.id) })
    .include("photos", (photo) => photo.select("id", "imageUrl"))
    .include("owner", (owner) => owner.select(...USER_FIELDS))
    .include("reviews", (review) => review.select("rating"))
    .first();
  if (!venue) throw new AppError("venue.notFound", 404);

  const { reviews, owner, ...details } = venue;

  return sendSuccess(
    res,
    {
      venue: {
        ...details,
        ...getRating(venue),
        owner: userRow(owner),
      },
    },
    "common.venueFetched",
  );
};

exports.listBookings = async (req, res) => {
  const search = String(req.query.search || "").trim().toLowerCase();
  const thisMonth = monthOf(today());
  const from = req.query.from || `${thisMonth}-01`;
  const to = req.query.to || lastDayOf(thisMonth);

  const bookings = await Booking.where((b) => b.date.gte(from))
    .where((b) => b.date.lte(to))
    .include("venue", (venue) =>
      venue
        .select("id", "name", "city", "openingTime")
        .include("owner", (owner) => owner.select("id", "name")),
    )
    .include("player", (player) => player.select("id", "name", "email"))
    .all();

  let rows = bookings.map((booking) => ({
    id: booking.id,
    date: toDay(booking.date),
    startTime: booking.startTime,
    endTime: booking.endTime,
    status: getPageStatus(booking),
    totalPrice: booking.totalPrice,
    depositPaid: booking.depositPaid,
    player: booking.player,
    venue: { id: booking.venue.id, name: booking.venue.name, city: booking.venue.city },
    owner: booking.venue.owner,
  }));

  if (search) {
    rows = rows.filter(
      (row) =>
        String(row.id) === search.replace("#", "") ||
        row.player.name.toLowerCase().includes(search) ||
        row.venue.name.toLowerCase().includes(search) ||
        row.owner.name.toLowerCase().includes(search),
    );
  }

  const counts = { all: rows.length, pending: 0, upcoming: 0, completed: 0, cancelled: 0, rejected: 0 };
  for (const row of rows) {
    counts[row.status] += 1;
  }

  const { items, meta } = new ApiFeatures(rows, req.query)
    .filter({ status: "exact", totalPrice: "number", "venue.city": "text" })
    .sort({ date: (r) => `${r.date} ${r.startTime}`, totalPrice: (r) => r.totalPrice, id: (r) => r.id }, "-date")
    .paginate()
    .selectFields()
    .result();

  return sendSuccess(
    res,
    { from, to, counts, bookings: items },
    "common.bookingsFetched",
    200,
    meta,
  );
};
