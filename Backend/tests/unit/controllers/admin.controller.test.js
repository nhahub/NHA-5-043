jest.mock("../../../src/prismaClient", () => require("../../helpers/mockDb").db);

const { db, resetDb, ops } = require("../../helpers/mockDb");
const { mockReq, mockRes, sent } = require("../../helpers/http");
const { freezeTime } = require("../../helpers/time");
const admin = require("../../../src/controllers/admin.controller");

const { User, Venue, Booking } = db.orm.public;
const ADMIN = { id: 1, role: "ADMIN" };

beforeEach(() => {
  resetDb();
  freezeTime("2026-12-15T10:00:00Z");
});

async function call(handler, reqParts) {
  const res = mockRes();
  await handler(mockReq({ user: ADMIN, ...reqParts }), res, jest.fn());
  return { ...sent(res), res };
}

const user = (id, role, createdAt, isActive = true, extra = {}) => ({
  id,
  name: `${role.toLowerCase()} ${id}`,
  email: `${role.toLowerCase()}${id}@example.com`,
  phone: "01012345678",
  role,
  isActive,
  createdAt,
  ...extra,
});

describe("getOverview", () => {
  const booking = (id, status, date, totalPrice) => ({
    id,
    status,
    date: new Date(`${date}T00:00:00Z`),
    startTime: "18:00",
    endTime: "19:00",
    totalPrice,
    createdAt: `${date}T09:00:00Z`,
    venue: { id: 1, name: "Cairo Arena", openingTime: "08:00" },
    player: { id: 3, name: "Omar" },
  });

  beforeEach(() => {
    User.all.mockResolvedValueOnce([
      user(3, "PLAYER", "2026-12-02T00:00:00Z"),
      user(4, "PLAYER", "2026-10-01T00:00:00Z"),
      user(5, "PLAYER", "2026-12-03T00:00:00Z", false),
      user(2, "OWNER", "2026-12-05T00:00:00Z"),
      user(6, "OWNER", "2026-09-01T00:00:00Z", false),
      user(1, "ADMIN", "2026-01-01T00:00:00Z"),
    ]);
    Venue.all.mockResolvedValueOnce([
      { id: 1, name: "Cairo Arena", status: "approved", createdAt: "2026-12-01T00:00:00Z", owner: { id: 2, name: "Owner Two" } },
      { id: 2, name: "Giza Courts", status: "pending", createdAt: "2026-12-12T00:00:00Z", owner: { id: 2, name: "Owner Two" } },
      { id: 3, name: "Old Field", status: "rejected", createdAt: "2026-11-01T00:00:00Z", owner: { id: 2, name: "Owner Two" } },
    ]);
    Booking.all.mockResolvedValueOnce([
      booking(10, "confirmed", "2026-12-03", 400),
      booking(11, "confirmed", "2026-12-03", 200),
      booking(12, "pending", "2026-12-20", 300),
      booking(13, "confirmed", "2026-11-10", 999),
    ]);
  });

  test("loads bookings from the start of last month to the end of this month", async () => {
    await call(admin.getOverview);

    expect(ops(Booking, "where")).toEqual(
      expect.arrayContaining([
        { path: "date.gte", args: ["2026-11-01"] },
        { path: "date.lte", args: ["2026-12-31"] },
      ]),
    );
  });

  test("builds the dashboard cards", async () => {
    const { status, body } = await call(admin.getOverview);

    expect(status).toBe(200);
    expect(body.data.cards).toEqual({
      activePlayers: { total: 2, joinedThisMonth: 1, growthPercent: 100 },
      owners: { total: 1, joinedThisMonth: 1 },
      stadiums: { approved: 1, awaitingReview: 1 },
      bookingsThisMonth: { month: "2026-12", total: 3, changePercent: 200 },
    });
    expect(body.data.actionRequired).toEqual({ stadiumApprovals: 1 });
  });

  test("adds up confirmed booking value per day this month", async () => {
    const { body } = await call(admin.getOverview);

    expect(body.data.bookingActivity).toEqual({
      month: "2026-12",
      currency: "EGP",
      grossBookingValue: 600,
      daily: { "2026-12-03": 600 },
    });
  });

  test("lists venues, this month's bookings and active owners as recent activity", async () => {
    const { body } = await call(admin.getOverview);
    const activity = body.data.recentActivity;

    expect(activity).toHaveLength(7);
    expect(activity.filter((a) => a.type === "stadium_submitted")).toHaveLength(3);
    expect(activity.filter((a) => a.type === "booking")).toHaveLength(3);
    expect(activity).toContainEqual({
      type: "owner_joined",
      id: 2,
      title: "Owner joined",
      name: "owner 2",
      detail: "O-0002",
      status: "active",
      createdAt: "2026-12-05T00:00:00Z",
    });
    expect(activity).toContainEqual(
      expect.objectContaining({ type: "booking", id: 10, title: "Booking #10", name: "Omar", status: "completed" }),
    );
    expect(activity.map((a) => a.createdAt)).toEqual([...activity.map((a) => a.createdAt)].sort().reverse());
  });

  test("orders activity by time when the database returns Date objects", async () => {
    User.all.mockReset();
    Venue.all.mockReset();
    Booking.all.mockReset();
    User.all.mockResolvedValueOnce([]);
    Venue.all.mockResolvedValueOnce(
      // Monday, Saturday, Wednesday: by weekday name the order would be Wed, Sat, Mon.
      ["2026-12-14", "2026-12-12", "2026-12-16"].map((date, i) => ({
        id: i + 1,
        name: `V${i + 1}`,
        status: "approved",
        createdAt: new Date(`${date}T10:00:00Z`),
        owner: { id: 2, name: "Owner Two" },
      })),
    );
    Booking.all.mockResolvedValueOnce([]);

    const { body } = await call(admin.getOverview);

    expect(body.data.recentActivity.map((a) => a.id)).toEqual([3, 1, 2]);
  });

  test("shows at most 8 activity items", async () => {
    Venue.all.mockReset();
    Venue.all.mockResolvedValueOnce(
      Array.from({ length: 12 }, (_, i) => ({
        id: i + 1,
        name: `V${i}`,
        status: "approved",
        createdAt: `2026-12-${String(i + 1).padStart(2, "0")}T00:00:00Z`,
        owner: { id: 2, name: "Owner Two" },
      })),
    );

    const { body } = await call(admin.getOverview);

    expect(body.data.recentActivity).toHaveLength(8);
  });

  test("has no growth percent when every player joined this month", async () => {
    User.all.mockReset();
    User.all.mockResolvedValueOnce([user(3, "PLAYER", "2026-12-02T00:00:00Z")]);

    const { body } = await call(admin.getOverview);

    expect(body.data.cards.activePlayers.growthPercent).toBeNull();
  });
});

describe("listUsers", () => {
  const accounts = [
    user(3, "PLAYER", new Date("2026-12-02T00:00:00Z")),
    user(2, "OWNER", new Date("2026-11-05T00:00:00Z")),
    user(4, "PLAYER", new Date("2026-10-01T00:00:00Z"), false),
  ];

  beforeEach(() => User.all.mockResolvedValue(accounts));

  test("only loads players and owners", async () => {
    await call(admin.listUsers);
    expect(ops(User, "where")).toContainEqual({ path: "role.in", args: [["PLAYER", "OWNER"]] });
  });

  test("returns rows with an account code and a status, plus counts", async () => {
    const { body } = await call(admin.listUsers, { query: { sort: "name" } });

    expect(body.data.counts).toEqual({ all: 3, players: 2, owners: 1, suspended: 1 });
    expect(body.data.users[0]).toEqual({
      id: 2,
      accountCode: "O-0002",
      name: "owner 2",
      email: "owner2@example.com",
      phone: "01012345678",
      role: "OWNER",
      status: "active",
      joinedAt: new Date("2026-11-05T00:00:00Z"),
    });
    expect(body.data.users.find((u) => u.id === 4)).toMatchObject({ accountCode: "U-0004", status: "suspended" });
  });

  test.each([
    ["players", [3, 4]],
    ["owners", [2]],
    ["suspended", [4]],
    ["all", [2, 3, 4]],
  ])("tab %s", async (tab, expected) => {
    const { body } = await call(admin.listUsers, { query: { tab } });
    expect(body.data.users.map((u) => u.id).sort()).toEqual(expected);
    expect(body.data.counts.all).toBe(3);
  });

  test.each([
    ["owner 2", [2]],
    ["PLAYER3@EXAMPLE", [3]],
    ["4", [4]],
    ["u-0003", [3]],
    ["o-0002", [2]],
  ])("search %p", async (search, expected) => {
    const { body } = await call(admin.listUsers, { query: { search } });
    expect(body.data.users.map((u) => u.id)).toEqual(expected);
    expect(body.data.counts.all).toBe(expected.length);
  });

  test("filters by join date", async () => {
    const { body } = await call(admin.listUsers, { query: { from: "2026-11-01", to: "2026-11-30" } });
    expect(body.data.users.map((u) => u.id)).toEqual([2]);
  });
});

describe("suspendUser", () => {
  test("404s for an unknown account", async () => {
    await expect(call(admin.suspendUser, { params: { id: "9" } })).rejects.toMatchObject({ statusCode: 404 });
  });

  test("refuses to suspend an admin", async () => {
    User.first.mockResolvedValueOnce(user(1, "ADMIN", "2026-01-01"));
    await expect(call(admin.suspendUser, { params: { id: "1" } })).rejects.toMatchObject({
      statusCode: 403,
      message: "Admin accounts can't be suspended",
    });
  });

  test("409s when already suspended", async () => {
    User.first.mockResolvedValueOnce(user(3, "PLAYER", "2026-01-01", false));
    await expect(call(admin.suspendUser, { params: { id: "3" } })).rejects.toMatchObject({ statusCode: 409 });
  });

  test("suspends a player", async () => {
    User.first.mockResolvedValueOnce(user(3, "PLAYER", "2026-01-01"));
    User.update.mockResolvedValueOnce(user(3, "PLAYER", "2026-01-01", false));

    const { body } = await call(admin.suspendUser, { params: { id: "3" } });

    expect(User.update).toHaveBeenCalledWith({ isActive: false });
    expect(Venue.updateAll).not.toHaveBeenCalled();
    expect(body).toMatchObject({ message: "account suspended", data: { user: { id: 3, status: "suspended" } } });
  });

  test("suspending an owner also pauses their venues", async () => {
    User.first.mockResolvedValueOnce(user(2, "OWNER", "2026-01-01"));
    User.update.mockResolvedValueOnce(user(2, "OWNER", "2026-01-01", false));

    await call(admin.suspendUser, { params: { id: "2" } });

    expect(Venue.where).toHaveBeenCalledWith({ ownerId: 2 });
    expect(Venue.updateAll).toHaveBeenCalledWith({ isActive: false });
  });
});

describe("restoreUser", () => {
  test("404s for an unknown account", async () => {
    await expect(call(admin.restoreUser, { params: { id: "9" } })).rejects.toMatchObject({ statusCode: 404 });
  });

  test("409s when the account is not suspended", async () => {
    User.first.mockResolvedValueOnce(user(3, "PLAYER", "2026-01-01"));
    await expect(call(admin.restoreUser, { params: { id: "3" } })).rejects.toMatchObject({
      statusCode: 409,
      message: "Account is not suspended",
    });
  });

  test("restores the account", async () => {
    User.first.mockResolvedValueOnce(user(3, "PLAYER", "2026-01-01", false));
    User.update.mockResolvedValueOnce(user(3, "PLAYER", "2026-01-01"));

    const { body } = await call(admin.restoreUser, { params: { id: "3" } });

    expect(User.update).toHaveBeenCalledWith({ isActive: true });
    expect(body).toMatchObject({ message: "account restored", data: { user: { status: "active" } } });
  });
});

describe("listVenues", () => {
  const list = [
    { id: 1, name: "Cairo Arena", status: "approved", sportCategory: "football", city: "Cairo", hourlyPrice: 300, createdAt: "2026-12-01", owner: { id: 2, name: "Mona" } },
    { id: 2, name: "Giza Courts", status: "pending", sportCategory: "padel", city: "Giza", hourlyPrice: 200, createdAt: "2026-12-02", owner: { id: 6, name: "Karim" } },
    { id: 3, name: "Alex Field", status: "pending", sportCategory: "football", city: "Alex", hourlyPrice: 100, createdAt: "2026-12-03", owner: { id: 2, name: "Mona" } },
    { id: 4, name: "Old Field", status: "rejected", sportCategory: "football", city: "Cairo", hourlyPrice: 100, createdAt: "2026-12-04", owner: { id: 2, name: "Mona" } },
  ];

  beforeEach(() => Venue.all.mockResolvedValue(list));

  test("shows pending venues by default, with counts per status", async () => {
    const { body } = await call(admin.listVenues);

    expect(body.data.counts).toEqual({ pending: 2, approved: 1, rejected: 1 });
    expect(body.data.venues.map((v) => v.id)).toEqual([3, 2]);
  });

  test("filters by another status", async () => {
    const { body } = await call(admin.listVenues, { query: { status: "approved" } });
    expect(body.data.venues.map((v) => v.id)).toEqual([1]);
  });

  test("searches by venue or owner name", async () => {
    const byOwner = await call(admin.listVenues, { query: { search: "karim" } });
    const byName = await call(admin.listVenues, { query: { search: "old", status: "rejected" } });

    expect(byOwner.body.data.venues.map((v) => v.id)).toEqual([2]);
    expect(byOwner.body.data.counts).toEqual({ pending: 1, approved: 0, rejected: 0 });
    expect(byName.body.data.venues.map((v) => v.id)).toEqual([4]);
  });
});

describe("getVenueForReview", () => {
  test("404s for an unknown venue", async () => {
    await expect(call(admin.getVenueForReview, { params: { id: "1" } })).rejects.toMatchObject({ statusCode: 404 });
  });

  test("returns the venue with its rating and owner account", async () => {
    Venue.first.mockResolvedValueOnce({
      id: 1,
      name: "Cairo Arena",
      photos: [{ id: 1, imageUrl: "https://cdn/1.jpg" }],
      rating: 4.5,
      reviewsCount: 2,
      owner: user(2, "OWNER", "2026-11-05"),
    });

    const { body } = await call(admin.getVenueForReview, { params: { id: "1" } });

    expect(body.data.venue).toMatchObject({
      id: 1,
      rating: 4.5,
      reviewsCount: 2,
      photos: [{ id: 1, imageUrl: "https://cdn/1.jpg" }],
      owner: { id: 2, accountCode: "O-0002", status: "active" },
    });
    expect(Venue.include).not.toHaveBeenCalledWith("reviews", expect.anything());
  });
});

describe("listBookings", () => {
  const booking = (id, status, date, extra = {}) => ({
    id,
    status,
    date: new Date(`${date}T00:00:00Z`),
    startTime: "18:00",
    endTime: "19:00",
    totalPrice: 300,
    depositPaid: 60,
    venue: { id: 1, name: "Cairo Arena", city: "Cairo", openingTime: "08:00", owner: { id: 2, name: "Mona" } },
    player: { id: 3, name: "Omar", email: "omar@example.com" },
    ...extra,
  });
  const list = [
    booking(10, "confirmed", "2026-12-03"),
    booking(11, "confirmed", "2026-12-20"),
    booking(12, "pending", "2026-12-21", { player: { id: 4, name: "Sara", email: "s@x.com" } }),
    booking(13, "cancelled", "2026-12-05"),
    booking(14, "rejected", "2026-12-06"),
  ];

  beforeEach(() => Booking.all.mockResolvedValue(list));

  test("defaults to this month", async () => {
    const { body } = await call(admin.listBookings);

    expect(body.data.from).toBe("2026-12-01");
    expect(body.data.to).toBe("2026-12-31");
    expect(ops(Booking, "where")).toEqual(
      expect.arrayContaining([
        { path: "date.gte", args: ["2026-12-01"] },
        { path: "date.lte", args: ["2026-12-31"] },
      ]),
    );
  });

  test("uses the given date range", async () => {
    const { body } = await call(admin.listBookings, { query: { from: "2026-11-01", to: "2026-11-15" } });
    expect(body.data).toMatchObject({ from: "2026-11-01", to: "2026-11-15" });
  });

  test("returns rows with page statuses and counts, newest first", async () => {
    const { body } = await call(admin.listBookings);

    expect(body.data.counts).toEqual({ all: 5, pending: 1, upcoming: 1, completed: 1, cancelled: 1, rejected: 1 });
    expect(body.data.bookings.map((b) => b.id)).toEqual([12, 11, 14, 13, 10]);
    expect(body.data.bookings.at(-1)).toEqual({
      id: 10,
      date: "2026-12-03",
      startTime: "18:00",
      endTime: "19:00",
      status: "completed",
      totalPrice: 300,
      depositPaid: 60,
      player: { id: 3, name: "Omar", email: "omar@example.com" },
      venue: { id: 1, name: "Cairo Arena", city: "Cairo" },
      owner: { id: 2, name: "Mona" },
    });
  });

  test.each([
    ["#12", [12]],
    ["13", [13]],
    ["sara", [12]],
    ["arena", [12, 11, 14, 13, 10]],
    ["mona", [12, 11, 14, 13, 10]],
    ["nobody", []],
  ])("search %p", async (search, expected) => {
    const { body } = await call(admin.listBookings, { query: { search } });
    expect(body.data.bookings.map((b) => b.id)).toEqual(expected);
  });

  test("filters by page status", async () => {
    const { body } = await call(admin.listBookings, { query: { status: "upcoming" } });
    expect(body.data.bookings.map((b) => b.id)).toEqual([11]);
  });
});
