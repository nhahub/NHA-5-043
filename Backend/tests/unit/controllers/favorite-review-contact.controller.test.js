jest.mock("../../../src/prismaClient", () => require("../../helpers/mockDb").db);
jest.mock("../../../src/utils/sendEmail", () => ({
  sendEmail: jest.fn(),
  sendContactNotification: jest.fn(() => Promise.resolve(null)),
}));

const { db, resetDb, ops, rawCalls } = require("../../helpers/mockDb");
const { mockReq, mockRes, sent } = require("../../helpers/http");
const { freezeTime } = require("../../helpers/time");
const { sendContactNotification } = require("../../../src/utils/sendEmail");
const favorites = require("../../../src/controllers/favorite.controller");
const reviews = require("../../../src/controllers/review.controller");
const contact = require("../../../src/controllers/contact.controller");

const { Venue, Favorite, Booking, Review, ContactMessage } = db.orm.public;

beforeEach(() => {
  resetDb();
  freezeTime("2026-12-15T10:00:00Z");
});

async function call(handler, reqParts) {
  const res = mockRes();
  await handler(mockReq({ user: { id: 5, role: "PLAYER" }, ...reqParts }), res, jest.fn());
  return { ...sent(res), res };
}

const venue = (overrides = {}) => ({
  id: 1,
  name: "Cairo Arena",
  sportCategory: "football",
  city: "Cairo",
  neighborhood: "Nasr City",
  hourlyPrice: 300,
  status: "approved",
  isActive: true,
  openingTime: "08:00",
  photos: [{ imageUrl: "https://cdn/1.jpg" }],
  rating: 4.5,
  reviewsCount: 2,
  ...overrides,
});

describe("favorite controller", () => {
  describe("getMyFavorites", () => {
    const favoritesList = [
      { createdAt: "2026-12-10T00:00:00Z", venue: venue() },
      { createdAt: "2026-12-12T00:00:00Z", venue: venue({ id: 2, name: "Padel Club", sportCategory: "padel", photos: [], rating: null, reviewsCount: 0 }) },
      { createdAt: "2026-12-11T00:00:00Z", venue: venue({ id: 3, name: "Paused", isActive: false }) },
      { createdAt: "2026-12-13T00:00:00Z", venue: venue({ id: 4, name: "Pending", status: "pending" }) },
    ];

    test("lists only visible venues as cards, newest favorite first, with counts", async () => {
      Favorite.all.mockResolvedValueOnce(favoritesList);

      const { status, body } = await call(favorites.getMyFavorites);

      expect(Favorite.where).toHaveBeenCalledWith({ userId: 5 });
      expect(status).toBe(200);
      expect(body.data.counts).toEqual({ all: 2, football: 1, padel: 1 });
      expect(body.data.favorites).toEqual([
        {
          id: 2,
          name: "Padel Club",
          sportCategory: "padel",
          city: "Cairo",
          neighborhood: "Nasr City",
          hourlyPrice: 300,
          imageUrl: null,
          rating: null,
          reviewsCount: 0,
          isFavorite: true,
          favoritedAt: "2026-12-12T00:00:00Z",
        },
        expect.objectContaining({ id: 1, imageUrl: "https://cdn/1.jpg", rating: 4.5, reviewsCount: 2 }),
      ]);
      expect(body.meta).toEqual({ page: 1, limit: 10, total: 2, totalPages: 1 });
    });

    test("filters by sport", async () => {
      Favorite.all.mockResolvedValueOnce(favoritesList);

      const { body } = await call(favorites.getMyFavorites, { query: { sport: "football" } });

      expect(body.data.favorites.map((f) => f.id)).toEqual([1]);
      expect(body.data.counts.all).toBe(2);
    });
  });

  describe("addFavorite", () => {
    const req = { params: { venueId: "1" } };

    test.each([
      ["missing", null],
      ["paused", venue({ isActive: false })],
      ["not approved", venue({ status: "rejected" })],
    ])("404s for a %s venue", async (_, found) => {
      Venue.first.mockResolvedValueOnce(found);

      await expect(call(favorites.addFavorite, req)).rejects.toMatchObject({ statusCode: 404, message: "Venue not found" });
      expect(Favorite.create).not.toHaveBeenCalled();
    });

    test("adds the venue", async () => {
      Venue.first.mockResolvedValueOnce(venue());

      const { status, body } = await call(favorites.addFavorite, req);

      expect(Favorite.create).toHaveBeenCalledWith({ userId: 5, venueId: 1 });
      expect(status).toBe(201);
      expect(body.data).toEqual({ venueId: 1, isFavorite: true });
    });

    test("409s when it is already a favorite", async () => {
      Venue.first.mockResolvedValueOnce(venue());
      Favorite.create.mockRejectedValueOnce({ cause: { sqlState: "23505" } });

      await expect(call(favorites.addFavorite, req)).rejects.toMatchObject({
        statusCode: 409,
        message: "Venue is already in your favorites",
      });
    });

    test("passes other database errors on", async () => {
      Venue.first.mockResolvedValueOnce(venue());
      Favorite.create.mockRejectedValueOnce(new Error("db down"));

      await expect(call(favorites.addFavorite, req)).rejects.toThrow("db down");
    });
  });

  describe("removeFavorite", () => {
    test("404s when the venue is not a favorite", async () => {
      await expect(call(favorites.removeFavorite, { params: { venueId: "1" } })).rejects.toMatchObject({
        statusCode: 404,
        message: "Venue is not in your favorites",
      });
    });

    test("removes the favorite", async () => {
      Favorite.first.mockResolvedValueOnce({ id: 77 });

      const { status, body } = await call(favorites.removeFavorite, { params: { venueId: "1" } });

      expect(Favorite.where).toHaveBeenCalledWith({ userId: 5, venueId: 1 });
      expect(Favorite.whereUnique).toHaveBeenCalledWith({ id: 77 });
      expect(Favorite.delete).toHaveBeenCalled();
      expect(status).toBe(200);
      expect(body.data).toEqual({ venueId: 1, isFavorite: false });
    });
  });
});

describe("review controller", () => {
  describe("getVenueReviews", () => {
    test("404s for an unknown venue", async () => {
      await expect(call(reviews.getVenueReviews, { params: { venueId: "1" } })).rejects.toMatchObject({
        statusCode: 404,
      });
    });

    test("lists one page of reviews, newest first, with the venue's saved rating", async () => {
      Venue.first.mockResolvedValueOnce(venue({ rating: 4, reviewsCount: 2 }));
      Review.all.mockResolvedValueOnce([
        { id: 2, rating: 3, comment: null, createdAt: "2026-12-05", user: { id: 6, name: "Ali" } },
        { id: 1, rating: 5, comment: "Great", createdAt: "2026-12-01", user: { id: 5, name: "Omar" } },
      ]);

      const { body } = await call(reviews.getVenueReviews, { params: { venueId: "1" } });

      expect(Review.where).toHaveBeenCalledWith({ venueId: 1 });
      expect(ops(Review, "orderBy").map((op) => op.path)).toEqual(["createdAt.desc", "id.desc"]);
      expect(Review.limit).toHaveBeenCalledWith(10);
      expect(body.data.rating).toBe(4);
      expect(body.data.reviewsCount).toBe(2);
      expect(body.data.reviews).toEqual([
        { id: 2, rating: 3, comment: null, createdAt: "2026-12-05", user: { id: 6, name: "Ali" } },
        { id: 1, rating: 5, comment: "Great", createdAt: "2026-12-01", user: { id: 5, name: "Omar" } },
      ]);
      expect(body.meta.total).toBe(2);
    });

    test("filters by rating in the database", async () => {
      Venue.first.mockResolvedValueOnce(venue());

      await call(reviews.getVenueReviews, { params: { venueId: "1" }, query: { rating: "5" } });

      expect(ops(Review, "where")).toContainEqual({ path: "rating.eq", args: [5] });
    });

    test("404s for a venue id that is not a number", async () => {
      await expect(call(reviews.getVenueReviews, { params: { venueId: "abc" } })).rejects.toMatchObject({
        statusCode: 404,
      });
      expect(Venue.first).not.toHaveBeenCalled();
    });
  });

  describe("addReview", () => {
    const req = { params: { venueId: "1" }, body: { rating: 4, comment: "Nice" } };
    const playedBooking = { date: new Date("2026-12-10T00:00:00Z"), startTime: "18:00", endTime: "19:00" };

    test("404s for an unknown venue", async () => {
      await expect(call(reviews.addReview, req)).rejects.toMatchObject({ statusCode: 404 });
    });

    test("403s when the player has not played there yet", async () => {
      Venue.first.mockResolvedValueOnce(venue());
      Booking.all.mockResolvedValueOnce([{ date: new Date("2026-12-20T00:00:00Z"), startTime: "18:00", endTime: "19:00" }]);

      await expect(call(reviews.addReview, req)).rejects.toMatchObject({
        statusCode: 403,
        message: "You can only review a venue after playing there",
      });
      expect(Booking.where).toHaveBeenCalledWith({ playerId: 5, venueId: 1, status: "confirmed" });
    });

    test("adds a new review after a played game", async () => {
      Venue.first.mockResolvedValueOnce(venue());
      Booking.all.mockResolvedValueOnce([playedBooking]);

      const { status, body } = await call(reviews.addReview, req);

      expect(Review.create).toHaveBeenCalledWith({ rating: 4, comment: "Nice", userId: 5, venueId: 1 });
      expect(rawCalls()).toEqual([expect.objectContaining({ values: [1, 1, 1] })]);
      expect(rawCalls()[0].sql).toMatch(/^UPDATE "Venue" SET "rating" = \(SELECT ROUND\(AVG/);
      expect(status).toBe(201);
      expect(body.message).toBe("review added");
    });

    test("updates the player's existing review and stores an empty comment as null", async () => {
      Venue.first.mockResolvedValueOnce(venue());
      Booking.all.mockResolvedValueOnce([playedBooking]);
      Review.first.mockResolvedValueOnce({ id: 9 });

      const { status, body } = await call(reviews.addReview, { ...req, body: { rating: 2, comment: "" } });

      expect(Review.whereUnique).toHaveBeenCalledWith({ id: 9 });
      expect(Review.update).toHaveBeenCalledWith({ rating: 2, comment: null });
      expect(Review.create).not.toHaveBeenCalled();
      expect(rawCalls()).toHaveLength(1);
      expect(status).toBe(200);
      expect(body.message).toBe("review updated");
    });
  });

  describe("deleteReview", () => {
    test("404s when the player has no review", async () => {
      await expect(call(reviews.deleteReview, { params: { venueId: "1" } })).rejects.toMatchObject({
        statusCode: 404,
        message: "You have not reviewed this venue",
      });
    });

    test("deletes the player's review", async () => {
      Review.first.mockResolvedValueOnce({ id: 9 });

      const { body } = await call(reviews.deleteReview, { params: { venueId: "1" } });

      expect(Review.where).toHaveBeenCalledWith({ userId: 5, venueId: 1 });
      expect(Review.delete).toHaveBeenCalled();
      expect(rawCalls()).toEqual([expect.objectContaining({ values: [1, 1, 1] })]);
      expect(body).toMatchObject({ message: "review deleted", data: { venueId: 1 } });
    });
  });
});

describe("contact controller", () => {
  describe("sendMessage", () => {
    test("saves the message, emails support and answers 201", async () => {
      ContactMessage.create.mockImplementationOnce(async (data) => ({ id: 3, createdAt: "2026-12-15T10:00:00Z", ...data }));

      const { status, body } = await call(contact.sendMessage, {
        body: { name: "Ali", phone: "01012345678", email: "", message: "I want to list my stadium" },
      });

      expect(ContactMessage.create).toHaveBeenCalledWith({
        name: "Ali",
        phone: "01012345678",
        email: null,
        message: "I want to list my stadium",
      });
      expect(sendContactNotification).toHaveBeenCalledWith(expect.objectContaining({ id: 3 }));
      expect(status).toBe(201);
      expect(body.data).toEqual({ message: { id: 3, createdAt: "2026-12-15T10:00:00Z" } });
    });

    test("still succeeds when the notification email fails", async () => {
      sendContactNotification.mockRejectedValueOnce(new Error("Resend down"));

      const { status } = await call(contact.sendMessage, {
        body: { name: "Ali", phone: "01012345678", email: "ali@example.com", message: "Hello there team" },
      });
      await new Promise(setImmediate);

      expect(status).toBe(201);
      expect(console.error).toHaveBeenCalledWith("Contact notification email failed:", "Resend down");
    });
  });

  describe("listMessages", () => {
    const messages = [
      { id: 1, name: "Ali", phone: "010", email: null, message: "Hi", status: "new", userId: null, user: null, createdAt: "2026-12-01" },
      {
        id: 2,
        name: "Mona",
        phone: "011",
        email: "mona@example.com",
        message: "Refund",
        status: "read",
        userId: 4,
        user: { id: 4, name: "Mona", role: "PLAYER", email: "secret" },
        createdAt: "2026-12-03",
      },
      { id: 3, name: "Sara", phone: "012", email: null, message: "Bug", status: "resolved", userId: null, user: null, createdAt: "2026-12-02" },
    ];

    test("lists every message newest first, with counts per status", async () => {
      ContactMessage.all.mockResolvedValueOnce(messages);

      const { body } = await call(contact.listMessages);

      expect(body.data.counts).toEqual({ all: 3, new: 1, read: 1, resolved: 1 });
      expect(body.data.messages.map((m) => m.id)).toEqual([2, 3, 1]);
      expect(body.data.messages[0].sentBy).toEqual({ id: 4, name: "Mona", role: "PLAYER" });
      expect(body.data.messages[1].sentBy).toBeNull();
    });

    test("filters by status and searches", async () => {
      ContactMessage.all.mockResolvedValue(messages);

      expect((await call(contact.listMessages, { query: { status: "new" } })).body.data.messages.map((m) => m.id)).toEqual([1]);
      expect((await call(contact.listMessages, { query: { search: "refund" } })).body.data.messages.map((m) => m.id)).toEqual([2]);
    });
  });

  describe("updateMessageStatus", () => {
    test("404s for an unknown message", async () => {
      await expect(
        call(contact.updateMessageStatus, { params: { id: "1" }, body: { status: "read" } }),
      ).rejects.toMatchObject({ statusCode: 404, message: "Message not found" });
    });

    test("updates the status", async () => {
      ContactMessage.first.mockResolvedValueOnce({ id: 1, status: "new" });
      ContactMessage.update.mockResolvedValueOnce({ id: 1, status: "resolved" });

      const { body } = await call(contact.updateMessageStatus, { params: { id: "1" }, body: { status: "resolved" } });

      expect(ContactMessage.update).toHaveBeenCalledWith({ status: "resolved" });
      expect(body).toMatchObject({ message: "message marked resolved", data: { message: { id: 1, status: "resolved" } } });
    });
  });

  describe("deleteMessage", () => {
    test("404s for an unknown message", async () => {
      await expect(call(contact.deleteMessage, { params: { id: "1" } })).rejects.toMatchObject({ statusCode: 404 });
    });

    test("deletes the message", async () => {
      ContactMessage.first.mockResolvedValueOnce({ id: 1 });

      const { res } = await call(contact.deleteMessage, { params: { id: "1" } });

      expect(ContactMessage.whereUnique).toHaveBeenLastCalledWith({ id: 1 });
      expect(ContactMessage.delete).toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(204);
    });
  });
});
