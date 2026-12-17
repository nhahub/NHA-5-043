const {
  toMinutes,
  toTime,
  getSlots,
  getBookingTimes,
  getPageStatus,
  venueMinutes,
  isSlotBlocked,
} = require("../../../src/utils/bookingTime");
const { freezeTime } = require("../../helpers/time");

const dayVenue = { openingTime: "08:00", closingTime: "12:00", bookingDuration: 60 };
const nightVenue = { openingTime: "18:00", closingTime: "02:00", bookingDuration: 60 };

describe("toMinutes / toTime", () => {
  test.each([
    ["00:00", 0],
    ["08:30", 510],
    ["23:59", 1439],
  ])("%s is %i minutes", (time, minutes) => {
    expect(toMinutes(time)).toBe(minutes);
    expect(toTime(minutes)).toBe(time);
  });

  test("toTime wraps past midnight", () => {
    expect(toTime(24 * 60)).toBe("00:00");
    expect(toTime(25 * 60 + 30)).toBe("01:30");
  });
});

describe("getSlots", () => {
  test("splits the opening hours into booking-length slots", () => {
    expect(getSlots(dayVenue)).toEqual([
      { start: 480, startTime: "08:00", endTime: "09:00" },
      { start: 540, startTime: "09:00", endTime: "10:00" },
      { start: 600, startTime: "10:00", endTime: "11:00" },
      { start: 660, startTime: "11:00", endTime: "12:00" },
    ]);
  });

  test("handles venues that close after midnight", () => {
    const slots = getSlots(nightVenue);

    expect(slots).toHaveLength(8);
    expect(slots[0]).toEqual({ start: 1080, startTime: "18:00", endTime: "19:00" });
    expect(slots.at(-1)).toEqual({ start: 1500, startTime: "01:00", endTime: "02:00" });
  });

  test("drops a last slot that would run past closing time", () => {
    const slots = getSlots({ ...dayVenue, bookingDuration: 90 });
    expect(slots.map((s) => s.startTime)).toEqual(["08:00", "09:30"]);
  });

  test("treats equal opening and closing times as open 24 hours", () => {
    const slots = getSlots({ openingTime: "06:00", closingTime: "06:00", bookingDuration: 120 });
    expect(slots).toHaveLength(12);
  });

  test.each([0, -30, undefined, null])("returns no slots for a booking duration of %p", (duration) => {
    expect(getSlots({ ...dayVenue, bookingDuration: duration })).toEqual([]);
  });
});

describe("getBookingTimes", () => {
  test("returns the start and end of a daytime booking", () => {
    const { start, end } = getBookingTimes({
      date: "2026-12-15",
      startTime: "18:00",
      endTime: "19:00",
      venue: { openingTime: "08:00" },
    });

    expect(start.toISOString()).toBe("2026-12-15T18:00:00.000Z");
    expect(end.toISOString()).toBe("2026-12-15T19:00:00.000Z");
  });

  test("puts an after-midnight booking on the next calendar day", () => {
    const { start, end } = getBookingTimes({
      date: new Date("2026-12-15T00:00:00Z"),
      startTime: "01:00",
      endTime: "02:00",
      venue: { openingTime: "18:00" },
    });

    expect(start.toISOString()).toBe("2026-12-16T01:00:00.000Z");
    expect(end.toISOString()).toBe("2026-12-16T02:00:00.000Z");
  });

  test("handles a booking that crosses midnight", () => {
    const { start, end } = getBookingTimes({
      date: "2026-12-15",
      startTime: "23:00",
      endTime: "00:00",
      venue: { openingTime: "18:00" },
    });

    expect(start.toISOString()).toBe("2026-12-15T23:00:00.000Z");
    expect(end.toISOString()).toBe("2026-12-16T00:00:00.000Z");
  });
});

describe("getPageStatus", () => {
  const booking = (overrides) => ({
    date: "2026-12-15",
    startTime: "18:00",
    endTime: "19:00",
    venue: { openingTime: "08:00" },
    ...overrides,
  });

  beforeEach(() => freezeTime("2026-12-15T18:30:00Z"));

  test.each(["pending", "cancelled", "rejected"])("returns %s bookings as they are", (status) => {
    expect(getPageStatus(booking({ status }))).toBe(status);
  });

  test("a confirmed booking that has ended is completed", () => {
    expect(getPageStatus(booking({ status: "confirmed", startTime: "16:00", endTime: "17:00" }))).toBe(
      "completed",
    );
  });

  test("a confirmed booking that is still going is upcoming", () => {
    expect(getPageStatus(booking({ status: "confirmed" }))).toBe("upcoming");
  });

  test("a confirmed booking in the future is upcoming", () => {
    expect(getPageStatus(booking({ status: "confirmed", date: "2026-12-20" }))).toBe("upcoming");
  });
});

describe("venueMinutes", () => {
  test("keeps times after opening as they are", () => {
    expect(venueMinutes("20:00", nightVenue)).toBe(1200);
  });

  test("moves times before opening to the next day", () => {
    expect(venueMinutes("01:00", nightVenue)).toBe(1500);
  });
});

describe("isSlotBlocked", () => {
  const slot = (startTime, venue = dayVenue) => ({ start: venueMinutes(startTime, venue) });

  test("is false when there are no blocks", () => {
    expect(isSlotBlocked(slot("09:00"), [], dayVenue)).toBe(false);
  });

  test("is true when a block overlaps the slot", () => {
    const blocks = [{ startTime: "09:30", endTime: "10:30" }];
    expect(isSlotBlocked(slot("09:00"), blocks, dayVenue)).toBe(true);
    expect(isSlotBlocked(slot("10:00"), blocks, dayVenue)).toBe(true);
  });

  test("is false when a block only touches the slot", () => {
    const blocks = [{ startTime: "10:00", endTime: "11:00" }];
    expect(isSlotBlocked(slot("09:00"), blocks, dayVenue)).toBe(false);
    expect(isSlotBlocked(slot("11:00"), blocks, dayVenue)).toBe(false);
  });

  test("handles blocks that cross midnight", () => {
    const blocks = [{ startTime: "23:00", endTime: "01:00" }];
    expect(isSlotBlocked(slot("23:00", nightVenue), blocks, nightVenue)).toBe(true);
    expect(isSlotBlocked(slot("00:00", nightVenue), blocks, nightVenue)).toBe(true);
    expect(isSlotBlocked(slot("01:00", nightVenue), blocks, nightVenue)).toBe(false);
    expect(isSlotBlocked(slot("22:00", nightVenue), blocks, nightVenue)).toBe(false);
  });
});
