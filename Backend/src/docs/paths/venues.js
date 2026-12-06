const {
  META,
  ok,
  fail,
  noContent,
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

const tags = ["Venues"];

const VENUE_SORTS = ["name", "hourlyPrice", "rating", "reviewsCount", "createdAt"];

const venueListParams = [
  q("search", "Matches name, city, neighborhood or street address", { type: "string" }, { example: "arena" }),
  q("sportCategory", "One or more, comma separated", { type: "string" }, { example: "football,padel" }),
  q("pitchSize", "One or more, comma separated", { type: "string" }, { example: "five_a_side" }),
  q("surface", "One or more, comma separated", { type: "string" }, { example: "artificial_turf" }),
  q("city", "Contains (case insensitive)", { type: "string" }, { example: "cairo" }),
  q("neighborhood", "Contains (case insensitive)", { type: "string" }),
  q("hourlyPrice", "Exact price. Also hourlyPrice[gte] / [gt] / [lte] / [lt]", { type: "number" }),
  q("hourlyPrice[gte]", "Minimum price", { type: "number" }, { example: 300 }),
  q("hourlyPrice[lte]", "Maximum price", { type: "number" }, { example: 800 }),
  q("bookingDuration", "Minutes. Also bookingDuration[gte] / [lte] ...", { type: "number" }),
  q("rating[gte]", "Minimum average rating", { type: "number" }, { example: 4 }),
  q("facilities", "The venue must have all of them, comma separated", { type: "string" }, { example: "parking,showers" }),
  sortParam(VENUE_SORTS, "-createdAt"),
  ...pageParams,
];

const listOk = ok("Venues page", "data retrieved successfully", {
  results: 1,
  data: { venues: [ex.venueListItem] },
}, META);

const listBadQuery = fail("Bad query", listQueryErrors(VENUE_SORTS));

const venueId = pathId("id", "Venue id");
const badId = { invalidId: "Invalid venue ID" };
const notFound = fail("No such venue", "No venue found with that ID");

const venueFormSchema = {
  type: "object",
  required: [
    "images", "name", "description", "sportCategory", "pitchSize", "surface",
    "hourlyPrice", "city", "neighborhood", "streetAddress", "contactPhone",
  ],
  properties: {
    images: {
      type: "array",
      items: { type: "string", format: "binary" },
      minItems: 1,
      maxItems: 10,
      description: "1-10 photos: JPEG, PNG or WebP, max 5 MB each. The first one is the cover.",
    },
    name: { type: "string", minLength: 2, maxLength: 60, example: "Greenfield Arena" },
    description: { type: "string", minLength: 10, maxLength: 1000 },
    sportCategory: { $ref: "#/components/schemas/SportCategory" },
    pitchSize: { $ref: "#/components/schemas/PitchSize" },
    surface: { $ref: "#/components/schemas/PitchSurface" },
    hourlyPrice: { type: "integer", minimum: 1, maximum: 100000, example: 600 },
    bookingDuration: { type: "integer", minimum: 30, maximum: 240, multipleOf: 30, default: 60 },
    city: { type: "string", minLength: 2, maxLength: 50 },
    neighborhood: { type: "string", minLength: 2, maxLength: 50 },
    streetAddress: { type: "string", minLength: 5, maxLength: 150 },
    contactPhone: { type: "string", description: "Egyptian mobile number", example: "01098765432" },
    latitude: { type: "number", minimum: -90, maximum: 90, description: "Send with longitude" },
    longitude: { type: "number", minimum: -180, maximum: 180, description: "Send with latitude" },
    facilities: { type: "array", items: { $ref: "#/components/schemas/Facility" } },
    openingTime: { type: "string", pattern: "^([01]\\d|2[0-3]):[0-5]\\d$", default: "12:00" },
    closingTime: { type: "string", pattern: "^([01]\\d|2[0-3]):[0-5]\\d$", default: "03:00" },
    instapayAddress: { type: "string", minLength: 3, maxLength: 100, example: "greenfield@instapay" },
  },
};

const createVenue = (opTags) => ({
  tags: opTags,
  summary: "Add a stadium (owner)",
  description: "form-data. The stadium starts as `pending` until an admin approves it.",
  security: bearer,
  requestBody: multipartBody(venueFormSchema),
  responses: {
    201: ok("Submitted for approval", "venue submitted for approval", {
      data: { venue: { ...ex.venue, status: "pending", photos: [{ ...ex.photo, publicId: "venues/abc123", venueId: 3 }] } },
    }),
    400: fail("Validation error (all messages joined with \", \")", {
      noPhoto: "At least one venue photo is required",
      tooMany: "A stadium can have up to 10 photos",
      name: "Name is required",
      sport: "Sport category must be one of: football, padel, basketball, tennis, squash, volleyball",
      price: "Hourly price must be a whole number between 1 and 100000",
      duration: "Booking duration must be in steps of 30 minutes",
      coords: "Latitude and longitude must be sent together",
      hours: "Closing time must differ from opening time",
      fileType: "Only JPEG, PNG, and WebP images are allowed",
    }),
    ...authErrors(),
    413: fail("Photo bigger than 5 MB", "File too large"),
  },
});

const ownedVenueErrors = {
  400: fail("Bad id", badId),
  ...authErrors({ extra403: { notYourVenue: "You are not authorized to perform this action" } }),
  404: notFound,
};

const pauseVenue = (opTags) => ({
  tags: opTags,
  summary: "Pause a stadium, stops new bookings (owner)",
  security: bearer,
  parameters: [venueId],
  responses: {
    200: ok("Paused", "Venue paused", { data: { venue: { ...ex.venue, isActive: false } } }),
    ...ownedVenueErrors,
  },
});

const resumeVenue = (opTags) => ({
  tags: opTags,
  summary: "Resume a paused stadium (owner)",
  security: bearer,
  parameters: [venueId],
  responses: {
    200: ok("Resumed", "Venue resumed", { data: { venue: ex.venue } }),
    ...ownedVenueErrors,
  },
});

const deleteVenue = (opTags) => ({
  tags: opTags,
  summary: "Delete a stadium (owner)",
  description: "Also deletes its photos, bookings, reviews and blocks.",
  security: bearer,
  parameters: [venueId],
  responses: {
    204: noContent("Deleted (no body)"),
    ...ownedVenueErrors,
  },
});

const approveVenue = (opTags) => ({
  tags: opTags,
  summary: "Approve a stadium (admin)",
  security: bearer,
  parameters: [venueId],
  responses: {
    200: ok("Approved", "Venue approved", { data: { venue: { ...ex.venue, status: "approved" } } }),
    400: fail("Bad id", badId),
    ...authErrors(),
    404: notFound,
  },
});

const rejectVenue = (opTags) => ({
  tags: opTags,
  summary: "Reject a stadium (admin)",
  security: bearer,
  parameters: [venueId],
  requestBody: jsonBody(
    {
      type: "object",
      required: ["rejectionReason"],
      properties: { rejectionReason: { type: "string", minLength: 5, maxLength: 500 } },
    },
    { rejectionReason: "The photos don't show the pitch clearly" },
  ),
  responses: {
    200: ok("Rejected", "Venue rejected", null),
    400: fail("Validation error", {
      ...badId,
      missing: "Rejection reason is required",
      length: "Rejection reason must be 5-500 characters",
    }),
    ...authErrors(),
    404: notFound,
  },
});

module.exports = {
  ops: { createVenue, pauseVenue, resumeVenue, deleteVenue, approveVenue, rejectVenue, venueFormSchema },
  paths: {
    "/venues": {
      get: {
        tags,
        summary: "Browse stadiums (public)",
        description: "Only approved and active stadiums. Filter, search, sort and page with the query.",
        security: [],
        parameters: venueListParams,
        responses: { 200: listOk, 400: listBadQuery },
      },
      post: createVenue(tags),
    },

    "/venues/my": {
      get: {
        tags,
        summary: "My stadiums (owner)",
        security: bearer,
        parameters: [
          q("status", "pending | approved | rejected (or all)", { type: "string", enum: ["all", "pending", "approved", "rejected"] }),
          q("isActive", "true = running, false = paused", { type: "boolean" }),
          ...venueListParams,
        ],
        responses: { 200: listOk, 400: listBadQuery, ...authErrors() },
      },
    },

    "/venues/admin/all": {
      get: {
        tags,
        summary: "All stadiums of every status (admin)",
        security: bearer,
        parameters: [
          q("status", "pending | approved | rejected (or all)", { type: "string", enum: ["all", "pending", "approved", "rejected"] }),
          q("isActive", "true = running, false = paused", { type: "boolean" }),
          q("ownerId", "Only the stadiums of this owner", { type: "integer" }),
          ...venueListParams,
        ],
        responses: { 200: listOk, 400: listBadQuery, ...authErrors() },
      },
    },

    "/venues/{id}": {
      get: {
        tags,
        summary: "One stadium (public)",
        description:
          "Only approved and active stadiums. A pending / paused / rejected one answers 404.",
        security: [],
        parameters: [venueId],
        responses: {
          200: ok("The stadium with its photos and average rating", "data retrieved successfully", {
            data: { venue: { ...ex.venue, photos: [ex.photo], rating: 4.8, reviewsCount: 124 } },
          }),
          400: fail("Bad id", badId),
          404: notFound,
        },
      },
      delete: deleteVenue(tags),
    },

    "/venues/{id}/pause": { patch: pauseVenue(tags) },
    "/venues/{id}/resume": { patch: resumeVenue(tags) },
    "/venues/{id}/approve": { patch: approveVenue(tags) },
    "/venues/{id}/reject": { patch: rejectVenue(tags) },
  },
};
