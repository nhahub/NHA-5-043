const AppError = require("./appError");

// Filtering, sorting, paging and selecting for every "get all" endpoint.
// It works on the list (array) the controller already loaded and turned into rows.
//
//   GET /venues?city=cairo&hourlyPrice[gte]=300&sort=-rating,name&fields=id,name&page=2&limit=10
//
//   const { items, meta } = new ApiFeatures(rows, req.query)
//     .filter({ city: "text", hourlyPrice: "number" })
//     .search(["name", "city"])
//     .sort(["name", "hourlyPrice", "rating"], "-rating")
//     .paginate()
//     .selectFields()      // always last: sort needs all the fields
//     .result();

// The filter types:
//   "exact"   ?sportCategory=football   or many: ?sportCategory=football,padel
//   "text"    ?city=cai                 (contains, upper/lower case doesn't matter)
//   "number"  ?hourlyPrice=600          or ?hourlyPrice[gte]=300&hourlyPrice[lte]=800
//   "date"    ?date=2026-12-10          or ?date[gte]=2026-12-01&date[lt]=2026-12-15
//   "boolean" ?isActive=true
//   "array"   ?facilities=parking,showers   (the row must have all of them)
// "all" means "no filter", so ?status=all returns everything.

const COMPARE = {
  gte: (a, b) => a >= b,
  gt: (a, b) => a > b,
  lte: (a, b) => a <= b,
  lt: (a, b) => a < b,
};

// getValue(row, "player.name") -> row.player.name
function getValue(row, path) {
  return path.split(".").reduce((value, key) => (value == null ? value : value[key]), row);
}

// "2026-12-03 10:00:00" or a Date -> "2026-12-03"
function toDay(value) {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

// Turns the text from the url into the type we compare with
function parseValue(text, type, field) {
  if (type === "number") {
    const number = Number(text);
    if (text === "" || Number.isNaN(number)) {
      throw new AppError(`${field} must be a number`, 400);
    }
    return number;
  }
  if (type === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    throw new AppError(`${field} must be a date like 2026-12-31`, 400);
  }
  return text;
}

// Does this row value match ?field=text ?
function matches(rowValue, text, type, field) {
  if (rowValue == null) return false;
  if (type === "exact") {
    const wanted = text.toLowerCase().split(",");
    return wanted.includes(String(rowValue).toLowerCase());
  }
  if (type === "text") return String(rowValue).toLowerCase().includes(text.toLowerCase());
  if (type === "number") return Number(rowValue) === parseValue(text, type, field);
  if (type === "date") return toDay(rowValue) === parseValue(text, type, field);
  if (type === "boolean") return String(rowValue) === text;
  if (type === "array") return text.split(",").every((item) => rowValue.includes(item));
  return true;
}

// Compares two values for sorting (numbers as numbers, the rest as text)
function compare(a, b) {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b));
}

class ApiFeatures {
  constructor(list, query) {
    this.list = list;
    this.query = query;
    this.meta = undefined;
  }

  // filters: { field: type }   e.g. { city: "text", hourlyPrice: "number" }
  filter(filters) {
    for (const [field, type] of Object.entries(filters)) {
      // ?city=cairo
      const raw = this.query[field];
      if (raw !== undefined && raw !== "" && raw !== "all") {
        const text = String(raw); // ?city=a&city=b arrives as ["a","b"] -> "a,b"
        this.list = this.list.filter((row) => matches(getValue(row, field), text, type, field));
      }

      // ?hourlyPrice[gte]=300  (only numbers and dates)
      if (type !== "number" && type !== "date") continue;
      for (const op of Object.keys(COMPARE)) {
        const limit = this.query[`${field}[${op}]`];
        if (limit === undefined) continue;
        const wanted = parseValue(String(limit), type, `${field}[${op}]`);
        this.list = this.list.filter((row) => {
          const value = getValue(row, field);
          if (value == null) return false;
          return COMPARE[op](type === "date" ? toDay(value) : Number(value), wanted);
        });
      }
    }
    return this;
  }

  // ?search=omar -> keeps rows where one of these fields contains "omar"
  search(fields) {
    const text = String(this.query.search || "").trim().toLowerCase();
    if (!text) return this;
    this.list = this.list.filter((row) =>
      fields.some((field) => String(getValue(row, field) ?? "").toLowerCase().includes(text)),
    );
    return this;
  }

  // ?sort=-hourlyPrice,name   ("-" means biggest / newest first)
  // sorts: ["name", "hourlyPrice"]  or  { date: (row) => `${row.date} ${row.startTime}` }
  sort(sorts, defaultSort) {
    const getters = {};
    if (Array.isArray(sorts)) {
      for (const name of sorts) getters[name] = (row) => getValue(row, name);
    } else {
      Object.assign(getters, sorts);
    }

    const keys = String(this.query.sort || defaultSort).split(",").map((k) => k.trim()).filter(Boolean);
    for (const key of keys) {
      if (!getters[key.replace(/^-/, "")]) {
        throw new AppError(`You can only sort by: ${Object.keys(getters).join(", ")}`, 400);
      }
    }

    this.list = [...this.list].sort((a, b) => {
      for (const key of keys) {
        const descending = key.startsWith("-");
        const get = getters[key.replace(/^-/, "")];
        const valueA = get(a);
        const valueB = get(b);
        if (valueA == null && valueB == null) continue;
        if (valueA == null) return 1; // empty values (no rating yet...) always go last
        if (valueB == null) return -1;
        const result = compare(valueA, valueB);
        if (result !== 0) return descending ? -result : result;
      }
      return 0;
    });
    return this;
  }

  // ?page=2&limit=10 -> items 11 to 20   (limit is 1 to 100, default 10)
  paginate(defaultLimit = 10) {
    const page = Math.max(1, Math.floor(Number(this.query.page)) || 1);
    const limit = Math.min(100, Math.max(1, Math.floor(Number(this.query.limit)) || defaultLimit));
    const start = (page - 1) * limit;

    this.meta = {
      page,
      limit,
      total: this.list.length, // "Showing 5 of 78"
      totalPages: Math.ceil(this.list.length / limit), // "Page 1 of 16"
    };
    this.list = this.list.slice(start, start + limit);
    return this;
  }

  // ?fields=id,name,hourlyPrice -> only these fields in every row ("id" is always kept)
  selectFields() {
    if (!this.query.fields) return this;

    const fields = String(this.query.fields).split(",").map((f) => f.trim()).filter(Boolean);
    if (this.list.length > 0) {
      const allowed = Object.keys(this.list[0]);
      const wrong = fields.filter((f) => !allowed.includes(f));
      if (wrong.length > 0) {
        throw new AppError(`Unknown field(s): ${wrong.join(", ")}. You can use: ${allowed.join(", ")}`, 400);
      }
    }

    this.list = this.list.map((row) => {
      const picked = "id" in row ? { id: row.id } : {};
      for (const field of fields) picked[field] = row[field];
      return picked;
    });
    return this;
  }

  result() {
    return { items: this.list, meta: this.meta };
  }
}

module.exports = ApiFeatures;
