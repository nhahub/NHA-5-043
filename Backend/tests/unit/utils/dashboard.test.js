const {
  toDay,
  today,
  monthOf,
  previousMonth,
  lastDayOf,
  addDays,
  percentChange,
} = require("../../../src/utils/dashboard");
const { freezeTime } = require("../../helpers/time");

describe("toDay", () => {
  test("cuts a string to YYYY-MM-DD", () => {
    expect(toDay("2026-12-15T18:30:00.000Z")).toBe("2026-12-15");
    expect(toDay("2026-12-15")).toBe("2026-12-15");
  });

  test("formats a Date as its UTC day", () => {
    expect(toDay(new Date("2026-12-15T23:59:00Z"))).toBe("2026-12-15");
  });
});

describe("today", () => {
  test("returns the current local day", () => {
    freezeTime("2026-12-15T10:00:00Z");
    expect(today()).toBe("2026-12-15");
  });
});

describe("monthOf", () => {
  test("returns YYYY-MM", () => {
    expect(monthOf("2026-12-15")).toBe("2026-12");
  });
});

describe("previousMonth", () => {
  test.each([
    ["2026-12", "2026-11"],
    ["2026-03", "2026-02"],
    ["2026-01", "2025-12"],
  ])("%s -> %s", (month, expected) => {
    expect(previousMonth(month)).toBe(expected);
  });
});

describe("lastDayOf", () => {
  test.each([
    ["2026-12", "2026-12-31"],
    ["2026-11", "2026-11-30"],
    ["2026-02", "2026-02-28"],
    ["2028-02", "2028-02-29"],
  ])("%s -> %s", (month, expected) => {
    expect(lastDayOf(month)).toBe(expected);
  });
});

describe("addDays", () => {
  test.each([
    ["2026-12-15", 1, "2026-12-16"],
    ["2026-12-31", 1, "2027-01-01"],
    ["2026-03-01", -1, "2026-02-28"],
    ["2026-12-15", -7, "2026-12-08"],
    ["2026-12-15", 0, "2026-12-15"],
  ])("%s + %i -> %s", (day, count, expected) => {
    expect(addDays(day, count)).toBe(expected);
  });
});

describe("percentChange", () => {
  test("is null when there is nothing to compare to", () => {
    expect(percentChange(10, 0)).toBeNull();
  });

  test.each([
    [150, 100, 50],
    [50, 100, -50],
    [4, 3, 33.3],
    [100, 100, 0],
    [0, 5, -100],
  ])("from %i to %i -> %d%%", (now, before, expected) => {
    expect(percentChange(now, before)).toBe(expected);
  });
});
