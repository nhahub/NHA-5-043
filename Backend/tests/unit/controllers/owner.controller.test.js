jest.mock("../../../src/prismaClient", () => require("../../helpers/mockDb").db);
jest.mock("../../../src/utils/cloudinary", () => ({
  uploadToCloudinary: jest.fn(),
  deleteFromCloudinary: jest.fn(() => Promise.resolve()),
  getOptimizedImageUrl: jest.fn((publicId) => `https://cdn/${publicId}`),
}));

const { db, resetDb, ops } = require("../../helpers/mockDb");
const { mockReq, mockRes, sent } = require("../../helpers/http");
const { freezeTime } = require("../../helpers/time");
const cloud = require("../../../src/utils/cloudinary");
const owner = require("../../../src/controllers/owner.controller");

const { Venue, VenuePhoto, Booking, BlockedSlot } = db.orm.public;
const OWNER = { id: 7, role: "OWNER" };

// Tuesday 2026-12-15, 10:00 UTC.
beforeEach(() => {
  resetDb();
  freezeTime("2026-12-15T10:00:00Z");
});

async function call(handler, reqParts) {
  const res = mockRes();
  await handler(mockReq({ user: OWNER, ...reqParts }), res, jest.fn());
  return { ...sent(res), res };
}

const venue = (overrides = {}) => ({
  id: 1,
  ownerId: 7,
  name: "Cairo Arena",
  sportCategory: "football",
  pitchSize: "five_a_side",
  city: "Cairo",
  neighborhood: "Nasr City",
  streetAddress: "12 Abbas El Akkad St",
  latitude: 30.05,
  longitude: 31.33,
  status: "approved",
  isActive: true,
  rejectionReason: null,
  openingTime: "08:00",
  closingTime: "12:00",
  bookingDuration: 60,
  hourlyPrice: 300,
  instapayAddress: "arena@instapay",
  createdAt: "2026-12-01T00:00:00Z",
  photos: [{ id: 1, imageUrl: "https://cdn/1.jpg", publicId: "venues/1" }],
  reviews: [],
  ...overrides,
});

const booking = (id, overrides = {}) => ({
  id,
  venueId: 1,
  status: "confirmed",
  date: new Date("2026-12-15T00:00:00Z"),
  startTime: "11:00",
  endTime: "12:00",
  totalPrice: 300,
  depositPaid: 60,
  remaining: 240,
  contactName: "Ali",
  contactPhone: "01012345678",
  contactEmail: "ali@example.com",
  receiptUrl: `https://cdn/r${id}.jpg`,
  notes: null,
  rejectionReason: null,
  createdAt: "2026-12-01T00:00:00Z",
  venue: { id: 1, name: "Cairo Arena", openingTime: "08:00" },
  player: { id: 3, name: "Ali", email: "ali@example.com" },
  ...overrides,
});

const day = (date) => new Date(`${date}T00:00:00Z`);

describe("getOverview", () => {
  test("works for an owner with no venues, without querying bookings", async () => {
    const { body } = await call(owner.getOverview);

    expect(Booking.all).not.toHaveBeenCalled();
    expect(body.data.cards.stadiums).toEqual({ active: 0, total: 0 });
    expect(body.data.cards.occupancyRate).toBe(0);
    expect(body.data.latestBooking).toBeNull();
    expect(body.data.nextGames).toEqual([]);
  });

  describe("with venues and bookings", () => {
    beforeEach(() => {
      Venue.all.mockResolvedValueOnce([
        venue(),
        venue({ id: 2, isActive: false }),
        venue({ id: 3, status: "pending" }),
      ]);
      Booking.all.mockResolvedValueOnce([
        booking(1, { createdAt: "2026-12-10T00:00:00Z" }),
        booking(2, { date: day("2026-12-14"), startTime: "08:00", endTime: "09:00", totalPrice: 200 }),
        booking(3, { status: "pending", date: day("2026-12-16"), startTime: "09:00", endTime: "10:00", createdAt: "2026-12-14T00:00:00Z" }),
        booking(4, { date: day("2026-11-20"), totalPrice: 500, createdAt: "2026-11-15T00:00:00Z" }),
        booking(5, { status: "cancelled" }),
        booking(6, { venueId: 2, date: day("2026-12-02"), totalPrice: 100 }),
        booking(7, { date: day("2026-12-20"), startTime: "10:00", endTime: "11:00", createdAt: "2026-12-05T00:00:00Z" }),
      ]);
    });

    test("loads bookings of the owner's venues from last month to 30 days after this month", async () => {
      await call(owner.getOverview);

      expect(Venue.where).toHaveBeenCalledWith({ ownerId: 7 });
      expect(ops(Booking, "where")).toEqual(
        expect.arrayContaining([
          { path: "venueId.in", args: [[1, 2, 3]] },
          { path: "date.gte", args: ["2026-11-01"] },
          { path: "date.lte", args: ["2027-01-30"] },
        ]),
      );
    });

    test("builds the cards", async () => {
      const { body } = await call(owner.getOverview);

      expect(body.data.cards).toEqual({
        earningsThisMonth: { month: "2026-12", currency: "EGP", total: 900, changePercent: 80 },
        bookingsThisMonth: { total: 5, newLast7Days: 2 },
        stadiums: { active: 1, total: 3 },
        // 4 bookings in the active venue out of 4 slots x 31 days
        occupancyRate: 3,
      });
    });

    test("adds up the last 7 days of confirmed earnings", async () => {
      const { body } = await call(owner.getOverview);

      expect(body.data.earningsThisWeek).toEqual({
        currency: "EGP",
        total: 500,
        daily: {
          "2026-12-09": 0,
          "2026-12-10": 0,
          "2026-12-11": 0,
          "2026-12-12": 0,
          "2026-12-13": 0,
          "2026-12-14": 200,
          "2026-12-15": 300,
        },
      });
    });

    test("summarises today and lists the next 3 games", async () => {
      const { body } = await call(owner.getOverview);

      expect(body.data.todayAtAGlance).toEqual({ gamesToday: 1, checkInsRemaining: 1, bookingsToReview: 1 });
      expect(body.data.nextGames.map((g) => g.id)).toEqual([1, 7]);
      expect(body.data.nextGames[0]).toEqual({
        id: 1,
        date: "2026-12-15",
        startTime: "11:00",
        endTime: "12:00",
        status: "upcoming",
        venue: { id: 1, name: "Cairo Arena" },
        player: { id: 3, name: "Ali", phone: "01012345678", email: "ali@example.com" },
        totalPrice: 300,
        depositPaid: 60,
        remaining: 240,
        receiptUrl: "https://cdn/r1.jpg",
        notes: null,
        reason: null,
        createdAt: "2026-12-10T00:00:00Z",
      });
    });

    test("shows the most recently created booking", async () => {
      const { body } = await call(owner.getOverview);
      expect(body.data.latestBooking.id).toBe(3);
    });
  });

  test("finds the latest booking when the database returns Date objects", async () => {
    Venue.all.mockResolvedValueOnce([venue()]);
    // Mon 14, Sat 12, Wed 9: compared by weekday name "Wed" would win and pick
    // booking 3; compared by time, Monday the 14th (booking 1) is the latest.
    Booking.all.mockResolvedValueOnce([
      booking(1, { createdAt: new Date("2026-12-14T10:00:00Z") }),
      booking(2, { createdAt: new Date("2026-12-12T10:00:00Z") }),
      booking(3, { createdAt: new Date("2026-12-09T10:00:00Z") }),
    ]);

    const { body } = await call(owner.getOverview);

    expect(body.data.latestBooking.id).toBe(1);
  });
});

describe("listBookings", () => {
  beforeEach(() => {
    Venue.all.mockResolvedValue([
      { id: 1, name: "Cairo Arena" },
      { id: 2, name: "Giza Courts" },
    ]);
    Booking.all.mockResolvedValue([
      booking(1),
      booking(2, { status: "pending", date: day("2026-12-20"), contactName: "Sara", contactPhone: "01198765432" }),
      booking(3, { status: "rejected", date: day("2026-12-05"), rejectionReason: "Blurry" }),
    ]);
  });

  test("lists this month's bookings of every venue, newest first", async () => {
    const { body } = await call(owner.listBookings);

    expect(ops(Booking, "where")).toContainEqual({ path: "venueId.in", args: [[1, 2]] });
    expect(body.data).toMatchObject({ from: "2026-12-01", to: "2026-12-31" });
    expect(body.data.venues).toEqual([
      { id: 1, name: "Cairo Arena" },
      { id: 2, name: "Giza Courts" },
    ]);
    expect(body.data.counts).toEqual({ all: 3, pending: 1, upcoming: 1, completed: 0, cancelled: 0, rejected: 1 });
    expect(body.data.bookings.map((b) => b.id)).toEqual([2, 1, 3]);
    expect(body.data.bookings[2].reason).toBe("Blurry");
  });

  test("limits the list to one venue", async () => {
    await call(owner.listBookings, { query: { venueId: "2" } });
    expect(ops(Booking, "where")).toContainEqual({ path: "venueId.in", args: [[2]] });
  });

  test("returns nothing for a venue the owner doesn't have", async () => {
    const { body } = await call(owner.listBookings, { query: { venueId: "99" } });

    expect(Booking.all).not.toHaveBeenCalled();
    expect(body.data.bookings).toEqual([]);
  });

  test("sorts by price and by creation time", async () => {
    Booking.all.mockResolvedValue([
      booking(1, { totalPrice: 300, createdAt: "2026-12-03T00:00:00Z" }),
      booking(2, { totalPrice: 100, createdAt: "2026-12-01T00:00:00Z" }),
      booking(3, { totalPrice: 200, createdAt: "2026-12-02T00:00:00Z" }),
    ]);
    const ids = async (sort) => (await call(owner.listBookings, { query: { sort } })).body.data.bookings.map((b) => b.id);

    expect(await ids("totalPrice")).toEqual([2, 3, 1]);
    expect(await ids("-createdAt")).toEqual([1, 3, 2]);
  });

  test.each([
    ["#2", [2]],
    ["sara", [2]],
    ["0119", [2]],
    ["arena", [2, 1, 3]],
  ])("search %p", async (search, expected) => {
    const { body } = await call(owner.listBookings, { query: { search } });
    expect(body.data.bookings.map((b) => b.id)).toEqual(expected);
  });
});

describe("getAvailability", () => {
  test("404s for a venue of another owner", async () => {
    Venue.first.mockResolvedValueOnce(venue({ ownerId: 99 }));

    await expect(call(owner.getAvailability, { query: { venueId: "1" } })).rejects.toMatchObject({
      statusCode: 404,
      message: "Venue not found",
    });
  });

  test("returns a week of slots with booked, pending, blocked and past slots", async () => {
    Venue.first.mockResolvedValueOnce(venue());
    Booking.all.mockResolvedValueOnce([
      booking(1, { startTime: "10:00", endTime: "11:00", contactName: "Ali" }),
      booking(2, { status: "pending", date: day("2026-12-16"), startTime: "08:00", endTime: "09:00", contactName: "Mo" }),
    ]);
    BlockedSlot.all.mockResolvedValueOnce([
      { id: 5, date: day("2026-12-15"), startTime: "11:00", endTime: "12:00", reason: "Maintenance" },
    ]);

    const { body } = await call(owner.getAvailability, { query: { venueId: "1" } });
    const { data } = body;

    expect(data.venue).toEqual({
      id: 1,
      name: "Cairo Arena",
      openingTime: "08:00",
      closingTime: "12:00",
      bookingDuration: 60,
      hourlyPrice: 300,
    });
    expect(data.from).toBe("2026-12-15");
    expect(data.to).toBe("2026-12-21");
    expect(data.days).toHaveLength(7);
    expect(data.days.map((d) => d.dayName)).toEqual(["Tue", "Wed", "Thu", "Fri", "Sat", "Sun", "Mon"]);
    expect(data.days[0].slots).toEqual([
      { startTime: "08:00", endTime: "09:00", price: 300, status: "past", booking: null, block: null },
      { startTime: "09:00", endTime: "10:00", price: 300, status: "past", booking: null, block: null },
      { startTime: "10:00", endTime: "11:00", price: 300, status: "booked", booking: { id: 1, playerName: "Ali" }, block: null },
      { startTime: "11:00", endTime: "12:00", price: 300, status: "blocked", booking: null, block: { id: 5, reason: "Maintenance" } },
    ]);
    expect(data.days[1].slots[0]).toMatchObject({ status: "pending", booking: { id: 2, playerName: "Mo" } });
    expect(data.counts).toEqual({ available: 23, pending: 1, booked: 1, blocked: 1, past: 2 });
  });

  test("starts from the given day", async () => {
    Venue.first.mockResolvedValueOnce(venue());

    const { body } = await call(owner.getAvailability, { query: { venueId: "1", from: "2026-12-28" } });

    expect(body.data).toMatchObject({ from: "2026-12-28", to: "2027-01-03" });
    expect(body.data.counts.available).toBe(28);
  });
});

describe("createBlock", () => {
  const body = { date: "2026-12-16", startTime: "17:00", endTime: "19:00", reason: "Maintenance" };

  beforeEach(() => Venue.first.mockResolvedValue(venue({ closingTime: "23:00" })));

  test("404s for a venue of another owner", async () => {
    Venue.first.mockReset();
    Venue.first.mockResolvedValueOnce(venue({ ownerId: 99 }));

    await expect(call(owner.createBlock, { params: { id: "1" }, body })).rejects.toMatchObject({ statusCode: 404 });
  });

  test("409s when a booking falls inside the block", async () => {
    Booking.all.mockResolvedValueOnce([booking(4, { startTime: "18:00", endTime: "19:00" })]);

    await expect(call(owner.createBlock, { params: { id: "1" }, body })).rejects.toMatchObject({
      statusCode: 409,
      message: "Booking #4 (18:00) is inside this time. Pick another time to block.",
    });
    expect(BlockedSlot.create).not.toHaveBeenCalled();
  });

  test("blocks the time when it is free", async () => {
    Booking.all.mockResolvedValueOnce([booking(4, { startTime: "20:00", endTime: "21:00" })]);

    const { status, body: response } = await call(owner.createBlock, { params: { id: "1" }, body });

    expect(ops(Booking, "where")).toContainEqual({ path: "date.eq", args: ["2026-12-16"] });
    expect(BlockedSlot.create).toHaveBeenCalledWith({
      venueId: 1,
      date: new Date("2026-12-16"),
      startTime: "17:00",
      endTime: "19:00",
      reason: "Maintenance",
    });
    expect(status).toBe(201);
    expect(response.message).toBe("time blocked");
  });
});

describe("deleteBlock", () => {
  test.each([
    ["missing", null],
    ["of another owner", { id: 5, venue: { id: 1, ownerId: 99 } }],
  ])("404s for a block that is %s", async (_, block) => {
    BlockedSlot.first.mockResolvedValueOnce(block);

    await expect(call(owner.deleteBlock, { params: { id: "5" } })).rejects.toMatchObject({
      statusCode: 404,
      message: "Block not found",
    });
  });

  test("removes the block", async () => {
    BlockedSlot.first.mockResolvedValueOnce({ id: 5, venue: { id: 1, ownerId: 7 } });

    const { body } = await call(owner.deleteBlock, { params: { id: "5" } });

    expect(BlockedSlot.delete).toHaveBeenCalled();
    expect(body.message).toBe("block removed");
  });
});

describe("getEarnings", () => {
  beforeEach(() => {
    Venue.all.mockResolvedValue([{ id: 1, name: "Cairo Arena", instapayAddress: "arena@instapay" }]);
    Booking.all.mockResolvedValue([
      booking(1, { date: day("2026-12-03"), totalPrice: 400, depositPaid: 80, remaining: 320, createdAt: "2026-12-01T00:00:00Z" }),
      booking(2, { status: "pending", date: day("2026-12-05"), depositPaid: 60, createdAt: "2026-12-02T00:00:00Z" }),
      booking(3, { date: day("2026-11-10"), totalPrice: 200 }),
      booking(4, { status: "rejected", date: day("2026-12-07"), createdAt: "2026-12-03T00:00:00Z" }),
    ]);
  });

  test("summarises the month", async () => {
    const { body } = await call(owner.getEarnings);

    expect(body.data.month).toBe("2026-12");
    expect(body.data.summary).toEqual({
      currency: "EGP",
      grossEarnings: 400,
      receivedViaInstapay: 80,
      toCollectAtVenue: 320,
      pendingReceipts: { count: 1, amount: 60 },
      changePercent: 100,
    });
    expect(body.data.instapayAccounts).toEqual([
      { venueId: 1, venueName: "Cairo Arena", instapayAddress: "arena@instapay" },
    ]);
  });

  test("has a value for every day of the month", async () => {
    const { body } = await call(owner.getEarnings);

    expect(Object.keys(body.data.daily)).toHaveLength(31);
    expect(body.data.daily["2026-12-01"]).toBe(0);
    expect(body.data.daily["2026-12-03"]).toBe(400);
    expect(body.data.daily["2026-12-31"]).toBe(0);
  });

  test("lists this month's transactions, newest payment first", async () => {
    const { body } = await call(owner.getEarnings);

    expect(body.data.transactions.map((t) => t.bookingId)).toEqual([4, 2, 1]);
    expect(body.data.transactions[2]).toEqual({
      bookingId: 1,
      paidAt: "2026-12-01T00:00:00Z",
      gameDate: "2026-12-03",
      stadium: "Cairo Arena",
      amount: 80,
      fullName: "Ali",
      email: "ali@example.com",
      phone: "01012345678",
      receiptUrl: "https://cdn/r1.jpg",
      status: "completed",
    });
    expect(body.meta.total).toBe(3);
  });

  test("reports another month", async () => {
    const { body } = await call(owner.getEarnings, { query: { month: "2026-11" } });

    expect(ops(Booking, "where")).toEqual(
      expect.arrayContaining([
        { path: "date.gte", args: ["2026-10-01"] },
        { path: "date.lte", args: ["2026-11-30"] },
      ]),
    );
    expect(body.data.summary.grossEarnings).toBe(200);
    expect(Object.keys(body.data.daily)).toHaveLength(30);
  });

  test("filters transactions by status", async () => {
    const { body } = await call(owner.getEarnings, { query: { status: "pending" } });
    expect(body.data.transactions.map((t) => t.bookingId)).toEqual([2]);
  });
});

describe("listVenues", () => {
  beforeEach(() => {
    Venue.all.mockResolvedValue([
      venue({ id: 1, createdAt: "2026-12-04", rating: 4, reviewsCount: 1 }),
      venue({ id: 2, isActive: false, city: "Giza", createdAt: "2026-12-03" }),
      venue({ id: 3, status: "pending", photos: [], createdAt: "2026-12-02" }),
      venue({ id: 4, status: "rejected", rejectionReason: "Bad photos", createdAt: "2026-12-01" }),
    ]);
    Booking.all.mockResolvedValue([
      booking(1),
      booking(2, { status: "pending" }),
      booking(3, { status: "cancelled" }),
    ]);
  });

  test("lists venues with a listing status, bookings this month and counts", async () => {
    const { body } = await call(owner.listVenues);

    expect(body.data.counts).toEqual({ all: 4, active: 1, pending: 1, paused: 1, rejected: 1 });
    expect(body.data.venues.map((v) => [v.id, v.status])).toEqual([
      [1, "active"],
      [2, "paused"],
      [3, "pending"],
      [4, "rejected"],
    ]);
    expect(body.data.venues[0]).toMatchObject({
      coverImage: "https://cdn/1.jpg",
      rating: 4,
      reviewsCount: 1,
      bookingsThisMonth: 2,
    });
    expect(body.data.venues[2].coverImage).toBeNull();
    expect(body.data.venues[3].rejectionReason).toBe("Bad photos");
  });

  test("searches and filters", async () => {
    const bySearch = await call(owner.listVenues, { query: { search: "giza" } });
    const byStatus = await call(owner.listVenues, { query: { status: "paused" } });

    expect(bySearch.body.data.venues.map((v) => v.id)).toEqual([2]);
    expect(bySearch.body.data.counts.all).toBe(1);
    expect(byStatus.body.data.venues.map((v) => v.id)).toEqual([2]);
  });
});

describe("getVenue", () => {
  test("404s for a venue of another owner", async () => {
    Venue.first.mockResolvedValueOnce(venue({ ownerId: 99 }));
    await expect(call(owner.getVenue, { params: { id: "1" } })).rejects.toMatchObject({ statusCode: 404 });
  });

  test("returns the venue with its listing status and without photo ids from Cloudinary", async () => {
    Venue.first.mockResolvedValueOnce(venue({ isActive: false }));

    const { body } = await call(owner.getVenue, { params: { id: "1" } });

    expect(body.data.venue.status).toBe("paused");
    expect(body.data.venue.photos).toEqual([{ id: 1, imageUrl: "https://cdn/1.jpg" }]);
  });
});

describe("updateVenue", () => {
  const update = (body, stored = venue({ closingTime: "23:00" })) => {
    Venue.first.mockResolvedValueOnce(stored);
    return call(owner.updateVenue, { params: { id: "1" }, body });
  };

  test("needs at least one editable field", async () => {
    await expect(update({ status: "approved", ownerId: 1 })).rejects.toMatchObject({
      statusCode: 400,
      message: "Send at least one field to update",
    });
  });

  test("refuses equal opening and closing times", async () => {
    await expect(update({ openingTime: "23:00" })).rejects.toMatchObject({
      statusCode: 400,
      message: "Closing time must differ from opening time",
    });
  });

  test.each([
    ["new opening time", { openingTime: "10:00" }],
    ["new booking length", { bookingDuration: 90 }],
  ])("409s when a %s breaks an upcoming booking", async (_, body) => {
    Booking.all.mockResolvedValueOnce([booking(1, { startTime: "08:00", endTime: "09:00" })]);

    await expect(update(body)).rejects.toMatchObject({
      statusCode: 409,
      message: "1 upcoming booking(s) don't fit the new hours. Keep the old hours until those games are played.",
    });
    expect(ops(Booking, "where")).toContainEqual({ path: "date.gte", args: ["2026-12-15"] });
  });

  test("allows new hours that keep every upcoming booking", async () => {
    Booking.all.mockResolvedValueOnce([booking(1, { startTime: "18:00", endTime: "19:00" })]);
    Venue.update.mockImplementationOnce(async (changes) => ({ ...venue(), ...changes }));

    const { body } = await update({ closingTime: "22:00" });

    expect(Venue.update).toHaveBeenCalledWith({ closingTime: "22:00" });
    expect(body).toMatchObject({ message: "venue updated", data: { venue: { status: "active" } } });
  });

  test("does not check bookings when the hours don't change", async () => {
    await update({ name: "New name" });

    expect(Booking.all).not.toHaveBeenCalled();
    expect(Venue.update).toHaveBeenCalledWith({ name: "New name" });
  });

  test("sends an approved venue back to review when its location changes", async () => {
    const { body } = await update({ city: "Giza" });

    expect(Venue.update).toHaveBeenCalledWith({ city: "Giza", status: "pending", rejectionReason: null });
    expect(body.message).toBe("venue updated and sent for review");
  });

  test("does not re-review when the location is sent unchanged", async () => {
    await update({ city: "Cairo", latitude: 30.05 });

    expect(Venue.update).toHaveBeenCalledWith({ city: "Cairo", latitude: 30.05 });
  });

  test("sends a rejected venue back to review on any edit", async () => {
    await update({ name: "Fixed name" }, venue({ status: "rejected", rejectionReason: "Bad name" }));

    expect(Venue.update).toHaveBeenCalledWith({ name: "Fixed name", status: "pending", rejectionReason: null });
  });
});

describe("addPhotos", () => {
  const files = [{ buffer: Buffer.from("a") }, { buffer: Buffer.from("b") }];

  test("refuses to go over 10 photos", async () => {
    const photos = Array.from({ length: 9 }, (_, i) => ({ id: i + 1, imageUrl: "x", publicId: "y" }));
    Venue.first.mockResolvedValueOnce(venue({ photos }));

    await expect(call(owner.addPhotos, { params: { id: "1" }, files })).rejects.toMatchObject({
      statusCode: 400,
      message: "A stadium can have 10 photos. You can add 1 more.",
    });
    expect(cloud.uploadToCloudinary).not.toHaveBeenCalled();
  });

  test("uploads and saves each photo", async () => {
    Venue.first.mockResolvedValueOnce(venue());
    cloud.uploadToCloudinary.mockResolvedValueOnce({ public_id: "venues/a" }).mockResolvedValueOnce({ public_id: "venues/b" });
    let nextId = 10;
    VenuePhoto.create.mockImplementation(async (data) => ({ id: nextId++, ...data }));

    const { status, body } = await call(owner.addPhotos, { params: { id: "1" }, files });

    expect(VenuePhoto.create).toHaveBeenCalledWith({ venueId: 1, imageUrl: "https://cdn/venues/a", publicId: "venues/a" });
    expect(status).toBe(201);
    expect(body.data.photos).toEqual([
      { id: 10, imageUrl: "https://cdn/venues/a" },
      { id: 11, imageUrl: "https://cdn/venues/b" },
    ]);
  });
});

describe("deletePhoto", () => {
  const twoPhotos = [
    { id: 1, imageUrl: "a", publicId: "venues/a" },
    { id: 2, imageUrl: "b", publicId: "venues/b" },
  ];

  test("404s for a photo of another venue", async () => {
    Venue.first.mockResolvedValueOnce(venue({ photos: twoPhotos }));

    await expect(call(owner.deletePhoto, { params: { id: "1", photoId: "3" } })).rejects.toMatchObject({
      statusCode: 404,
      message: "Photo not found",
    });
  });

  test("keeps the last photo", async () => {
    Venue.first.mockResolvedValueOnce(venue());

    await expect(call(owner.deletePhoto, { params: { id: "1", photoId: "1" } })).rejects.toMatchObject({
      statusCode: 400,
      message: "A stadium needs at least one photo",
    });
  });

  test("deletes the photo and its Cloudinary image", async () => {
    Venue.first.mockResolvedValueOnce(venue({ photos: twoPhotos }));

    const { body } = await call(owner.deletePhoto, { params: { id: "1", photoId: "2" } });

    expect(VenuePhoto.whereUnique).toHaveBeenCalledWith({ id: 2 });
    expect(VenuePhoto.delete).toHaveBeenCalled();
    expect(cloud.deleteFromCloudinary).toHaveBeenCalledWith("venues/b");
    expect(body.message).toBe("photo deleted");
  });
});
