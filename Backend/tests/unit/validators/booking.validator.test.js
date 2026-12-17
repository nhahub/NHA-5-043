const {
  getSlotsValidator,
  checkoutValidator,
  createBookingValidator,
  myBookingsValidator,
  bookingIdValidator,
  venueBookingsValidator,
  updateStatusValidator,
} = require("../../../src/validators/booking.validator");
const { runValidators } = require("../../helpers/validators");

describe("getSlotsValidator", () => {
  test("accepts a venue id and a date, and turns the id into a number", async () => {
    const { error, req } = await runValidators(getSlotsValidator, {
      params: { id: "4" },
      query: { date: "2026-12-20" },
    });

    expect(error).toBeUndefined();
    expect(req.params.id).toBe(4);
  });

  test.each([
    [{ id: "0" }, { date: "2026-12-20" }, "Invalid id"],
    [{ id: "abc" }, { date: "2026-12-20" }, "Invalid id"],
    [{ id: "2147483648" }, { date: "2026-12-20" }, "Invalid id"],
    [{ id: "1" }, {}, "date is required"],
    [{ id: "1" }, { date: "20-12-2026" }, "date must be YYYY-MM-DD"],
    [{ id: "1" }, { date: "2026-02-30" }, "date must be YYYY-MM-DD"],
  ])("rejects params %p query %p", async (params, query, message) => {
    const { error } = await runValidators(getSlotsValidator, { params, query });
    expect(error.message).toContain(message);
  });
});

describe("checkoutValidator", () => {
  const valid = { venueId: "3", date: "2026-12-20", startTime: "18:00" };

  test("accepts a valid checkout query", async () => {
    const { error, req } = await runValidators(checkoutValidator, { query: { ...valid } });
    expect(error).toBeUndefined();
    expect(req.query.venueId).toBe(3);
  });

  test.each([
    ["venueId", undefined, "venueId is required"],
    ["venueId", "x", "venueId must be a number"],
    ["startTime", undefined, "startTime is required"],
    ["startTime", "6pm", "startTime must be HH:mm, e.g. 18:00"],
    ["startTime", "24:00", "startTime must be HH:mm, e.g. 18:00"],
    ["startTime", "18:60", "startTime must be HH:mm, e.g. 18:00"],
  ])("rejects %s = %p", async (field, value, message) => {
    const { error } = await runValidators(checkoutValidator, { query: { ...valid, [field]: value } });
    expect(error.message).toContain(message);
  });
});

describe("createBookingValidator", () => {
  const valid = {
    venueId: "3",
    date: "2026-12-20",
    startTime: "18:00",
    fullName: "  Omar Gamal ",
    phone: "010 1234-5678",
    email: " Omar@Example.com ",
    notes: "  bring a ball ",
  };
  const file = { buffer: Buffer.from("receipt") };

  test("accepts a valid booking and cleans the values", async () => {
    const { error, req } = await runValidators(createBookingValidator, { body: { ...valid }, file });

    expect(error).toBeUndefined();
    expect(req.body).toMatchObject({
      venueId: 3,
      fullName: "Omar Gamal",
      phone: "01012345678",
      email: "omar@example.com",
      notes: "bring a ball",
    });
  });

  test("notes are optional", async () => {
    const { error } = await runValidators(createBookingValidator, { body: { ...valid, notes: "" }, file });
    expect(error).toBeUndefined();
  });

  test("requires the receipt file", async () => {
    const { error } = await runValidators(createBookingValidator, { body: { ...valid } });
    expect(error.message).toBe("Receipt file is required");
  });

  test.each([
    ["fullName", "", "Full name is required"],
    ["fullName", "O", "Full name must be 2-100 characters"],
    ["phone", undefined, "Phone is required"],
    ["phone", "0123", "Phone must be a valid Egyptian mobile number, e.g. 01012345678"],
    ["email", "", "Email is required"],
    ["email", "omar", "Invalid email address"],
    ["notes", "x".repeat(501), "Note must be 500 characters or less"],
  ])("rejects %s = %p", async (field, value, message) => {
    const { error } = await runValidators(createBookingValidator, { body: { ...valid, [field]: value }, file });
    expect(error.message).toContain(message);
  });
});

describe("myBookingsValidator", () => {
  test.each(["all", "upcoming", "pending", "completed", "cancelled", "rejected"])(
    "accepts status %s",
    async (status) => {
      expect((await runValidators(myBookingsValidator, { query: { status } })).error).toBeUndefined();
    },
  );

  test("rejects an unknown status and a bad limit", async () => {
    const { error } = await runValidators(myBookingsValidator, { query: { status: "done", limit: "101" } });
    expect(error.message).toBe(
      "status must be all, upcoming, pending, completed, cancelled or rejected, limit must be a number between 1 and 100",
    );
  });
});

describe("bookingIdValidator", () => {
  test("accepts a positive id", async () => {
    expect((await runValidators(bookingIdValidator, { params: { id: "12" } })).error).toBeUndefined();
  });

  test("rejects a bad id", async () => {
    expect((await runValidators(bookingIdValidator, { params: { id: "-1" } })).error.message).toBe("Invalid id");
  });
});

describe("venueBookingsValidator", () => {
  test("accepts a venue id and a booking status", async () => {
    const { error } = await runValidators(venueBookingsValidator, {
      params: { venueId: "2" },
      query: { status: "confirmed" },
    });
    expect(error).toBeUndefined();
  });

  test("rejects page statuses like upcoming", async () => {
    const { error } = await runValidators(venueBookingsValidator, {
      params: { venueId: "2" },
      query: { status: "upcoming" },
    });
    expect(error.message).toBe("status must be pending, confirmed, rejected or cancelled");
  });

  test("rejects a bad venue id", async () => {
    const { error } = await runValidators(venueBookingsValidator, { params: { venueId: "x" } });
    expect(error.message).toBe("Invalid venueId");
  });
});

describe("updateStatusValidator", () => {
  test("accepts confirmed without a reason", async () => {
    const { error } = await runValidators(updateStatusValidator, {
      params: { id: "1" },
      body: { status: "confirmed" },
    });
    expect(error).toBeUndefined();
  });

  test("accepts rejected with a reason", async () => {
    const { error } = await runValidators(updateStatusValidator, {
      params: { id: "1" },
      body: { status: "rejected", rejectionReason: "Receipt is blurry" },
    });
    expect(error).toBeUndefined();
  });

  test("requires a reason when rejecting", async () => {
    const { error } = await runValidators(updateStatusValidator, {
      params: { id: "1" },
      body: { status: "rejected", rejectionReason: "  " },
    });
    expect(error.message).toBe("rejectionReason is required when rejecting");
  });

  test.each(["pending", "cancelled", undefined])("rejects status %p", async (status) => {
    const { error } = await runValidators(updateStatusValidator, { params: { id: "1" }, body: { status } });
    expect(error.message).toBe("status must be confirmed or rejected");
  });
});
