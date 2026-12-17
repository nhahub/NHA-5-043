const {
  createVenueValidator,
  updateVenueValidator,
  venueIdValidator,
  rejectVenueValidator,
} = require("../../../src/validators/venue.validator");
const { runValidators } = require("../../helpers/validators");

const validVenue = () => ({
  name: "Cairo Arena",
  description: "A floodlit five-a-side pitch.",
  sportCategory: "football",
  pitchSize: "five_a_side",
  surface: "artificial_turf",
  hourlyPrice: "300",
  bookingDuration: "90",
  city: "Cairo",
  neighborhood: "Nasr City",
  streetAddress: "12 Abbas El Akkad St",
  contactPhone: "01012345678",
  latitude: "30.05",
  longitude: "31.33",
  facilities: "parking",
  openingTime: "08:00",
  closingTime: "23:00",
  instapayAddress: "cairo.arena@instapay",
});
const photos = [{ buffer: Buffer.from("x") }];

const create = (body, files = photos) => runValidators(createVenueValidator, { body, files });

describe("createVenueValidator", () => {
  test("accepts a valid venue and converts the values", async () => {
    const { error, req } = await create(validVenue());

    expect(error).toBeUndefined();
    expect(req.body).toMatchObject({
      hourlyPrice: 300,
      bookingDuration: 90,
      latitude: 30.05,
      longitude: 31.33,
      facilities: ["parking"],
    });
  });

  test("accepts a venue without the optional fields", async () => {
    const body = validVenue();
    for (const field of ["bookingDuration", "latitude", "longitude", "facilities", "openingTime", "closingTime", "instapayAddress"]) {
      delete body[field];
    }

    expect((await create(body)).error).toBeUndefined();
  });

  test("treats empty optional fields as missing", async () => {
    const { error } = await create({ ...validVenue(), latitude: "", longitude: "", instapayAddress: "" });
    expect(error).toBeUndefined();
  });

  test("requires at least one photo", async () => {
    expect((await create(validVenue(), [])).error.message).toBe("At least one venue photo is required");
    const noFiles = await runValidators(createVenueValidator, { body: validVenue() });
    expect(noFiles.error.message).toBe("At least one venue photo is required");
  });

  test("reports every missing required field", async () => {
    const { error } = await create({});

    for (const message of [
      "Name is required",
      "Description is required",
      "Sport category is required",
      "Pitch size is required",
      "Surface is required",
      "Hourly price is required",
      "City is required",
      "Neighborhood is required",
      "Street address is required",
      "Contact phone is required",
    ]) {
      expect(error.message).toContain(message);
    }
  });

  test.each([
    ["name", "A", "Name must be 2-60 characters"],
    ["description", "short", "Description must be 10-1000 characters"],
    ["sportCategory", "cricket", "Sport category must be one of: football, padel"],
    ["pitchSize", "huge", "Pitch size must be one of:"],
    ["surface", "sand", "Surface must be one of:"],
    ["hourlyPrice", "0", "Hourly price must be a whole number between 1 and 100000"],
    ["hourlyPrice", "99.5", "Hourly price must be a whole number between 1 and 100000"],
    ["bookingDuration", "20", "Booking duration must be 30-240 minutes"],
    ["bookingDuration", "300", "Booking duration must be 30-240 minutes"],
    ["bookingDuration", "45", "Booking duration must be in steps of 30 minutes"],
    ["city", "C", "City must be 2-50 characters"],
    ["streetAddress", "1 St", "Street address must be 5-150 characters"],
    ["contactPhone", "123", "Contact phone must be a valid Egyptian mobile number"],
    ["latitude", "91", "Latitude must be between -90 and 90"],
    ["longitude", "-181", "Longitude must be between -180 and 180"],
    ["facilities", ["parking", "parking"], "Facilities must not contain duplicates"],
    ["facilities", ["pool"], "Each facility must be one of:"],
    ["openingTime", "8am", "Opening time must be in HH:MM (24-hour) format"],
    ["closingTime", "25:00", "Closing time must be in HH:MM (24-hour) format"],
    ["closingTime", "08:00", "Closing time must differ from opening time"],
    ["instapayAddress", "ab", "InstaPay address must be 3-100 characters"],
  ])("rejects %s = %p", async (field, value, message) => {
    const { error } = await create({ ...validVenue(), [field]: value });
    expect(error.message).toContain(message);
  });

  test("compares closing time with 12:00 when there is no opening time", async () => {
    const body = { ...validVenue(), closingTime: "12:00" };
    delete body.openingTime;

    expect((await create(body)).error.message).toBe("Closing time must differ from opening time");
  });

  test("needs latitude and longitude together", async () => {
    const onlyLat = { ...validVenue() };
    delete onlyLat.longitude;
    const onlyLng = { ...validVenue() };
    delete onlyLng.latitude;

    expect((await create(onlyLat)).error.message).toBe("Latitude and longitude must be sent together");
    expect((await create(onlyLng)).error.message).toBe("Latitude and longitude must be sent together");
  });
});

describe("updateVenueValidator", () => {
  const update = (body, id = "1") => runValidators(updateVenueValidator, { params: { id }, body });

  test("accepts an empty update (the controller checks for at least one field)", async () => {
    expect((await update({})).error).toBeUndefined();
  });

  test("accepts and converts a partial update", async () => {
    const { error, req } = await update({ hourlyPrice: "450", name: " New name " });

    expect(error).toBeUndefined();
    expect(req.body).toMatchObject({ hourlyPrice: 450, name: "New name" });
  });

  test("ignores empty strings", async () => {
    expect((await update({ name: "", city: "" })).error).toBeUndefined();
  });

  test.each([
    [{ name: "A" }, "Name must be 2-60 characters"],
    [{ description: "short" }, "Description must be 10-1000 characters"],
    [{ sportCategory: "chess" }, "Sport category must be one of:"],
    [{ pitchSize: "x" }, "Pitch size must be one of:"],
    [{ surface: "x" }, "Surface must be one of:"],
    [{ hourlyPrice: "-1" }, "Hourly price must be a whole number between 1 and 100000"],
    [{ bookingDuration: "50" }, "Booking duration must be in steps of 30 minutes"],
    [{ neighborhood: "N" }, "Neighborhood must be 2-50 characters"],
    [{ streetAddress: "x" }, "Street address must be 5-150 characters"],
    [{ contactPhone: "1" }, "Contact phone must be a valid Egyptian mobile number"],
    [{ latitude: "10" }, "Latitude and longitude must be sent together"],
    [{ openingTime: "7:00" }, "Opening time must be in HH:MM (24-hour) format"],
    [{ closingTime: "x" }, "Closing time must be in HH:MM (24-hour) format"],
  ])("rejects %p", async (body, message) => {
    expect((await update(body)).error.message).toContain(message);
  });

  test("rejects a bad venue id", async () => {
    expect((await update({}, "0")).error.message).toBe("Invalid venue ID");
  });
});

describe("venueIdValidator", () => {
  test.each([
    ["1", undefined],
    ["0", "Invalid venue ID"],
    ["abc", "Invalid venue ID"],
  ])("id %p", async (id, message) => {
    const { error } = await runValidators(venueIdValidator, { params: { id } });
    expect(error?.message).toBe(message);
  });
});

describe("rejectVenueValidator", () => {
  test("accepts a reason", async () => {
    const { error } = await runValidators(rejectVenueValidator, {
      params: { id: "1" },
      body: { rejectionReason: "Photos are missing" },
    });
    expect(error).toBeUndefined();
  });

  test.each([
    [undefined, "Rejection reason is required"],
    ["bad", "Rejection reason must be 5-500 characters"],
  ])("rejects reason %p", async (rejectionReason, message) => {
    const { error } = await runValidators(rejectVenueValidator, { params: { id: "1" }, body: { rejectionReason } });
    expect(error.message).toBe(message);
  });
});
