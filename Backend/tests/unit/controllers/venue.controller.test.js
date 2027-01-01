jest.mock("../../../src/prismaClient", () => require("../../helpers/mockDb").db);
jest.mock("../../../src/utils/cloudinary", () => ({
  uploadToCloudinary: jest.fn(),
  deleteFromCloudinary: jest.fn(() => Promise.resolve()),
  getOptimizedImageUrl: jest.fn((publicId) => `https://cdn/${publicId}`),
}));

const { db, resetDb, ops } = require("../../helpers/mockDb");
const { mockReq, mockRes, sent, nextError } = require("../../helpers/http");
const cloud = require("../../../src/utils/cloudinary");
const venues = require("../../../src/controllers/venue.controller");

const { Venue } = db.orm.public;

const OWNER = { id: 7, role: "OWNER" };
const ADMIN = { id: 1, role: "ADMIN" };

const venue = (overrides = {}) => ({
  id: 1,
  ownerId: 7,
  name: "Cairo Arena",
  sportCategory: "football",
  pitchSize: "five_a_side",
  surface: "artificial_turf",
  city: "Cairo",
  neighborhood: "Nasr City",
  streetAddress: "12 Abbas El Akkad St",
  hourlyPrice: 300,
  bookingDuration: 60,
  facilities: ["parking"],
  status: "approved",
  isActive: true,
  createdAt: "2026-12-01T00:00:00Z",
  photos: [{ id: 1, imageUrl: "https://cdn/1.jpg" }],
  rating: 4.5,
  reviewsCount: 2,
  ...overrides,
});

beforeEach(resetDb);

async function call(handler, reqParts) {
  const res = mockRes();
  const next = jest.fn();
  await handler(mockReq({ user: OWNER, ...reqParts }), res, next);
  return { ...sent(res), res, error: nextError(next) };
}

describe("createVenue", () => {
  const body = {
    name: "Cairo Arena",
    description: "A floodlit pitch",
    sportCategory: "football",
    pitchSize: "five_a_side",
    surface: "artificial_turf",
    hourlyPrice: 300,
    bookingDuration: 60,
    city: "Cairo",
    neighborhood: "Nasr City",
    streetAddress: "12 Abbas El Akkad St",
    contactPhone: "01012345678",
    latitude: 30.05,
    longitude: 31.33,
    facilities: ["parking"],
    openingTime: "08:00",
    closingTime: "23:00",
  };
  const files = [{ buffer: Buffer.from("a") }, { buffer: Buffer.from("b") }];

  test("uploads the photos and creates a venue with them", async () => {
    cloud.uploadToCloudinary.mockResolvedValueOnce({ public_id: "venues/a" }).mockResolvedValueOnce({ public_id: "venues/b" });
    Venue.create.mockResolvedValueOnce({ id: 1, status: "pending" });

    const { status, body: response } = await call(venues.createVenue, { body, files });

    expect(cloud.uploadToCloudinary).toHaveBeenCalledTimes(2);
    expect(cloud.uploadToCloudinary).toHaveBeenCalledWith(files[0].buffer, "venues");
    const data = Venue.create.mock.calls[0][0];
    expect(data).toMatchObject({ ...body, ownerId: 7, instapayAddress: null });

    const photos = { create: jest.fn() };
    data.photos(photos);
    expect(photos.create).toHaveBeenCalledWith([
      { imageUrl: "https://cdn/venues/a", publicId: "venues/a" },
      { imageUrl: "https://cdn/venues/b", publicId: "venues/b" },
    ]);

    expect(status).toBe(201);
    expect(response).toMatchObject({ message: "venue submitted for approval", data: { data: { venue: { id: 1 } } } });
  });

  test("keeps the InstaPay address when given", async () => {
    cloud.uploadToCloudinary.mockResolvedValue({ public_id: "venues/a" });

    await call(venues.createVenue, { body: { ...body, instapayAddress: "arena@instapay" }, files: [files[0]] });

    expect(Venue.create.mock.calls[0][0].instapayAddress).toBe("arena@instapay");
  });

  test("deletes the uploaded photos when creating the venue fails", async () => {
    cloud.uploadToCloudinary.mockResolvedValueOnce({ public_id: "venues/a" }).mockResolvedValueOnce({ public_id: "venues/b" });
    const failure = new Error("db down");
    Venue.create.mockRejectedValueOnce(failure);

    const { error } = await call(venues.createVenue, { body, files });

    expect(cloud.deleteFromCloudinary).toHaveBeenCalledWith("venues/a");
    expect(cloud.deleteFromCloudinary).toHaveBeenCalledWith("venues/b");
    expect(error).toBe(failure);
  });

  test("deletes the photos already uploaded when a later upload fails", async () => {
    cloud.uploadToCloudinary.mockResolvedValueOnce({ public_id: "venues/a" }).mockRejectedValueOnce(new Error("cloud down"));

    const { error } = await call(venues.createVenue, { body, files });

    expect(cloud.deleteFromCloudinary).toHaveBeenCalledTimes(1);
    expect(cloud.deleteFromCloudinary).toHaveBeenCalledWith("venues/a");
    expect(error.message).toBe("cloud down");
    expect(Venue.create).not.toHaveBeenCalled();
  });
});

describe("getAllVenues", () => {
  test("lists approved, active venues as rows with cover image and rating", async () => {
    Venue.all.mockResolvedValueOnce([venue(), venue({ id: 2, name: "Padel Club", photos: [], rating: null, reviewsCount: 0 })]);

    const { status, body } = await call(venues.getAllVenues, { user: undefined });

    expect(Venue.where).toHaveBeenCalledWith({ status: "approved", isActive: true });
    expect(status).toBe(200);
    expect(body.data.results).toBe(2);
    const [first] = body.data.data.venues;
    expect(first).toMatchObject({ id: 1, imageUrl: "https://cdn/1.jpg", rating: 4.5, reviewsCount: 2 });
    expect(first).not.toHaveProperty("photos");
    expect(body.data.data.venues[1]).toMatchObject({ id: 2, imageUrl: null, rating: null, reviewsCount: 0 });
    expect(body.meta).toEqual({ page: 1, limit: 10, total: 2, totalPages: 1 });
  });

  test("asks the database for one page, newest first, with only the cover photo", async () => {
    await call(venues.getAllVenues, { user: undefined });

    expect(ops(Venue, "orderBy").map((op) => op.path)).toEqual(["createdAt.desc", "id.desc"]);
    expect(Venue.limit).toHaveBeenCalledWith(10);
    expect(Venue.offset).toHaveBeenCalledWith(0);
    expect(Venue.include).toHaveBeenCalledWith("photos", expect.any(Function));
    expect(Venue.include).not.toHaveBeenCalledWith("reviews", expect.anything());
  });

  test("passes filters, search and sort from the query to the database", async () => {
    await call(venues.getAllVenues, {
      query: { sportCategory: "Football", "hourlyPrice[gte]": "300", search: "giza", sort: "-rating" },
    });

    const where = ops(Venue, "where");
    expect(where).toContainEqual({ path: "sportCategory.in", args: [["football"]] });
    expect(where).toContainEqual({ path: "hourlyPrice.gte", args: [300] });
    const search = ops(Venue, "where.fns").find((op) => op.path === "raw");
    expect(search.args[0].join("?")).toBe("(? ILIKE ? OR ? ILIKE ? OR ? ILIKE ? OR ? ILIKE ?)");
    expect(search.args).toContain("%giza%");
    expect(ops(Venue, "orderBy")[0]).toEqual({ path: "rating.desc", args: [{ nulls: "last" }] });
  });

  test("returns an empty page without a query when a filter can match nothing", async () => {
    const { body } = await call(venues.getAllVenues, { query: { sportCategory: "cricket" } });

    expect(Venue.all).not.toHaveBeenCalled();
    expect(body.data.data.venues).toEqual([]);
    expect(body.meta).toEqual({ page: 1, limit: 10, total: 0, totalPages: 0 });
  });
});

describe("getVenue", () => {
  test("400s for a non-numeric id", async () => {
    expect((await call(venues.getVenue, { params: { id: "abc" } })).error).toMatchObject({ statusCode: 400 });
  });

  test("404s for an unknown venue", async () => {
    // The error carries the locale key; its message is the English text.
    expect((await call(venues.getVenue, { params: { id: "1" } })).error).toMatchObject({
      statusCode: 404,
      key: "venue.notFoundById",
      message: "No venue found with that ID",
    });
  });

  test("shows a public venue to anyone, with its rating", async () => {
    Venue.first.mockResolvedValueOnce(venue());

    const { body } = await call(venues.getVenue, { params: { id: "1" }, user: undefined });

    expect(body.data.data.venue).toMatchObject({ id: 1, rating: 4.5, reviewsCount: 2, photos: [{ id: 1, imageUrl: "https://cdn/1.jpg" }] });
    expect(Venue.include).not.toHaveBeenCalledWith("reviews", expect.anything());
  });

  test.each([
    ["a visitor", undefined],
    ["another owner", { id: 99, role: "OWNER" }],
  ])("hides a pending venue from %s", async (_, user) => {
    Venue.first.mockResolvedValueOnce(venue({ status: "pending" }));

    expect((await call(venues.getVenue, { params: { id: "1" }, user })).error).toMatchObject({ statusCode: 404 });
  });

  test.each([
    ["its owner", OWNER],
    ["an admin", ADMIN],
  ])("shows a paused venue to %s", async (_, user) => {
    Venue.first.mockResolvedValueOnce(venue({ isActive: false }));

    const { status } = await call(venues.getVenue, { params: { id: "1" }, user });

    expect(status).toBe(200);
  });
});

describe("getMyVenues", () => {
  test("lists the owner's venues and can filter by status", async () => {
    Venue.all.mockResolvedValue([venue(), venue({ id: 2, status: "pending" })]);

    const all = await call(venues.getMyVenues);
    await call(venues.getMyVenues, { query: { status: "pending", isActive: "false" } });

    expect(Venue.where).toHaveBeenCalledWith({ ownerId: 7 });
    expect(all.body.data.results).toBe(2);
    expect(ops(Venue, "where")).toEqual(
      expect.arrayContaining([
        { path: "status.in", args: [["pending"]] },
        { path: "isActive.eq", args: [false] },
      ]),
    );
  });
});

describe("getAllVenuesAdmin", () => {
  test("lists every venue and can filter by owner", async () => {
    Venue.all.mockResolvedValue([venue({ id: 2, ownerId: 8 })]);

    const { body } = await call(venues.getAllVenuesAdmin, { user: ADMIN, query: { ownerId: "8" } });

    expect(Venue.where).toHaveBeenCalledWith({});
    expect(ops(Venue, "where")).toContainEqual({ path: "ownerId.eq", args: [8] });
    expect(body.data.data.venues.map((v) => v.id)).toEqual([2]);
  });
});

describe.each([
  ["pauseVenue", false, "Venue paused"],
  ["resumeVenue", true, "Venue resumed"],
])("%s", (handler, isActive, message) => {
  test("400s for a non-numeric id", async () => {
    await expect(call(venues[handler], { params: { id: "x" } })).rejects.toMatchObject({
      statusCode: 400,
      message: "Venue ID is required",
    });
  });

  test("404s for an unknown venue", async () => {
    await expect(call(venues[handler], { params: { id: "1" } })).rejects.toMatchObject({ statusCode: 404 });
  });

  test("403s for another owner's venue", async () => {
    Venue.first.mockResolvedValueOnce(venue({ ownerId: 99 }));

    await expect(call(venues[handler], { params: { id: "1" } })).rejects.toMatchObject({
      statusCode: 403,
      message: "You are not authorized to perform this action",
    });
  });

  test.each([
    ["its owner", OWNER],
    ["an admin", ADMIN],
  ])(`sets isActive to ${isActive} for %s`, async (_, user) => {
    Venue.first.mockResolvedValueOnce(venue({ ownerId: 7 }));
    Venue.update.mockResolvedValueOnce(venue({ isActive }));

    const { status, body } = await call(venues[handler], { params: { id: "1" }, user });

    expect(Venue.update).toHaveBeenCalledWith({ isActive });
    expect(status).toBe(200);
    expect(body.message).toBe(message);
  });
});

describe("deleteVenue", () => {
  test("deletes the owner's venue", async () => {
    Venue.first.mockResolvedValueOnce(venue());

    const { res } = await call(venues.deleteVenue, { params: { id: "1" } });

    expect(Venue.delete).toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(204);
  });

  test("refuses another owner's venue", async () => {
    Venue.first.mockResolvedValueOnce(venue({ ownerId: 99 }));

    await expect(call(venues.deleteVenue, { params: { id: "1" } })).rejects.toMatchObject({ statusCode: 403 });
    expect(Venue.delete).not.toHaveBeenCalled();
  });
});

describe("approveVenue", () => {
  test("400s for a non-numeric id", async () => {
    expect((await call(venues.approveVenue, { params: { id: "x" }, user: ADMIN })).error).toMatchObject({ statusCode: 400 });
  });

  test("404s when no venue was updated", async () => {
    Venue.update.mockResolvedValueOnce(null);

    expect((await call(venues.approveVenue, { params: { id: "1" }, user: ADMIN })).error).toMatchObject({
      statusCode: 404,
    });
  });

  test("approves and clears the rejection reason", async () => {
    Venue.update.mockResolvedValueOnce(venue());

    const { body } = await call(venues.approveVenue, { params: { id: "1" }, user: ADMIN });

    expect(Venue.whereUnique).toHaveBeenCalledWith({ id: 1 });
    expect(Venue.update).toHaveBeenCalledWith({ status: "approved", rejectionReason: null });
    expect(body.message).toBe("Venue approved");
  });
});

describe("rejectVenue", () => {
  test("400s for a non-numeric id", async () => {
    expect((await call(venues.rejectVenue, { params: { id: "x" }, user: ADMIN })).error).toMatchObject({ statusCode: 400 });
  });

  test("404s when no venue was updated", async () => {
    Venue.update.mockResolvedValueOnce(null);

    expect(
      (await call(venues.rejectVenue, { params: { id: "1" }, body: { rejectionReason: "Bad photos" }, user: ADMIN })).error,
    ).toMatchObject({ statusCode: 404 });
  });

  test("rejects with the reason", async () => {
    const { body } = await call(venues.rejectVenue, {
      params: { id: "1" },
      body: { rejectionReason: "Bad photos" },
      user: ADMIN,
    });

    expect(Venue.update).toHaveBeenCalledWith({ status: "rejected", rejectionReason: "Bad photos" });
    expect(body).toMatchObject({ message: "Venue rejected", data: null });
  });
});
