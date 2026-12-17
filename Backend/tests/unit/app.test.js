// Checks how the Express app is put together: routers mounted on the right paths,
// auth and role guards in front of them, validators wired in, CORS, 404 and error
// handling. The database and outside services are mocked, so nothing leaves the process.
jest.mock("../../src/prismaClient", () => require("../helpers/mockDb").db);
jest.mock("../../src/utils/sendEmail", () => ({
  sendEmail: jest.fn(),
  sendContactNotification: jest.fn(() => Promise.resolve(null)),
}));
jest.mock("../../src/utils/cloudinary", () => ({
  uploadToCloudinary: jest.fn(),
  deleteFromCloudinary: jest.fn(() => Promise.resolve()),
  getOptimizedImageUrl: jest.fn(),
}));

const jwt = require("jsonwebtoken");
const request = require("supertest");

const { db, resetDb } = require("../helpers/mockDb");
const app = require("../../src/app");

const { User, Venue, ContactMessage } = db.orm.public;

const tokenFor = (role, id = 5) => {
  User.first.mockResolvedValue({ id, role, isActive: true, passwordChangedAt: null });
  return `Bearer ${jwt.sign({ userId: id }, process.env.JWT_ACCESS_SECRET)}`;
};

beforeEach(resetDb);

describe("basics", () => {
  test("GET /api/v1/health", async () => {
    const res = await request(app).get("/api/v1/health");
    expect(res.status).toBe(200);
    expect(res.text).toBe("Home");
  });

  test("serves the OpenAPI document", async () => {
    const res = await request(app).get("/api/v1/docs.json");
    expect(res.status).toBe(200);
    expect(res.body.paths).toHaveProperty("/health");
  });

  test("unknown API routes get a JSON 404", async () => {
    const res = await request(app).get("/api/v1/nothing-here");
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ success: false, error: { message: "Route not found: /api/v1/nothing-here" } });
  });

  test("sets security headers", async () => {
    const res = await request(app).get("/api/v1/health");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["content-security-policy"]).toContain("https://res.cloudinary.com");
  });
});

describe("CORS", () => {
  test("allows a known origin with credentials", async () => {
    const res = await request(app).get("/api/v1/health").set("Origin", "http://localhost:5173");

    expect(res.status).toBe(200);
    expect(res.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
    expect(res.headers["access-control-allow-credentials"]).toBe("true");
  });

  test("refuses an unknown origin", async () => {
    const res = await request(app).get("/api/v1/health").set("Origin", "https://evil.example.com");

    expect(res.status).toBe(403);
    expect(res.body.error.message).toBe("Not allowed by CORS");
  });

  test("allows requests with no Origin (curl, mobile, same-origin)", async () => {
    expect((await request(app).get("/api/v1/health")).status).toBe(200);
  });
});

describe("authentication guards", () => {
  test.each([
    ["get", "/api/v1/users/profile"],
    ["get", "/api/v1/favorites"],
    ["get", "/api/v1/bookings/my"],
    ["get", "/api/v1/bookings/checkout"],
    ["get", "/api/v1/owners/overview"],
    ["get", "/api/v1/admins/overview"],
    ["get", "/api/v1/venues/my"],
    ["post", "/api/v1/venues"],
    ["post", "/api/v1/auth/logout"],
    ["post", "/api/v1/reviews/venue/1"],
  ])("%s %s needs a token", async (method, path) => {
    const res = await request(app)[method](path);
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe("You are not logged in! Please log in to get access.");
  });

  test.each([
    ["PLAYER", "get", "/api/v1/admins/overview"],
    ["PLAYER", "get", "/api/v1/owners/overview"],
    ["OWNER", "get", "/api/v1/favorites"],
    ["OWNER", "get", "/api/v1/bookings/my"],
    ["ADMIN", "post", "/api/v1/favorites/1"],
    ["PLAYER", "patch", "/api/v1/venues/1/approve"],
    ["PLAYER", "get", "/api/v1/venues/admin/all"],
  ])("a %s can't call %s %s", async (role, method, path) => {
    const res = await request(app)[method](path).set("Authorization", tokenFor(role));
    expect(res.status).toBe(403);
    expect(res.body.error.message).toBe("You do not have permission to perform this action");
  });

  test("a logged-in user reaches their profile", async () => {
    const auth = tokenFor("PLAYER");

    const res = await request(app).get("/api/v1/users/profile").set("Authorization", auth);

    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({ id: 5, role: "PLAYER" });
  });
});

describe("public routes", () => {
  test("anyone can list venues", async () => {
    Venue.all.mockResolvedValueOnce([]);

    const res = await request(app).get("/api/v1/venues");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ success: true, data: { results: 0 }, meta: { total: 0 } });
  });

  test("anyone can read a venue's reviews", async () => {
    Venue.first.mockResolvedValueOnce({ id: 1, reviews: [] });

    const res = await request(app).get("/api/v1/reviews/venue/1");

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ rating: null, reviewsCount: 0, reviews: [] });
  });
});

describe("validators run before controllers", () => {
  test("login with a bad body is a 400 listing every problem", async () => {
    const res = await request(app).post("/api/v1/auth/login").send({ email: "nope" });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe("Invalid email address, Password is required");
    expect(User.first).not.toHaveBeenCalled();
  });

  test("a bad venue id is a 400", async () => {
    const res = await request(app).get("/api/v1/venues/abc");
    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe("Invalid venue ID");
  });

  test("an error thrown in an async controller reaches the error handler", async () => {
    const res = await request(app).get("/api/v1/bookings/venues/1/slots?date=2026-12-20");

    expect(res.status).toBe(404);
    expect(res.body.error.message).toBe("Venue not found");
  });
});

describe("contact form rate limit", () => {
  test("allows 5 messages per 15 minutes, then 429", async () => {
    const message = { name: "Ali", phone: "01012345678", message: "I want to list my stadium" };
    ContactMessage.create.mockImplementation(async (data) => ({ id: 1, createdAt: "2026-12-15", ...data }));

    for (let i = 0; i < 5; i++) {
      expect((await request(app).post("/api/v1/contact").send(message)).status).toBe(201);
    }
    const blocked = await request(app).post("/api/v1/contact").send(message);

    expect(blocked.status).toBe(429);
    expect(blocked.headers["retry-after"]).toBeDefined();
    expect(blocked.body.error.message).toContain("Please wait a few minutes");
  });
});
