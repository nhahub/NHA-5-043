jest.mock("../../../src/prismaClient", () => require("../../helpers/mockDb").db);
jest.mock("../../../src/utils/cloudinary", () => ({
  uploadToCloudinary: jest.fn(),
  deleteFromCloudinary: jest.fn(() => Promise.resolve()),
  getOptimizedImageUrl: jest.fn(),
}));

const { db, resetDb, ops } = require("../../helpers/mockDb");
const { mockReq, mockRes, sent } = require("../../helpers/http");
const { freezeTime } = require("../../helpers/time");
const cloud = require("../../../src/utils/cloudinary");
const bookings = require("../../../src/controllers/booking.controller");

const { Venue, Booking, BlockedSlot, Favorite } = db.orm.public;

const PLAYER = { id: 5, role: "PLAYER", name: "Omar", phone: "01012345678", email: "omar@example.com" };
const OWNER = { id: 7, role: "OWNER" };
const ADMIN = { id: 1, role: "ADMIN" };

const venue = (overrides = {}) => ({
  id: 1,
  ownerId: 7,
  name: "Cairo Arena",
  city: "Cairo",
  neighborhood: "Nasr City",
  streetAddress: "12 Abbas El Akkad St",
  contactPhone: "01112345678",
  sportCategory: "football",
  status: "approved",
  isActive: true,
  openingTime: "08:00",
  closingTime: "14:00",
  bookingDuration: 60,
  hourlyPrice: 300,
  instapayAddress: "arena@instapay",
  photos: [{ imageUrl: "https://cdn/1.jpg" }],
  ...overrides,
});

const VENUE_SUMMARY = {
  id: 1,
  name: "Cairo Arena",
  city: "Cairo",
  neighborhood: "Nasr City",
  streetAddress: "12 Abbas El Akkad St",
  latitude: null,
  longitude: null,
  sportCategory: "football",
  imageUrl: "https://cdn/1.jpg",
};

beforeEach(() => {
  resetDb();
  freezeTime("2026-12-15T10:00:00Z");
});

async function call(handler, reqParts) {
  const res = mockRes();
  await handler(mockReq({ user: PLAYER, ...reqParts }), res, jest.fn());
  return { ...sent(res), res };
}

describe("getVenueSlots", () => {
  const req = { params: { id: "1" }, query: { date: "2026-12-15" } };

  test.each([
    ["missing", null],
    ["pending", venue({ status: "pending" })],
    ["paused", venue({ isActive: false })],
  ])("404s for a %s venue", async (_, found) => {
    Venue.first.mockResolvedValueOnce(found);
    await expect(call(bookings.getVenueSlots, req)).rejects.toMatchObject({ statusCode: 404 });
  });

  test("marks past, booked and blocked slots as unavailable", async () => {
    Venue.first.mockResolvedValueOnce(venue());
    Booking.all.mockResolvedValueOnce([{ startTime: "10:00" }]);
    BlockedSlot.all.mockResolvedValueOnce([{ startTime: "11:00", endTime: "12:00" }]);

    const { body } = await call(bookings.getVenueSlots, req);

    expect(body.data.price).toBe(300);
    expect(body.data.slots).toEqual([
      { startTime: "08:00", endTime: "09:00", available: false },
      { startTime: "09:00", endTime: "10:00", available: false },
      { startTime: "10:00", endTime: "11:00", available: false },
      { startTime: "11:00", endTime: "12:00", available: false },
      { startTime: "12:00", endTime: "13:00", available: true },
      { startTime: "13:00", endTime: "14:00", available: true },
    ]);
    expect(ops(Booking, "where")).toContainEqual({ path: "status.in", args: [["pending", "confirmed"]] });
    expect(BlockedSlot.where).toHaveBeenCalledWith({ venueId: 1, date: "2026-12-15" });
  });

  test("every slot of a future day is free when nothing is booked", async () => {
    Venue.first.mockResolvedValueOnce(venue());

    const { body } = await call(bookings.getVenueSlots, { ...req, query: { date: "2026-12-16" } });

    expect(body.data.slots.every((s) => s.available)).toBe(true);
  });
});

describe("getCheckout", () => {
  const query = { venueId: 1, date: "2026-12-16", startTime: "11:00" };

  test("returns the player, the price summary and the InstaPay details", async () => {
    Venue.first.mockResolvedValueOnce(venue({ bookingDuration: 90, closingTime: "23:00" }));

    const { status, body } = await call(bookings.getCheckout, { query });

    expect(status).toBe(200);
    expect(body.data).toEqual({
      player: { fullName: "Omar", phone: "01012345678", email: "omar@example.com" },
      summary: {
        venue: VENUE_SUMMARY,
        date: "2026-12-16",
        startTime: "11:00",
        endTime: "12:30",
        durationMinutes: 90,
        currency: "EGP",
        total: 450,
        depositToPayNow: 90,
        payAtVenue: 360,
        totalToPay: 90,
      },
      payment: {
        method: "instapay",
        amountToTransfer: 90,
        instapayAddress: "arena@instapay",
        recipientName: "Cairo Arena",
      },
    });
  });

  test("404s for a venue that can't be booked", async () => {
    Venue.first.mockResolvedValueOnce(venue({ status: "rejected" }));
    await expect(call(bookings.getCheckout, { query })).rejects.toMatchObject({ statusCode: 404, message: "Venue not found" });
  });

  test("400s for a time that is not a slot", async () => {
    Venue.first.mockResolvedValueOnce(venue());
    await expect(call(bookings.getCheckout, { query: { ...query, startTime: "11:30" } })).rejects.toMatchObject({
      statusCode: 400,
      message: "Invalid time. Venue is open 08:00 - 14:00",
    });
  });

  test("400s for a slot that has already started", async () => {
    Venue.first.mockResolvedValueOnce(venue());
    await expect(
      call(bookings.getCheckout, { query: { ...query, date: "2026-12-15", startTime: "09:00" } }),
    ).rejects.toMatchObject({ statusCode: 400, message: "This time has already passed" });
  });

  test("409s for a blocked slot", async () => {
    Venue.first.mockResolvedValueOnce(venue());
    BlockedSlot.all.mockResolvedValueOnce([{ startTime: "10:30", endTime: "11:30" }]);

    await expect(call(bookings.getCheckout, { query })).rejects.toMatchObject({
      statusCode: 409,
      message: "This time is not available",
    });
  });

  test.each(["pending", "confirmed"])("409s when the slot has a %s booking", async (status) => {
    Venue.first.mockResolvedValueOnce(venue());
    Booking.first.mockResolvedValueOnce({ id: 3, status });

    await expect(call(bookings.getCheckout, { query })).rejects.toMatchObject({
      statusCode: 409,
      message: "This slot is already booked",
    });
  });

  test.each(["rejected", "cancelled"])("allows a slot whose old booking was %s", async (status) => {
    Venue.first.mockResolvedValueOnce(venue());
    Booking.first.mockResolvedValueOnce({ id: 3, status });

    const { status: code } = await call(bookings.getCheckout, { query });

    expect(code).toBe(200);
  });
});

describe("createBooking", () => {
  const body = {
    venueId: 1,
    date: "2026-12-16",
    startTime: "11:00",
    fullName: "Omar Gamal",
    phone: "01012345678",
    email: "omar@example.com",
    notes: "",
  };
  const file = { buffer: Buffer.from("receipt") };

  beforeEach(() => {
    Venue.first.mockResolvedValue(venue());
    cloud.uploadToCloudinary.mockResolvedValue({ secure_url: "https://cdn/r.jpg", public_id: "receipts/1" });
  });

  test("uploads the receipt and creates a pending booking", async () => {
    const { status, body: response } = await call(bookings.createBooking, { body, file });

    expect(cloud.uploadToCloudinary).toHaveBeenCalledWith(file.buffer, "receipts");
    expect(Booking.create).toHaveBeenCalledWith({
      playerId: 5,
      venueId: 1,
      date: new Date("2026-12-16"),
      startTime: "11:00",
      endTime: "12:00",
      totalPrice: 300,
      depositPaid: 60,
      remaining: 240,
      contactName: "Omar Gamal",
      contactPhone: "01012345678",
      contactEmail: "omar@example.com",
      notes: null,
      receiptUrl: "https://cdn/r.jpg",
      receiptPublicId: "receipts/1",
    });
    expect(status).toBe(201);
    expect(response.message).toBe("booking submitted, waiting for the owner to review your payment");
    expect(response.data.booking).not.toHaveProperty("receiptPublicId");
    expect(response.data.booking.venue).toEqual(VENUE_SUMMARY);
  });

  test("replaces a rejected booking of the same slot and deletes its receipt", async () => {
    Booking.first.mockResolvedValueOnce({ id: 9, status: "rejected", receiptPublicId: "receipts/old" });

    await call(bookings.createBooking, { body: { ...body, notes: "Bring bibs" }, file });

    expect(Booking.whereUnique).toHaveBeenCalledWith({ id: 9 });
    expect(Booking.delete).toHaveBeenCalled();
    expect(cloud.deleteFromCloudinary).toHaveBeenCalledWith("receipts/old");
    expect(Booking.create).toHaveBeenCalledWith(expect.objectContaining({ notes: "Bring bibs" }));
  });

  test("409s and deletes the receipt when someone books the slot first", async () => {
    Booking.create.mockRejectedValueOnce({ sqlState: "23505" });

    await expect(call(bookings.createBooking, { body, file })).rejects.toMatchObject({
      statusCode: 409,
      message: "This slot was just booked, please pick another",
    });
    expect(cloud.deleteFromCloudinary).toHaveBeenCalledWith("receipts/1");
  });

  test("deletes the receipt and passes on other errors", async () => {
    Booking.create.mockRejectedValueOnce(new Error("db down"));

    await expect(call(bookings.createBooking, { body, file })).rejects.toThrow("db down");
    expect(cloud.deleteFromCloudinary).toHaveBeenCalledWith("receipts/1");
  });

  test("does not upload anything when the slot can't be booked", async () => {
    Booking.first.mockResolvedValueOnce({ id: 3, status: "confirmed" });

    await expect(call(bookings.createBooking, { body, file })).rejects.toMatchObject({ statusCode: 409 });
    expect(cloud.uploadToCloudinary).not.toHaveBeenCalled();
  });
});

describe("getMyBookings", () => {
  const v = venue();
  const booking = (id, status, date, startTime = "18:00") => ({
    id,
    status,
    date: new Date(`${date}T00:00:00Z`),
    startTime,
    endTime: `${String(Number(startTime.slice(0, 2)) + 1).padStart(2, "0")}:00`,
    depositPaid: 60,
    totalPrice: 300,
    venue: v,
  });
  const all = [
    booking(1, "confirmed", "2026-12-10"),
    booking(2, "confirmed", "2026-12-20"),
    booking(3, "confirmed", "2026-12-18"),
    booking(4, "pending", "2026-12-22"),
    booking(5, "cancelled", "2026-11-01"),
    booking(6, "rejected", "2026-12-01"),
    booking(7, "confirmed", "2026-11-05"),
  ];

  beforeEach(() => {
    Booking.all.mockResolvedValue(all);
    Favorite.all.mockResolvedValue([
      { venue: { status: "approved", isActive: true } },
      { venue: { status: "pending", isActive: true } },
      { venue: { status: "approved", isActive: false } },
    ]);
  });

  test("returns stats, counts per page status and the bookings newest first", async () => {
    const { body } = await call(bookings.getMyBookings);

    expect(Booking.where).toHaveBeenCalledWith({ playerId: 5 });
    expect(body.data.stats).toEqual({
      favoriteStadiums: 1,
      upcomingGames: 2,
      nextGame: "2026-12-18",
      gamesPlayed: 2,
      gamesPlayedThisMonth: 1,
    });
    expect(body.data.counts).toEqual({ all: 7, upcoming: 2, pending: 1, completed: 2, cancelled: 1, rejected: 1 });
    expect(body.data.bookings.map((b) => b.id)).toEqual([4, 2, 3, 1, 6, 7, 5]);
    expect(body.data.bookings[0]).toEqual({
      id: 4,
      venue: VENUE_SUMMARY,
      date: "2026-12-22",
      startTime: "18:00",
      endTime: "19:00",
      paid: 60,
      totalPrice: 300,
      status: "pending",
    });
  });

  test("filters by page status", async () => {
    const { body } = await call(bookings.getMyBookings, { query: { status: "upcoming" } });

    expect(body.data.bookings.map((b) => b.id)).toEqual([2, 3]);
    expect(body.meta.total).toBe(2);
  });

  test("sorts by price and by amount paid", async () => {
    Booking.all.mockResolvedValue([
      { ...booking(1, "pending", "2026-12-20"), totalPrice: 500, depositPaid: 100 },
      { ...booking(2, "pending", "2026-12-21"), totalPrice: 200, depositPaid: 40 },
      { ...booking(3, "pending", "2026-12-22"), totalPrice: 300, depositPaid: 60 },
    ]);

    const byPrice = await call(bookings.getMyBookings, { query: { sort: "totalPrice" } });
    const byPaid = await call(bookings.getMyBookings, { query: { sort: "-paid" } });

    expect(byPrice.body.data.bookings.map((b) => b.id)).toEqual([2, 3, 1]);
    expect(byPaid.body.data.bookings.map((b) => b.id)).toEqual([1, 3, 2]);
  });

  test("has no next game when nothing is upcoming", async () => {
    Booking.all.mockResolvedValue([booking(1, "confirmed", "2026-12-10")]);

    const { body } = await call(bookings.getMyBookings);

    expect(body.data.stats.nextGame).toBeNull();
  });
});

describe("getBookingDetails", () => {
  const stored = {
    id: 3,
    playerId: 5,
    status: "pending",
    date: new Date("2026-12-20T00:00:00Z"),
    startTime: "18:00",
    endTime: "19:00",
    depositPaid: 60,
    totalPrice: 300,
    receiptUrl: "https://cdn/r.jpg",
    receiptPublicId: "receipts/3",
    venue: venue(),
  };

  test("404s for an unknown booking", async () => {
    await expect(call(bookings.getBookingDetails, { params: { id: "3" } })).rejects.toMatchObject({ statusCode: 404 });
  });

  test("hides the booking from other users", async () => {
    Booking.first.mockResolvedValueOnce(stored);

    await expect(
      call(bookings.getBookingDetails, { params: { id: "3" }, user: { id: 99, role: "PLAYER" } }),
    ).rejects.toMatchObject({ statusCode: 404, message: "Booking not found" });
  });

  test.each([
    ["the player", PLAYER],
    ["the venue owner", OWNER],
    ["an admin", ADMIN],
  ])("shows the booking to %s", async (_, user) => {
    Booking.first.mockResolvedValueOnce(stored);

    const { body } = await call(bookings.getBookingDetails, { params: { id: "3" }, user });

    expect(body.data.booking).toMatchObject({
      id: 3,
      date: "2026-12-20",
      status: "pending",
      paid: 60,
      receiptUrl: "https://cdn/r.jpg",
      venue: { ...VENUE_SUMMARY, contactPhone: "01112345678" },
    });
    expect(body.data.booking).not.toHaveProperty("receiptPublicId");
  });
});

describe("getVenueBookings", () => {
  const rows = [
    { id: 1, status: "pending", date: new Date("2026-12-20T00:00:00Z"), startTime: "18:00", receiptPublicId: "r1", contactName: "Ali" },
    { id: 2, status: "confirmed", date: new Date("2026-12-21T00:00:00Z"), startTime: "18:00", receiptPublicId: "r2", contactName: "Mona" },
  ];

  test("404s for an unknown venue", async () => {
    await expect(
      call(bookings.getVenueBookings, { params: { venueId: "1" }, user: OWNER }),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  test("403s for an owner of another venue", async () => {
    Venue.first.mockResolvedValueOnce(venue({ ownerId: 99 }));

    await expect(
      call(bookings.getVenueBookings, { params: { venueId: "1" }, user: OWNER }),
    ).rejects.toMatchObject({ statusCode: 403, message: "You are not the owner of this venue" });
  });

  test.each([
    ["its owner", OWNER],
    ["an admin", ADMIN],
  ])("lists bookings for %s, newest date first", async (_, user) => {
    Venue.first.mockResolvedValueOnce(venue());
    Booking.all.mockResolvedValueOnce(rows);

    const { body } = await call(bookings.getVenueBookings, { params: { venueId: "1" }, user });

    expect(body.data.bookings.map((b) => b.id)).toEqual([2, 1]);
    expect(body.data.bookings[0].date).toBe("2026-12-21");
    expect(body.data.bookings[0]).not.toHaveProperty("receiptPublicId");
  });

  test("filters and searches", async () => {
    Venue.first.mockResolvedValue(venue());
    Booking.all.mockResolvedValue(rows);

    const byStatus = await call(bookings.getVenueBookings, { params: { venueId: "1" }, user: OWNER, query: { status: "pending" } });
    const bySearch = await call(bookings.getVenueBookings, { params: { venueId: "1" }, user: OWNER, query: { search: "mona" } });

    expect(byStatus.body.data.bookings.map((b) => b.id)).toEqual([1]);
    expect(bySearch.body.data.bookings.map((b) => b.id)).toEqual([2]);
  });

  test("sorts by creation time and by price", async () => {
    Venue.first.mockResolvedValue(venue());
    Booking.all.mockResolvedValue([
      { ...rows[0], createdAt: "2026-12-02T00:00:00Z", totalPrice: 300 },
      { ...rows[1], createdAt: "2026-12-01T00:00:00Z", totalPrice: 450 },
    ]);
    const ids = async (sort) =>
      (await call(bookings.getVenueBookings, { params: { venueId: "1" }, user: OWNER, query: { sort } })).body.data.bookings.map(
        (b) => b.id,
      );

    expect(await ids("createdAt")).toEqual([2, 1]);
    expect(await ids("-totalPrice")).toEqual([2, 1]);
  });
});

describe("updateBookingStatus", () => {
  const req = (body, user = OWNER) => ({ params: { id: "3" }, body, user });

  test("404s for an unknown booking", async () => {
    await expect(call(bookings.updateBookingStatus, req({ status: "confirmed" }))).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  test("403s for an owner of another venue", async () => {
    Booking.first.mockResolvedValueOnce({ id: 3, venueId: 1, status: "pending" });
    Venue.first.mockResolvedValueOnce(venue({ ownerId: 99 }));

    await expect(call(bookings.updateBookingStatus, req({ status: "confirmed" }))).rejects.toMatchObject({
      statusCode: 403,
    });
  });

  test("409s when the booking was already reviewed", async () => {
    Booking.first.mockResolvedValueOnce({ id: 3, venueId: 1, status: "confirmed" });
    Venue.first.mockResolvedValueOnce(venue());

    await expect(call(bookings.updateBookingStatus, req({ status: "rejected" }))).rejects.toMatchObject({
      statusCode: 409,
      message: "Booking is already confirmed",
    });
  });

  test("confirms a pending booking and ignores any reason", async () => {
    Booking.first.mockResolvedValueOnce({ id: 3, venueId: 1, status: "pending" });
    Venue.first.mockResolvedValueOnce(venue());
    Booking.update.mockResolvedValueOnce({ id: 3, status: "confirmed", receiptPublicId: "r" });

    const { body } = await call(bookings.updateBookingStatus, req({ status: "confirmed", rejectionReason: "x" }));

    expect(Booking.update).toHaveBeenCalledWith({ status: "confirmed", rejectionReason: null });
    expect(body.message).toBe("booking confirmed");
    expect(body.data.booking).toEqual({ id: 3, status: "confirmed" });
  });

  test("lets an admin reject with a reason", async () => {
    Booking.first.mockResolvedValueOnce({ id: 3, venueId: 1, status: "pending" });
    Venue.first.mockResolvedValueOnce(venue({ ownerId: 99 }));

    const { body } = await call(bookings.updateBookingStatus, req({ status: "rejected", rejectionReason: "Blurry receipt" }, ADMIN));

    expect(Booking.update).toHaveBeenCalledWith({ status: "rejected", rejectionReason: "Blurry receipt" });
    expect(body.message).toBe("booking rejected");
  });
});
