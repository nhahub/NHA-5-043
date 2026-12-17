const admin = require("../../../src/validators/admin.validator");
const contact = require("../../../src/validators/contact.validator");
const favorite = require("../../../src/validators/favorite.validator");
const owner = require("../../../src/validators/owner.validator");
const review = require("../../../src/validators/review.validator");
const { runValidators } = require("../../helpers/validators");
const { freezeTime } = require("../../helpers/time");

const messageOf = async (chain, req) => (await runValidators(chain, req)).error?.message;

describe("admin validators", () => {
  test("listUsersValidator accepts every tab and valid filters", async () => {
    for (const tab of ["all", "players", "owners", "suspended"]) {
      expect(
        await messageOf(admin.listUsersValidator, {
          query: { tab, search: "omar", from: "2026-01-01", to: "2026-12-31", page: "2", limit: "50" },
        }),
      ).toBeUndefined();
    }
  });

  test.each([
    [{ tab: "admins" }, "tab must be all, players, owners or suspended"],
    [{ search: "x".repeat(101) }, "search must be 100 characters or less"],
    [{ from: "2026/01/01" }, "from must be YYYY-MM-DD"],
    [{ to: "yesterday" }, "to must be YYYY-MM-DD"],
    [{ page: "0" }, "page must be a positive number"],
    [{ limit: "51" }, "limit must be between 1 and 50"],
  ])("listUsersValidator rejects %p", async (query, message) => {
    expect(await messageOf(admin.listUsersValidator, { query })).toBe(message);
  });

  test("userIdValidator", async () => {
    expect(await messageOf(admin.userIdValidator, { params: { id: "3" } })).toBeUndefined();
    expect(await messageOf(admin.userIdValidator, { params: { id: "x" } })).toBe("Invalid user id");
  });

  test("listVenuesValidator", async () => {
    expect(await messageOf(admin.listVenuesValidator, { query: { status: "approved" } })).toBeUndefined();
    expect(await messageOf(admin.listVenuesValidator, { query: { status: "paused" } })).toBe(
      "status must be pending, approved or rejected",
    );
  });

  test("listBookingsValidator", async () => {
    expect(await messageOf(admin.listBookingsValidator, { query: { status: "upcoming" } })).toBeUndefined();
    expect(await messageOf(admin.listBookingsValidator, { query: { status: "confirmed" } })).toBe(
      "status must be all, pending, upcoming, completed, cancelled or rejected",
    );
  });
});

describe("contact validators", () => {
  const valid = {
    name: " Ali ",
    phone: "010-1234 5678",
    email: "Ali.Hassan@Gmail.com",
    message: "  I want to list my stadium.  ",
  };

  test("sendMessageValidator accepts and cleans a message", async () => {
    const { error, req } = await runValidators(contact.sendMessageValidator, { body: { ...valid } });

    expect(error).toBeUndefined();
    expect(req.body).toEqual({
      name: "Ali",
      phone: "01012345678",
      email: "ali.hassan@gmail.com",
      message: "I want to list my stadium.",
    });
  });

  test("email is optional", async () => {
    expect(await messageOf(contact.sendMessageValidator, { body: { ...valid, email: "" } })).toBeUndefined();
  });

  test.each([
    ["name", "", "Name is required"],
    ["name", "A", "Name must be 2-60 characters"],
    ["phone", "", "Phone is required"],
    ["phone", "0100", "Phone must be a valid Egyptian mobile number"],
    ["email", "ali@", "Email is not valid"],
    ["email", `ali@${"b".repeat(50)}.${"c".repeat(50)}.com`, "Email must be 100 characters or less"],
    ["message", "", "Message is required"],
    ["message", "Hi", "Message must be 10-2000 characters"],
    ["message", "x".repeat(2001), "Message must be 10-2000 characters"],
  ])("sendMessageValidator rejects %s = %p", async (field, value, message) => {
    expect(await messageOf(contact.sendMessageValidator, { body: { ...valid, [field]: value } })).toBe(message);
  });

  test("listMessagesValidator", async () => {
    expect(
      await messageOf(contact.listMessagesValidator, { query: { status: "new", search: "x", page: "1", limit: "5" } }),
    ).toBeUndefined();
    expect(
      await messageOf(contact.listMessagesValidator, {
        query: { status: "spam", search: "x".repeat(101), page: "0", limit: "60" },
      }),
    ).toBe(
      "status must be all, new, read or resolved, search must be 100 characters or less, page must be a positive number, limit must be between 1 and 50",
    );
  });

  test("updateMessageValidator", async () => {
    expect(
      await messageOf(contact.updateMessageValidator, { params: { id: "1" }, body: { status: "read" } }),
    ).toBeUndefined();
    expect(await messageOf(contact.updateMessageValidator, { params: { id: "1" }, body: {} })).toBe(
      "status is required",
    );
    expect(
      await messageOf(contact.updateMessageValidator, { params: { id: "0" }, body: { status: "done" } }),
    ).toBe("Invalid message id, status must be new, read or resolved");
  });

  test("messageIdValidator", async () => {
    expect(await messageOf(contact.messageIdValidator, { params: { id: "9" } })).toBeUndefined();
    expect(await messageOf(contact.messageIdValidator, { params: { id: "x" } })).toBe("Invalid message id");
  });
});

describe("favorite validators", () => {
  test("getFavoritesValidator", async () => {
    expect(await messageOf(favorite.getFavoritesValidator, { query: {} })).toBeUndefined();
    expect(await messageOf(favorite.getFavoritesValidator, { query: { sport: "padel" } })).toBeUndefined();
    expect(await messageOf(favorite.getFavoritesValidator, { query: { sport: "golf" } })).toBe(
      "sport must be one of: football, padel, basketball, tennis, squash, volleyball",
    );
  });

  test("venueIdValidator", async () => {
    expect(await messageOf(favorite.venueIdValidator, { params: { venueId: "2" } })).toBeUndefined();
    expect(await messageOf(favorite.venueIdValidator, { params: { venueId: "two" } })).toBe("Invalid venueId");
  });
});

describe("review validators", () => {
  test("addReviewValidator accepts a rating and turns it into a number", async () => {
    const { error, req } = await runValidators(review.addReviewValidator, {
      params: { venueId: "1" },
      body: { rating: "4", comment: " Great pitch " },
    });

    expect(error).toBeUndefined();
    expect(req.body).toEqual({ rating: 4, comment: "Great pitch" });
  });

  test.each([
    [{}, "rating is required"],
    [{ rating: "0" }, "rating must be a whole number from 1 to 5"],
    [{ rating: "6" }, "rating must be a whole number from 1 to 5"],
    [{ rating: "4.5" }, "rating must be a whole number from 1 to 5"],
    [{ rating: "5", comment: "x".repeat(501) }, "comment must be 500 characters or less"],
  ])("addReviewValidator rejects %p", async (body, message) => {
    expect(await messageOf(review.addReviewValidator, { params: { venueId: "1" }, body })).toContain(message);
  });

  test("venueIdValidator", async () => {
    expect(await messageOf(review.venueIdValidator, { params: { venueId: "0" } })).toBe("Invalid venueId");
  });
});

describe("owner validators", () => {
  beforeEach(() => freezeTime("2026-12-15T10:00:00Z"));

  test("listBookingsValidator", async () => {
    expect(
      await messageOf(owner.listBookingsValidator, {
        query: { status: "pending", venueId: "1", from: "2026-12-01", to: "2026-12-31", search: "ali", page: "1", limit: "100" },
      }),
    ).toBeUndefined();
    expect(await messageOf(owner.listBookingsValidator, { query: { status: "x", venueId: "y" } })).toBe(
      "status must be all, pending, upcoming, completed, cancelled or rejected, venueId must be a number",
    );
    expect(await messageOf(owner.listBookingsValidator, { query: { limit: "101" } })).toBe(
      "limit must be a number between 1 and 100",
    );
  });

  test("availabilityValidator", async () => {
    expect(await messageOf(owner.availabilityValidator, { query: { venueId: "1", from: "2026-12-15" } })).toBeUndefined();
    expect(await messageOf(owner.availabilityValidator, { query: {} })).toBe("venueId is required");
    expect(await messageOf(owner.availabilityValidator, { query: { venueId: "x" } })).toBe("venueId must be a number");
    expect(await messageOf(owner.availabilityValidator, { query: { venueId: "1", from: "15-12-2026" } })).toBe(
      "from must be YYYY-MM-DD",
    );
  });

  describe("createBlockValidator", () => {
    const valid = { date: "2026-12-15", startTime: "18:00", endTime: "20:00", reason: " Maintenance " };
    const block = (body) => runValidators(owner.createBlockValidator, { params: { id: "1" }, body });

    test("accepts a block today or later", async () => {
      const { error, req } = await block({ ...valid });
      expect(error).toBeUndefined();
      expect(req.body.reason).toBe("Maintenance");
    });

    test.each([
      ["date", undefined, "date is required"],
      ["date", "2026/12/20", "date must be YYYY-MM-DD"],
      ["date", "2026-12-14", "date can't be in the past"],
      ["startTime", "", "startTime is required"],
      ["startTime", "6pm", "startTime must be HH:mm, e.g. 18:00"],
      ["endTime", undefined, "endTime is required"],
      ["endTime", "18:00", "endTime must differ from startTime"],
      ["reason", "", "reason is required"],
      ["reason", "x", "reason must be 2-200 characters"],
    ])("rejects %s = %p", async (field, value, message) => {
      expect((await block({ ...valid, [field]: value })).error.message).toBe(message);
    });
  });

  test("blockIdValidator", async () => {
    expect(await messageOf(owner.blockIdValidator, { params: { id: "x" } })).toBe("Invalid block id");
  });

  test("earningsValidator", async () => {
    expect(await messageOf(owner.earningsValidator, { query: { month: "2026-12" } })).toBeUndefined();
    expect(await messageOf(owner.earningsValidator, { query: { month: "2026-13" } })).toBe(
      "month must be YYYY-MM, e.g. 2026-12",
    );
    expect(await messageOf(owner.earningsValidator, { query: { page: "0" } })).toBe("page must be 1 or more");
  });

  test("listVenuesValidator", async () => {
    expect(await messageOf(owner.listVenuesValidator, { query: { status: "paused" } })).toBeUndefined();
    expect(await messageOf(owner.listVenuesValidator, { query: { status: "approved" } })).toBe(
      "status must be all, active, pending, paused or rejected",
    );
    expect(await messageOf(owner.listVenuesValidator, { query: { search: "x".repeat(101) } })).toBe(
      "search is too long",
    );
  });

  test("venueIdValidator", async () => {
    expect(await messageOf(owner.venueIdValidator, { params: { id: "0" } })).toBe("Invalid venue id");
  });

  test("addPhotosValidator", async () => {
    expect(
      await messageOf(owner.addPhotosValidator, { params: { id: "1" }, files: [{ buffer: Buffer.from("x") }] }),
    ).toBeUndefined();
    expect(await messageOf(owner.addPhotosValidator, { params: { id: "1" }, files: [] })).toBe(
      "Send at least one photo in the images field",
    );
    expect(await messageOf(owner.addPhotosValidator, { params: { id: "1" } })).toBe(
      "Send at least one photo in the images field",
    );
  });

  test("photoIdValidator", async () => {
    expect(await messageOf(owner.photoIdValidator, { params: { id: "1", photoId: "2" } })).toBeUndefined();
    expect(await messageOf(owner.photoIdValidator, { params: { id: "x", photoId: "y" } })).toBe(
      "Invalid venue id, Invalid photo id",
    );
  });
});
