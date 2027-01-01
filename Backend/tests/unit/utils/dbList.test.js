// findPage builds the query; the mock database records what it asked for. That the
// SQL returns the same rows as the old in-memory ApiFeatures was checked against a
// real database with 5000 venues.
jest.mock("../../../src/prismaClient", () => require("../../helpers/mockDb").db);

const { db, resetDb, ops } = require("../../helpers/mockDb");
const { findPage, likePattern } = require("../../../src/utils/dbList");

const { Venue, Review } = db.orm.public;

const FILTERS = {
  sportCategory: "exact",
  city: "text",
  hourlyPrice: "number",
  rating: "number",
  facilities: "array",
  isActive: "boolean",
};
const OPTIONS = {
  model: "Venue",
  filters: FILTERS,
  search: ["name", "city"],
  sorts: ["name", "hourlyPrice", "rating", "createdAt"],
  defaultSort: "-createdAt",
};

beforeEach(resetDb);

const page = (query, options = {}) => findPage(Venue, query, { ...OPTIONS, ...options });
const where = () => ops(Venue, "where");
const raws = () => ops(Venue, "where.fns").filter((op) => op.path === "raw");
const sqlOf = (op) => op.args[0].join("?");

describe("filters", () => {
  test("exact: keeps the enum values given, case ignored", async () => {
    await page({ sportCategory: "Football,PADEL,cricket" });
    expect(where()).toEqual([{ path: "sportCategory.in", args: [["football", "padel"]] }]);
  });

  test("text: contains, case ignored, with % and _ taken literally", async () => {
    await page({ city: "50%_off" });
    expect(where()).toEqual([{ path: "city.ilike", args: ["%50\\%\\_off%"] }]);
  });

  test("number: equal, and each range operator", async () => {
    await page({ rating: "4", "rating[gte]": "2.5", "rating[lt]": "5" });
    expect(where()).toEqual([
      { path: "rating.eq", args: [4] },
      { path: "rating.gte", args: [2.5] },
      { path: "rating.lt", args: [5] },
    ]);
  });

  test("number on an Int column: a fraction becomes the integer bound that keeps the same rows", async () => {
    await page({ "hourlyPrice[gt]": "300.5", "hourlyPrice[lte]": "700.9" });
    expect(where()).toEqual([
      { path: "hourlyPrice.gt", args: [300] },
      { path: "hourlyPrice.lte", args: [700] },
    ]);
  });

  test("number on an Int column: a bound past the column's range matches every row", async () => {
    await page({ "hourlyPrice[lte]": "99999999999" });
    expect(where()).toEqual([{ path: "hourlyPrice.isNotNull", args: [] }]);
  });

  test("boolean: true or false", async () => {
    await page({ isActive: "false" });
    expect(where()).toEqual([{ path: "isActive.eq", args: [false] }]);
  });

  test("array: the list must hold every item, one parameter each", async () => {
    await page({ facilities: "water,parking" });
    expect(raws().map(sqlOf)).toEqual(['? @> ARRAY[?]::"Facility"[]', '? @> ARRAY[?]::"Facility"[]']);
    expect(raws().map((op) => op.args[2])).toEqual(["water", "parking"]);
  });

  test("'all' and empty values are ignored", async () => {
    await page({ sportCategory: "all", city: "" });
    expect(where()).toEqual([]);
  });

  test("a non-number is a 400 naming the field", async () => {
    await expect(page({ "hourlyPrice[gte]": "cheap" })).rejects.toMatchObject({
      statusCode: 400,
      message: "hourlyPrice[gte] must be a number",
    });
  });

  test.each([
    ["an enum value that does not exist", { sportCategory: "cricket" }],
    ["an unknown array item", { facilities: "water,pool" }],
    ["a boolean that is not true/false", { isActive: "yes" }],
    ["a fraction on an Int column", { hourlyPrice: "300.5" }],
    ["a lower bound past the Int range", { "hourlyPrice[gte]": "99999999999" }],
  ])("%s returns an empty page without asking the database", async (_, query) => {
    const result = await page(query);

    expect(Venue.all).not.toHaveBeenCalled();
    expect(result).toEqual({ items: [], meta: { page: 1, limit: 10, total: 0, totalPages: 0 } });
  });
});

describe("search", () => {
  test("matches any of the search fields, case ignored", async () => {
    await page({ search: "  Cairo_ " });

    const [search] = raws();
    expect(sqlOf(search)).toBe("(? ILIKE ? OR ? ILIKE ?)");
    expect(search.args.filter((arg) => typeof arg === "string")).toEqual(["%Cairo\\_%", "%Cairo\\_%"]);
  });

  test("likePattern escapes the LIKE wildcards and the escape character", () => {
    expect(likePattern("a%b_c\\d")).toBe("%a\\%b\\_c\\\\d%");
  });
});

describe("sort", () => {
  test("defaults to the given sort, with nulls last and the id as a tie-break", async () => {
    await page({});
    expect(ops(Venue, "orderBy")).toEqual([
      { path: "createdAt.desc", args: [{ nulls: "last" }] },
      { path: "id.desc", args: [] },
    ]);
  });

  test("sorts by several fields", async () => {
    await page({ sort: "rating,-hourlyPrice" });
    expect(ops(Venue, "orderBy").map((op) => op.path)).toEqual(["rating.asc", "hourlyPrice.desc", "id.desc"]);
  });

  test("an unknown sort field is a 400 listing the allowed ones", async () => {
    await expect(page({ sort: "password" })).rejects.toMatchObject({
      statusCode: 400,
      message: "You can only sort by: name, hourlyPrice, rating, createdAt",
    });
  });
});

describe("paging and counting", () => {
  test("a first page that is not full needs no count query", async () => {
    Venue.all.mockResolvedValueOnce([{ id: 1 }, { id: 2 }]);

    const { meta } = await page({});

    expect(Venue.limit).toHaveBeenCalledWith(10);
    expect(Venue.offset).toHaveBeenCalledWith(0);
    expect(Venue.aggregate).not.toHaveBeenCalled();
    expect(meta).toEqual({ page: 1, limit: 10, total: 2, totalPages: 1 });
  });

  test("a full first page asks the database for the total", async () => {
    Venue.all.mockResolvedValueOnce(Array.from({ length: 5 }, (_, i) => ({ id: i + 1 })));
    Venue.aggregate.mockResolvedValueOnce({ total: 12 });

    const { meta } = await page({ limit: "5" });

    expect(meta).toEqual({ page: 1, limit: 5, total: 12, totalPages: 3 });
  });

  test("a later page skips the earlier rows and counts in parallel", async () => {
    Venue.aggregate.mockResolvedValueOnce({ total: 45 });

    const { meta } = await page({ page: "3", limit: "20" });

    expect(Venue.offset).toHaveBeenCalledWith(40);
    expect(meta).toEqual({ page: 3, limit: 20, total: 45, totalPages: 3 });
  });

  test("limit stays between 1 and 100, and page is at least 1", async () => {
    await page({ page: "-2", limit: "500" });
    expect(Venue.limit).toHaveBeenCalledWith(100);
    expect(Venue.offset).toHaveBeenCalledWith(0);
  });
});

describe("rows", () => {
  test("maps each row, then picks the requested fields (always keeping id)", async () => {
    Venue.all.mockResolvedValueOnce([{ id: 1, name: "Arena", hourlyPrice: 300, photos: [] }]);

    const { items } = await page(
      { fields: "name" },
      { map: ({ photos, ...row }) => ({ ...row, imageUrl: null }) },
    );

    expect(items).toEqual([{ id: 1, name: "Arena" }]);
  });

  test("works for other models, e.g. a venue's reviews", async () => {
    await findPage(Review.where({ venueId: 1 }), { rating: "5" }, {
      model: "Review",
      filters: { rating: "number" },
      sorts: ["createdAt", "rating"],
      defaultSort: "-createdAt",
    });

    expect(ops(Review, "where")).toEqual([{ path: "rating.eq", args: [5] }]);
  });

  test("an unknown field in the filters is a programming error", async () => {
    await expect(page({ nope: "1" }, { filters: { nope: "text" } })).rejects.toThrow("Venue.nope is not a field");
  });
});
