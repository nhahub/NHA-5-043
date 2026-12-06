const { fail, ref } = require("./helpers");

const paths = {
  "/health": {
    get: {
      tags: ["Health"],
      summary: "Is the server up?",
      security: [],
      responses: {
        200: {
          description: "Server is running",
          content: { "text/plain": { example: "Home" } },
        },
      },
    },
  },
  ...require("./paths/auth"),
  ...require("./paths/users"),
  ...require("./paths/venues").paths,
  ...require("./paths/bookings").paths,
  ...require("./paths/favorites"),
  ...require("./paths/reviews"),
  ...require("./paths/owners"),
  ...require("./paths/admins"),
  ...require("./paths/contact"),
};

for (const operations of Object.values(paths)) {
  for (const operation of Object.values(operations)) {
    operation.responses[500] = operation.responses[500] || ref("ServerError");
  }
}

const enumSchema = (values) => ({ type: "string", enum: values });

const spec = {
  openapi: "3.0.3",
  info: {
    title: "El3abha API",
    version: "1.0.0",
    description: [
      "Book sports venues in Egypt: players book and pay a 20% InstaPay deposit, owners manage their stadiums, admins approve them.",
      "",
      "**Auth:** `POST /auth/login` returns `data.token` (put it in **Authorize** as a Bearer token) and sets an httpOnly `refresh_token` cookie. When any endpoint answers **401**, call `POST /auth/refresh` for a new token.",
      "",
      "**Responses:** success is `{ success: true, message, data, meta? }`; errors are `{ success: false, error: { message } }`. Validation errors join all messages with \", \".",
      "In production every 500 answers `\"Internal Server Error\"`; in development the real message and a `details` object are sent.",
      "",
      "**Lists** accept `?page=` `?limit=` `?sort=` `?fields=` and the filters listed on each endpoint (numbers and dates also take `[gte]` `[gt]` `[lte]` `[lt]`, e.g. `?hourlyPrice[lte]=800`). `meta` holds the paging info.",
      "",
      "An unknown route answers **404** `Route not found: /api/v1/...`.",
    ].join("\n"),
  },
  servers: [
    { url: "/api/v1", description: "This server" },
    { url: "https://el3abha.onrender.com/api/v1", description: "Production" },
    { url: "http://localhost:5000/api/v1", description: "Local" },
  ],
  tags: [
    { name: "Health" },
    { name: "Auth", description: "Signup, login, tokens and password reset" },
    { name: "Users", description: "My profile (any logged in user)" },
    { name: "Venues", description: "Browse stadiums; owner and admin actions" },
    { name: "Bookings", description: "Slots, checkout and bookings" },
    { name: "Favorites", description: "Player favorites" },
    { name: "Reviews", description: "Venue reviews" },
    { name: "Owner dashboard", description: "Every route needs an OWNER" },
    { name: "Admin dashboard", description: "Every route needs an ADMIN" },
    { name: "Contact", description: "Contact us form" },
  ],
  security: [{ bearerAuth: [] }],
  paths,
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
      refreshCookie: {
        type: "apiKey",
        in: "cookie",
        name: "refresh_token",
        description: "Set by signup / login. The browser sends it automatically.",
      },
      resetCookie: {
        type: "apiKey",
        in: "cookie",
        name: "resetToken",
        description: "Set by /auth/verifyResetCode. The browser sends it automatically.",
      },
    },

    parameters: {
      page: { name: "page", in: "query", schema: { type: "integer", minimum: 1, default: 1 }, description: "Page number" },
      limit: { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 10 }, description: "Items per page" },
      fields: {
        name: "fields",
        in: "query",
        schema: { type: "string" },
        description: "Only these fields in every item, comma separated (`id` is always kept)",
        example: "id,name",
      },
    },

    responses: {
      Unauthorized: fail("Not logged in, or the token is expired / invalid (call /auth/refresh)", {
        noToken: "You are not logged in! Please log in to get access.",
        expired: "Your session has expired. Please log in again.",
        invalid: "Invalid token. Please log in again.",
        userGone: "The user belonging to this token no longer exists.",
        passwordChanged: "User recently changed their password! Please log in again.",
      }),
      ServerError: fail("Unexpected server error", "Internal Server Error"),
    },

    schemas: {
      SuccessResponse: {
        type: "object",
        required: ["success", "message", "data"],
        properties: {
          success: { type: "boolean", example: true },
          message: { type: "string" },
          data: { nullable: true },
          meta: { $ref: "#/components/schemas/Meta" },
        },
      },
      ErrorResponse: {
        type: "object",
        required: ["success", "error"],
        properties: {
          success: { type: "boolean", example: false },
          error: {
            type: "object",
            required: ["message"],
            properties: {
              message: { type: "string" },
              details: {
                type: "object",
                description: "Development only",
                properties: { name: { type: "string" }, stack: { type: "string" } },
              },
            },
          },
        },
      },
      Meta: {
        type: "object",
        description: "Paging info of list endpoints",
        properties: {
          page: { type: "integer", example: 1 },
          limit: { type: "integer", example: 10 },
          total: { type: "integer", example: 78 },
          totalPages: { type: "integer", example: 8 },
        },
      },
      SignupInput: {
        type: "object",
        required: ["name", "email", "phone", "password", "role"],
        properties: {
          name: { type: "string", minLength: 2, maxLength: 30 },
          email: { type: "string", format: "email" },
          phone: { type: "string", description: "Egyptian mobile number" },
          password: { type: "string", minLength: 8, maxLength: 20, description: "Must contain a letter and a number" },
          role: enumSchema(["PLAYER", "OWNER"]),
        },
      },
      LoginInput: {
        type: "object",
        required: ["email", "password"],
        properties: {
          email: { type: "string", format: "email" },
          password: { type: "string" },
        },
      },
      SportCategory: enumSchema(["football", "padel", "basketball", "tennis", "squash", "volleyball"]),
      PitchSize: enumSchema(["five_a_side", "six_a_side", "seven_a_side", "nine_a_side", "eleven_a_side"]),
      PitchSurface: enumSchema(["artificial_turf", "natural_grass", "indoor", "concrete"]),
      Facility: enumSchema(["floodlights", "parking", "changing_rooms", "showers", "water", "ball_included"]),
    },
  },
};

module.exports = spec;
