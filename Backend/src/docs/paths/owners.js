const {
  META,
  ok,
  fail,
  authErrors,
  bearer,
  pathId,
  q,
  pageParams,
  sortParam,
  listQueryErrors,
  jsonBody,
  multipartBody,
} = require("../helpers");
const ex = require("../examples");
const venues = require("./venues");
const bookings = require("./bookings");

const tags = ["Owner dashboard"];
const auth = authErrors();
const venueId = pathId("id", "Venue id");
const venueNotFound = fail("Not found / not your stadium", "Venue not found");

const withOwnerIdMessage = (op) => ({
  ...op,
  responses: { ...op.responses, 400: fail("Bad id", "Invalid venue id") },
});

const statusTab = (values) =>
  q("status", "The tab", { type: "string", enum: values });

const fromTo = [
  q("from", "First game day, YYYY-MM-DD (default: first day of this month)", { type: "string", format: "date" }),
  q("to", "Last game day, YYYY-MM-DD (default: last day of this month)", { type: "string", format: "date" }),
];

module.exports = {
  "/owners/overview": {
    get: {
      tags,
      summary: "Overview page",
      security: bearer,
      responses: {
        200: ok("Cards, weekly chart, today and next games", "overview fetched", {
          cards: {
            earningsThisMonth: { month: "2026-12", currency: "EGP", total: 18400, changePercent: 12.5 },
            bookingsThisMonth: { total: 31, newLast7Days: 9 },
            stadiums: { active: 2, total: 3 },
            occupancyRate: 18,
          },
          earningsThisWeek: {
            currency: "EGP",
            total: 4200,
            daily: { "2026-11-28": 600, "2026-11-29": 0, "2026-11-30": 1200, "2026-12-01": 600, "2026-12-02": 0, "2026-12-03": 1200, "2026-12-04": 600 },
          },
          todayAtAGlance: { gamesToday: 3, checkInsRemaining: 2, bookingsToReview: 4 },
          latestBooking: ex.ownerBookingRow,
          nextGames: [{ ...ex.ownerBookingRow, status: "upcoming" }],
        }),
        ...auth,
      },
    },
  },

  "/owners/bookings": {
    get: {
      tags,
      summary: "Bookings page",
      security: bearer,
      parameters: [
        statusTab(["all", "pending", "upcoming", "completed", "cancelled", "rejected"]),
        q("venueId", "Only one stadium", { type: "integer" }),
        ...fromTo,
        q("search", "Booking id (#12), player name, phone or stadium name", { type: "string" }),
        q("totalPrice[gte]", "Min price", { type: "number" }),
        sortParam(["date", "totalPrice", "createdAt"], "-date"),
        ...pageParams,
      ],
      responses: {
        200: ok("Bookings table", "bookings fetched", {
          from: "2026-12-01",
          to: "2026-12-31",
          venues: [{ id: 3, name: "Greenfield Arena" }],
          counts: { all: 31, pending: 4, upcoming: 10, completed: 15, cancelled: 1, rejected: 1 },
          bookings: [ex.ownerBookingRow],
        }, META),
        400: fail("Bad query", {
          status: "status must be all, pending, upcoming, completed, cancelled or rejected",
          from: "from must be YYYY-MM-DD",
          limit: "limit must be a number between 1 and 100",
          ...listQueryErrors(["date", "totalPrice", "createdAt"]),
        }),
        ...auth,
      },
    },
  },

  "/owners/bookings/{id}": {
    get: bookings.ops.bookingDetails(tags, "A booking of one of my stadiums."),
  },

  "/owners/bookings/{id}/status": { patch: bookings.ops.updateStatus(tags) },

  "/owners/availability": {
    get: {
      tags,
      summary: "Availability page (one week of slots)",
      description: "Each slot is available | pending | booked | blocked | past.",
      security: bearer,
      parameters: [
        { name: "venueId", in: "query", required: true, schema: { type: "integer", minimum: 1 }, example: 3 },
        q("from", "First day, YYYY-MM-DD (default: today)", { type: "string", format: "date" }),
      ],
      responses: {
        200: ok("A week of slots", "availability fetched", {
          venue: { id: 3, name: "Greenfield Arena", openingTime: "16:00", closingTime: "02:00", bookingDuration: 60, hourlyPrice: 600 },
          from: "2026-12-07",
          to: "2026-12-13",
          counts: { available: 60, pending: 2, booked: 4, blocked: 2, past: 2 },
          days: [
            {
              date: "2026-12-07",
              dayName: "Mon",
              slots: [
                { startTime: "16:00", endTime: "17:00", price: 600, status: "booked", booking: { id: 41, playerName: "Omar Gamal" }, block: null },
                { startTime: "17:00", endTime: "18:00", price: 600, status: "blocked", booking: null, block: { id: 9, reason: "Maintenance" } },
                { startTime: "18:00", endTime: "19:00", price: 600, status: "available", booking: null, block: null },
              ],
            },
          ],
        }),
        400: fail("Validation error", {
          missing: "venueId is required",
          venueId: "venueId must be a number",
          from: "from must be YYYY-MM-DD",
        }),
        ...auth,
        404: venueNotFound,
      },
    },
  },

  "/owners/venues/{id}/blocks": {
    post: {
      tags,
      summary: "Block a time range (maintenance, private event...)",
      security: bearer,
      parameters: [venueId],
      requestBody: jsonBody(
        {
          type: "object",
          required: ["date", "startTime", "endTime", "reason"],
          properties: {
            date: { type: "string", format: "date" },
            startTime: { type: "string", example: "18:00" },
            endTime: { type: "string", example: "20:00" },
            reason: { type: "string", minLength: 2, maxLength: 200 },
          },
        },
        { date: "2026-12-10", startTime: "18:00", endTime: "20:00", reason: "Maintenance" },
      ),
      responses: {
        201: ok("Blocked", "time blocked", { block: ex.block }),
        400: fail("Validation error", {
          badId: "Invalid venue id",
          past: "date can't be in the past",
          time: "startTime must be HH:mm, e.g. 18:00",
          same: "endTime must differ from startTime",
          reason: "reason is required",
        }),
        ...auth,
        404: venueNotFound,
        409: fail("A booking is inside this range", "Booking #41 (18:00) is inside this time. Pick another time to block."),
      },
    },
  },

  "/owners/blocks/{id}": {
    delete: {
      tags,
      summary: "Remove a block",
      security: bearer,
      parameters: [pathId("id", "Block id")],
      responses: {
        200: ok("Removed", "block removed", null),
        400: fail("Bad id", "Invalid block id"),
        ...auth,
        404: fail("Not found / not your stadium", "Block not found"),
      },
    },
  },

  "/owners/earnings": {
    get: {
      tags,
      summary: "Earnings page",
      description: "Cards, a daily chart and the InstaPay receipts table of one month.",
      security: bearer,
      parameters: [
        q("month", "YYYY-MM (default: this month)", { type: "string", pattern: "^\\d{4}-(0[1-9]|1[0-2])$" }, { example: "2026-12" }),
        q("status", "Receipt status", { type: "string", enum: ["pending", "upcoming", "completed", "cancelled", "rejected"] }),
        q("stadium", "Stadium name contains", { type: "string" }),
        q("amount[gte]", "Min deposit", { type: "number" }),
        q("search", "Name, email or phone", { type: "string" }),
        sortParam(["paidAt", "amount", "gameDate"], "-paidAt"),
        ...pageParams,
      ],
      responses: {
        200: ok("Earnings", "earnings fetched", {
          month: "2026-12",
          summary: {
            currency: "EGP",
            grossEarnings: 18400,
            receivedViaInstapay: 3680,
            toCollectAtVenue: 14720,
            pendingReceipts: { count: 4, amount: 480 },
            changePercent: 12.5,
          },
          daily: { "2026-12-01": 600, "2026-12-02": 0, "...": 0 },
          instapayAccounts: [{ venueId: 3, venueName: "Greenfield Arena", instapayAddress: "greenfield@instapay" }],
          transactions: [
            {
              bookingId: 41,
              paidAt: "2026-12-04T10:15:00.000Z",
              gameDate: "2026-12-12",
              stadium: "Greenfield Arena",
              amount: 120,
              fullName: "Omar Gamal",
              email: "omar@example.com",
              phone: "01012345678",
              receiptUrl: ex.booking.receiptUrl,
              status: "pending",
            },
          ],
        }, META),
        400: fail("Bad query", {
          month: "month must be YYYY-MM, e.g. 2026-12",
          ...listQueryErrors(["paidAt", "amount", "gameDate"]),
        }),
        ...auth,
      },
    },
  },

  "/owners/venues": {
    get: {
      tags,
      summary: "Stadium listings page",
      security: bearer,
      parameters: [
        statusTab(["all", "active", "pending", "paused", "rejected"]),
        q("search", "Name, city or neighborhood", { type: "string" }),
        q("sportCategory", "Sport", { type: "string" }),
        q("city", "City contains", { type: "string" }),
        q("hourlyPrice[lte]", "Max price", { type: "number" }),
        sortParam(["name", "hourlyPrice", "rating", "bookingsThisMonth", "createdAt"], "-createdAt"),
        ...pageParams,
      ],
      responses: {
        200: ok("Stadium cards", "venues fetched", {
          counts: { all: 3, active: 2, pending: 1, paused: 0, rejected: 0 },
          venues: [
            {
              id: 3,
              name: "Greenfield Arena",
              sportCategory: "football",
              pitchSize: "five_a_side",
              city: "Cairo",
              neighborhood: "Nasr City",
              coverImage: ex.photo.imageUrl,
              rating: 4.8,
              reviewsCount: 124,
              bookingsThisMonth: 31,
              hourlyPrice: 600,
              status: "active",
              rejectionReason: null,
              createdAt: "2026-11-20T14:35:00.000Z",
            },
          ],
        }, META),
        400: fail("Bad query", {
          status: "status must be all, active, pending, paused or rejected",
          ...listQueryErrors(["name", "hourlyPrice", "rating", "bookingsThisMonth", "createdAt"]),
        }),
        ...auth,
      },
    },
    post: venues.ops.createVenue(tags),
  },

  "/owners/venues/{id}": {
    get: {
      tags,
      summary: "One of my stadiums (fills the edit form)",
      security: bearer,
      parameters: [venueId],
      responses: {
        200: ok("The stadium", "venue fetched", {
          venue: { ...ex.venue, photos: [ex.photo], status: "active" },
        }),
        400: fail("Bad id", "Invalid venue id"),
        ...auth,
        404: venueNotFound,
      },
    },
    patch: {
      tags,
      summary: "Edit a stadium",
      description:
        "JSON. Send only what changed. Changing the address of an approved stadium (or editing a rejected one) sends it back to `pending`.",
      security: bearer,
      parameters: [venueId],
      requestBody: jsonBody(
        {
          type: "object",
          properties: Object.fromEntries(
            Object.entries(venues.ops.venueFormSchema.properties).filter(([key]) => key !== "images"),
          ),
        },
        { hourlyPrice: 650, closingTime: "01:00" },
      ),
      responses: {
        200: ok("Updated (message is \"venue updated and sent for review\" when it goes back to pending)", "venue updated", {
          venue: { ...ex.venue, hourlyPrice: 650, closingTime: "01:00", photos: [ex.photo], status: "active" },
        }),
        400: fail("Validation error", {
          badId: "Invalid venue ID",
          empty: "Send at least one field to update",
          hours: "Closing time must differ from opening time",
          price: "Hourly price must be a whole number between 1 and 100000",
        }),
        ...auth,
        404: venueNotFound,
        409: fail("Upcoming bookings don't fit the new hours", "2 upcoming booking(s) don't fit the new hours. Cancel them first."),
      },
    },
    delete: withOwnerIdMessage(venues.ops.deleteVenue(tags)),
  },

  "/owners/venues/{id}/pause": { patch: withOwnerIdMessage(venues.ops.pauseVenue(tags)) },
  "/owners/venues/{id}/resume": { patch: withOwnerIdMessage(venues.ops.resumeVenue(tags)) },

  "/owners/venues/{id}/photos": {
    post: {
      tags,
      summary: "Add photos (max 10 per stadium)",
      description: "form-data, field `images`, up to 10 files (JPEG, PNG or WebP, max 5 MB each).",
      security: bearer,
      parameters: [venueId],
      requestBody: multipartBody({
        type: "object",
        required: ["images"],
        properties: { images: { type: "array", items: { type: "string", format: "binary" }, maxItems: 10 } },
      }),
      responses: {
        201: ok("Added", "photos added", { photos: [ex.photo, { id: 8, imageUrl: ex.photo.imageUrl }] }),
        400: fail("Bad files", {
          missing: "Send at least one photo in the images field",
          tooMany: "A stadium can have 10 photos. You can add 3 more.",
          tooManyFiles: "Unexpected file field",
          type: "Only JPEG, PNG, and WebP images are allowed",
        }),
        ...auth,
        404: venueNotFound,
        413: fail("A photo is bigger than 5 MB", "File too large"),
      },
    },
  },

  "/owners/venues/{id}/photos/{photoId}": {
    delete: {
      tags,
      summary: "Delete a photo",
      security: bearer,
      parameters: [venueId, pathId("photoId", "Photo id")],
      responses: {
        200: ok("Deleted", "photo deleted", null),
        400: fail("Bad request", {
          badId: "Invalid photo id",
          lastPhoto: "A stadium needs at least one photo",
        }),
        ...auth,
        404: fail("Not found", { venue: "Venue not found", photo: "Photo not found" }),
      },
    },
  },
};
