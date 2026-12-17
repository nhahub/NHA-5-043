const ApiFeatures = require("../../../src/utils/ApiFeatures");
const AppError = require("../../../src/utils/appError");

const ROWS = [
  {
    id: 1,
    name: "Alpha Arena",
    city: "Cairo",
    price: 300,
    date: "2026-12-01",
    active: true,
    tags: ["parking", "water"],
    venue: { city: "Giza" },
    rating: 4.5,
  },
  {
    id: 2,
    name: "Beta Courts",
    city: "Giza",
    price: 150,
    date: "2026-12-10",
    active: false,
    tags: ["water"],
    venue: { city: "Cairo" },
    rating: null,
  },
  {
    id: 3,
    name: "Gamma Field",
    city: "New Cairo",
    price: 500,
    date: new Date("2026-11-20T00:00:00Z"),
    active: true,
    tags: [],
    venue: { city: "Alex" },
    rating: 3,
  },
];

const ids = (features) => features.result().items.map((row) => row.id);
const run = (query) => new ApiFeatures(ROWS, query);

describe("ApiFeatures.filter", () => {
  test.each([
    ["exact, case-insensitive", { city: "exact" }, { city: "cairo" }, [1]],
    ["exact, comma-separated list", { city: "exact" }, { city: "Cairo,GIZA" }, [1, 2]],
    ["text contains", { city: "text" }, { city: "cairo" }, [1, 3]],
    ["number", { price: "number" }, { price: "150" }, [2]],
    ["date string", { date: "date" }, { date: "2026-12-10" }, [2]],
    ["date object", { date: "date" }, { date: "2026-11-20" }, [3]],
    ["boolean", { active: "boolean" }, { active: "true" }, [1, 3]],
    ["array has every item", { tags: "array" }, { tags: "water" }, [1, 2]],
    ["array has every item (several)", { tags: "array" }, { tags: "parking,water" }, [1]],
    ["nested field", { "venue.city": "text" }, { "venue.city": "cai" }, [2]],
    ["null values never match", { rating: "number" }, { rating: "3" }, [3]],
    ["unknown type keeps every row", { city: "something" }, { city: "x" }, [1, 2, 3]],
  ])("%s", (_, filters, query, expected) => {
    expect(ids(run(query).filter(filters))).toEqual(expected);
  });

  test.each([undefined, "", "all"])("ignores the filter when the value is %p", (value) => {
    expect(ids(run({ city: value }).filter({ city: "exact" }))).toEqual([1, 2, 3]);
  });

  test("rejects a number filter that is not a number", () => {
    expect(() => run({ price: "cheap" }).filter({ price: "number" })).toThrow(
      new AppError("price must be a number", 400),
    );
  });

  test("rejects a date filter that is not YYYY-MM-DD", () => {
    const act = () => run({ date: "12/10/2026" }).filter({ date: "date" });
    expect(act).toThrow("date must be a date like 2026-12-31");
    try {
      act();
    } catch (error) {
      expect(error.statusCode).toBe(400);
    }
  });

  test.each([
    [{ "price[gte]": "300" }, [1, 3]],
    [{ "price[gt]": "300" }, [3]],
    [{ "price[lte]": "300" }, [1, 2]],
    [{ "price[lt]": "300" }, [2]],
    [{ "price[gte]": "200", "price[lte]": "400" }, [1]],
  ])("number range %p", (query, expected) => {
    expect(ids(run(query).filter({ price: "number" }))).toEqual(expected);
  });

  test("date range compares by day, for strings and Date objects", () => {
    const query = { "date[gte]": "2026-11-20", "date[lt]": "2026-12-10" };
    expect(ids(run(query).filter({ date: "date" }))).toEqual([1, 3]);
  });

  test("a range drops rows with no value", () => {
    expect(ids(run({ "rating[gte]": "1" }).filter({ rating: "number" }))).toEqual([1, 3]);
  });

  test("rejects a range limit that is not a number", () => {
    expect(() => run({ "price[gt]": "x" }).filter({ price: "number" })).toThrow("price[gt] must be a number");
  });

  test("text filters ignore range operators", () => {
    expect(ids(run({ "city[gte]": "Z" }).filter({ city: "text" }))).toEqual([1, 2, 3]);
  });
});

describe("ApiFeatures.search", () => {
  test("matches any of the fields, case-insensitive and trimmed", () => {
    expect(ids(run({ search: "  CAIRO " }).search(["name", "city"]))).toEqual([1, 3]);
    expect(ids(run({ search: "beta" }).search(["name", "city"]))).toEqual([2]);
  });

  test("searches nested fields", () => {
    expect(ids(run({ search: "alex" }).search(["venue.city"]))).toEqual([3]);
  });

  test("does nothing without a search term", () => {
    expect(ids(run({}).search(["name"]))).toEqual([1, 2, 3]);
    expect(ids(run({ search: "   " }).search(["name"]))).toEqual([1, 2, 3]);
  });

  test("handles missing values", () => {
    expect(ids(run({ search: "4" }).search(["rating"]))).toEqual([1]);
  });
});

describe("ApiFeatures.sort", () => {
  test("uses the default sort when none is asked for", () => {
    expect(ids(run({}).sort(["price"], "-price"))).toEqual([3, 1, 2]);
  });

  test("sorts ascending and descending", () => {
    expect(ids(run({ sort: "price" }).sort(["price"], "name"))).toEqual([2, 1, 3]);
    expect(ids(run({ sort: "-name" }).sort(["name"], "price"))).toEqual([3, 2, 1]);
  });

  test("puts rows with no value last, in both directions", () => {
    expect(ids(run({ sort: "rating" }).sort(["rating"], "id"))).toEqual([3, 1, 2]);
    expect(ids(run({ sort: "-rating" }).sort(["rating"], "id"))).toEqual([1, 3, 2]);
  });

  test("sorts by several keys", () => {
    const rows = [
      { id: 1, group: "b", n: 2 },
      { id: 2, group: "a", n: 1 },
      { id: 3, group: "b", n: 1 },
    ];
    const result = new ApiFeatures(rows, { sort: "group, -n" }).sort(["group", "n"], "id");
    expect(ids(result)).toEqual([2, 1, 3]);
  });

  test("accepts custom getters", () => {
    const result = run({ sort: "cityLength" }).sort({ cityLength: (row) => row.city.length }, "id");
    expect(ids(result)).toEqual([2, 1, 3]);
  });

  test("rejects a field it can't sort by", () => {
    expect(() => run({ sort: "-password" }).sort(["name", "price"], "name")).toThrow(
      new AppError("You can only sort by: name, price", 400),
    );
  });

  test("does not change the original list", () => {
    const rows = [...ROWS];
    new ApiFeatures(rows, { sort: "-price" }).sort(["price"], "id");
    expect(rows).toEqual(ROWS);
  });

  // The ORM returns timestamps as Date objects. Compared as text they would sort by
  // weekday name ("Mon Dec 14 ..."), which is why these dates are picked: by name the
  // order would be Wed, Sat, Mon instead of Wed, Mon, Sat.
  test("sorts Date values by time", () => {
    const rows = [
      { id: 1, createdAt: new Date("2026-12-14T10:00:00Z") }, // Monday
      { id: 2, createdAt: new Date("2026-12-12T10:00:00Z") }, // Saturday
      { id: 3, createdAt: new Date("2026-12-16T10:00:00Z") }, // Wednesday
    ];
    expect(ids(new ApiFeatures(rows, {}).sort(["createdAt"], "-createdAt"))).toEqual([3, 1, 2]);
    expect(ids(new ApiFeatures(rows, {}).sort(["createdAt"], "createdAt"))).toEqual([2, 1, 3]);
  });
});

describe("ApiFeatures.paginate", () => {
  const many = Array.from({ length: 25 }, (_, i) => ({ id: i + 1 }));

  test("defaults to the first page of 10", () => {
    const { items, meta } = new ApiFeatures(many, {}).paginate().result();
    expect(items.map((r) => r.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(meta).toEqual({ page: 1, limit: 10, total: 25, totalPages: 3 });
  });

  test("returns the asked page", () => {
    const { items, meta } = new ApiFeatures(many, { page: "3", limit: "10" }).paginate().result();
    expect(items.map((r) => r.id)).toEqual([21, 22, 23, 24, 25]);
    expect(meta.page).toBe(3);
  });

  test("uses the default limit it was given", () => {
    const { meta } = new ApiFeatures(many, {}).paginate(5).result();
    expect(meta).toMatchObject({ limit: 5, totalPages: 5 });
  });

  test.each([
    [{ limit: "1000" }, 100],
    [{ limit: "0" }, 10],
    [{ limit: "-5" }, 1],
    [{ limit: "abc" }, 10],
    [{ limit: "2.9" }, 2],
  ])("limit %p becomes %i", (query, limit) => {
    expect(new ApiFeatures(many, query).paginate().result().meta.limit).toBe(limit);
  });

  test.each([
    [{ page: "0" }, 1],
    [{ page: "-2" }, 1],
    [{ page: "abc" }, 1],
  ])("page %p becomes %i", (query, page) => {
    expect(new ApiFeatures(many, query).paginate().result().meta.page).toBe(page);
  });

  test("a page past the end is empty", () => {
    const { items, meta } = new ApiFeatures(many, { page: "9" }).paginate().result();
    expect(items).toEqual([]);
    expect(meta.total).toBe(25);
  });

  test("meta is undefined until paginate runs", () => {
    expect(new ApiFeatures(many, {}).result().meta).toBeUndefined();
  });
});

describe("ApiFeatures.selectFields", () => {
  test("does nothing without a fields query", () => {
    expect(run({}).selectFields().result().items).toEqual(ROWS);
  });

  test("keeps only the asked fields, always with id", () => {
    const { items } = run({ fields: "name, price" }).selectFields().result();
    expect(items[0]).toEqual({ id: 1, name: "Alpha Arena", price: 300 });
  });

  test("works for rows without an id", () => {
    const { items } = new ApiFeatures([{ a: 1, b: 2 }], { fields: "b" }).selectFields().result();
    expect(items).toEqual([{ b: 2 }]);
  });

  test("rejects unknown fields and lists the allowed ones", () => {
    expect(() => run({ fields: "name,password" }).selectFields()).toThrow(
      /Unknown field\(s\): password\. You can use: id, name, city/,
    );
  });

  test("skips the check on an empty list", () => {
    expect(new ApiFeatures([], { fields: "anything" }).selectFields().result().items).toEqual([]);
  });
});

describe("ApiFeatures chaining", () => {
  test("filter, search, sort, paginate and select work together", () => {
    const { items, meta } = new ApiFeatures(ROWS, {
      active: "true",
      search: "a",
      sort: "-price",
      limit: "1",
      fields: "name",
    })
      .filter({ active: "boolean" })
      .search(["name"])
      .sort(["price"], "id")
      .paginate()
      .selectFields()
      .result();

    expect(items).toEqual([{ id: 3, name: "Gamma Field" }]);
    expect(meta).toEqual({ page: 1, limit: 1, total: 2, totalPages: 2 });
  });
});
