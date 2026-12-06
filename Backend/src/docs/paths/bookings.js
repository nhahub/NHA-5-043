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

const tags = ["Bookings"];

const dateQuery = (required = true) => ({
  name: "date",
  in: "query",
  required,
  description: "YYYY-MM-DD",
  schema: { type: "string", format: "date" },
  example: "2026-12-12",
});

const slotErrors409 = {
  blocked: "This time is not available",
  booked: "This slot is already booked",
};

const slotErrors400 = {
  badTime: "Invalid time. Venue is open 16:00 - 02:00",
  past: "This time has already passed",
};

const bookingDetails = (opTags, who, { withRole = true } = {}) => ({
  tags: opTags,
  summary: "Booking details",
  description: `${who} Anyone else gets 404 (so ids can't be guessed).`,
  security: bearer,
  parameters: [pathId("id", "Booking id")],
  responses: {
    200: ok("The booking", "booking fetched", {
      booking: {
        ...ex.booking,
        ...ex.historyRow,
        venue: { ...ex.venueSummary, streetAddress: "12 Abbas El Akkad St", contactPhone: "01098765432" },
      },
    }),
    400: fail("Bad id", "Invalid id"),
    ...authErrors({ withRole }),
    404: fail("Not found / not yours", "Booking not found"),
  },
});

const updateStatus = (opTags) => ({
  tags: opTags,
  summary: "Accept or reject a pending booking",
  description: "Accept = `confirmed`. Rejecting needs a reason. Only the venue owner (or an admin).",
  security: bearer,
  parameters: [pathId("id", "Booking id")],
  requestBody: {
    required: true,
    content: {
      "application/json": {
        schema: {
          type: "object",
          required: ["status"],
          properties: {
            status: { type: "string", enum: ["confirmed", "rejected"] },
            rejectionReason: { type: "string", description: "Required when status is rejected" },
          },
        },
        examples: {
          accept: { summary: "Accept", value: { status: "confirmed" } },
          reject: { summary: "Reject", value: { status: "rejected", rejectionReason: "The receipt amount is wrong" } },
        },
      },
    },
  },
  responses: {
    200: ok("Status changed (message is \"booking confirmed\" or \"booking rejected\")", "booking confirmed", {
      booking: { ...ex.booking, status: "confirmed" },
    }),
    400: fail("Validation error", {
      badId: "Invalid id",
      status: "status must be confirmed or rejected",
      reason: "rejectionReason is required when rejecting",
    }),
    ...authErrors({ extra403: { notOwner: "You are not the owner of this venue" } }),
    404: fail("No such booking", "Booking not found"),
    409: fail("Already handled", "Booking is already confirmed"),
  },
});

module.exports = {
  ops: { bookingDetails, updateStatus },
  paths: {
    "/bookings/venues/{id}/slots": {
      get: {
        tags,
        summary: "Slot picker for one day",
        description: "Every slot of the day and whether it can be booked.",
        security: [],
        parameters: [pathId("id", "Venue id"), dateQuery()],
        responses: {
          200: ok("Slots", "slots fetched", {
            price: 600,
            slots: [
              { startTime: "16:00", endTime: "17:00", available: false },
              { startTime: "17:00", endTime: "18:00", available: true },
              { startTime: "18:00", endTime: "19:00", available: true },
            ],
          }),
          400: fail("Validation error", {
            badId: "Invalid id",
            noDate: "date is required, date must be YYYY-MM-DD",
            badDate: "date must be YYYY-MM-DD",
          }),
          404: fail("Venue missing, not approved or paused", "Venue not found"),
        },
      },
    },

    "/bookings/checkout": {
      get: {
        tags,
        summary: "\"Complete your booking\" page",
        description:
          "Checks the slot and returns the prices (20% deposit now via InstaPay, the rest at the venue).",
        security: bearer,
        parameters: [
          { name: "venueId", in: "query", required: true, schema: { type: "integer", minimum: 1 }, example: 3 },
          dateQuery(),
          { name: "startTime", in: "query", required: true, schema: { type: "string", pattern: "^([01]\\d|2[0-3]):[0-5]\\d$" }, example: "18:00" },
        ],
        responses: {
          200: ok("Checkout data", "checkout ready", {
            player: { fullName: "Omar Gamal", phone: "01012345678", email: "omar@example.com" },
            summary: {
              venue: ex.venueSummary,
              date: "2026-12-12",
              startTime: "18:00",
              endTime: "19:00",
              durationMinutes: 60,
              currency: "EGP",
              total: 600,
              depositToPayNow: 120,
              payAtVenue: 480,
              totalToPay: 120,
            },
            payment: {
              method: "instapay",
              amountToTransfer: 120,
              instapayAddress: "greenfield@instapay",
              recipientName: "Greenfield Arena",
            },
          }),
          400: fail("Validation error or bad slot", {
            venueId: "venueId must be a number",
            date: "date must be YYYY-MM-DD",
            startTime: "startTime must be HH:mm, e.g. 18:00",
            ...slotErrors400,
          }),
          ...authErrors({ withRole: false }),
          404: fail("Venue missing, not approved or paused", "Venue not found"),
          409: fail("Slot taken", slotErrors409),
        },
      },
    },

    "/bookings": {
      post: {
        tags,
        summary: "Confirm a booking (player)",
        description:
          "form-data with the InstaPay receipt. The booking is `pending` until the owner checks the payment.",
        security: bearer,
        requestBody: multipartBody({
          type: "object",
          required: ["venueId", "date", "startTime", "fullName", "phone", "email", "receipt"],
          properties: {
            venueId: { type: "integer", example: 3 },
            date: { type: "string", format: "date", example: "2026-12-12" },
            startTime: { type: "string", example: "18:00" },
            fullName: { type: "string", minLength: 2, maxLength: 100, example: "Omar Gamal" },
            phone: { type: "string", example: "01012345678" },
            email: { type: "string", format: "email", example: "omar@example.com" },
            notes: { type: "string", maxLength: 500 },
            receipt: { type: "string", format: "binary", description: "JPG, PNG or PDF, max 10 MB" },
          },
        }),
        responses: {
          201: ok("Booking submitted", "booking submitted, waiting for the owner to review your payment", {
            booking: { ...ex.booking, venue: ex.venueSummary },
          }),
          400: fail("Validation error or bad slot", {
            noReceipt: "Receipt file is required",
            receiptType: "Receipt must be a JPG, PNG or PDF",
            phone: "Phone must be a valid Egyptian mobile number, e.g. 01012345678",
            notes: "Note must be 500 characters or less",
            ...slotErrors400,
          }),
          ...authErrors(),
          404: fail("Venue missing, not approved or paused", "Venue not found"),
          409: fail("Slot taken", {
            ...slotErrors409,
            race: "This slot was just booked, please pick another",
          }),
          413: fail("Receipt bigger than 10 MB", "File too large"),
        },
      },
    },

    "/bookings/my": {
      get: {
        tags,
        summary: "My booking history (player)",
        description: "Top cards, tab counts and one page of the table.",
        security: bearer,
        parameters: [
          q("status", "Tab", { type: "string", enum: ["all", "upcoming", "pending", "completed", "cancelled", "rejected"] }),
          q("date[gte]", "From day", { type: "string", format: "date" }),
          q("date[lte]", "To day", { type: "string", format: "date" }),
          q("totalPrice[lte]", "Max price", { type: "number" }),
          q("venue.sportCategory", "Sport", { type: "string" }),
          q("venue.city", "City contains", { type: "string" }),
          q("search", "Stadium name contains", { type: "string" }),
          sortParam(["date", "totalPrice", "paid"], "-date"),
          ...pageParams,
        ],
        responses: {
          200: ok("History", "bookings fetched", {
            stats: { favoriteStadiums: 2, upcomingGames: 1, nextGame: "2026-12-12", gamesPlayed: 5, gamesPlayedThisMonth: 1 },
            counts: { all: 7, upcoming: 1, pending: 1, completed: 5, cancelled: 0, rejected: 0 },
            bookings: [ex.historyRow],
          }, META),
          400: fail("Bad query", {
            status: "status must be all, upcoming, pending, completed, cancelled or rejected",
            limit: "limit must be a number between 1 and 100",
            ...listQueryErrors(["date", "totalPrice", "paid"]),
          }),
          ...authErrors(),
        },
      },
    },

    "/bookings/venue/{venueId}": {
      get: {
        tags,
        summary: "Bookings of one venue (owner / admin)",
        security: bearer,
        parameters: [
          pathId("venueId", "Venue id"),
          q("status", "Database status", { type: "string", enum: ["pending", "confirmed", "rejected", "cancelled"] }),
          q("date", "One day", { type: "string", format: "date" }),
          q("date[gte]", "From day", { type: "string", format: "date" }),
          q("totalPrice[gte]", "Min price", { type: "number" }),
          q("search", "Name, phone or email on the booking", { type: "string" }),
          sortParam(["date", "createdAt", "totalPrice"], "-date"),
          ...pageParams,
        ],
        responses: {
          200: ok("Bookings", "bookings fetched", {
            bookings: [{ ...ex.booking, date: "2026-12-12" }],
          }, META),
          400: fail("Bad query", {
            badId: "Invalid venueId",
            status: "status must be pending, confirmed, rejected or cancelled",
            ...listQueryErrors(["date", "createdAt", "totalPrice"]),
          }),
          ...authErrors({ extra403: { notOwner: "You are not the owner of this venue" } }),
          404: fail("No such venue", "Venue not found"),
        },
      },
    },

    "/bookings/{id}/status": { patch: updateStatus(tags) },

    "/bookings/{id}": {
      get: bookingDetails(tags, "The player who booked, the venue owner or an admin.", { withRole: false }),
    },
  },
};
