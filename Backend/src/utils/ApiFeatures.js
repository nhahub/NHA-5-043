const AppError = require("./appError");

const COMPARE = {
  gte: (a, b) => a >= b,
  gt: (a, b) => a > b,
  lte: (a, b) => a <= b,
  lt: (a, b) => a < b,
};

function getValue(row, path) {
  return path.split(".").reduce((value, key) => (value == null ? value : value[key]), row);
}

function toDay(value) {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

function parseValue(text, type, field) {
  if (type === "number") {
    const number = Number(text);
    if (text === "" || Number.isNaN(number)) {
      throw new AppError("query.notNumber", 400, { field });
    }
    return number;
  }
  if (type === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    throw new AppError("query.notDate", 400, { field });
  }
  return text;
}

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

function compare(a, b) {
  if (a instanceof Date) a = a.getTime();
  if (b instanceof Date) b = b.getTime();
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b));
}

class ApiFeatures {
  constructor(list, query) {
    this.list = list;
    this.query = query;
    this.meta = undefined;
  }

  filter(filters) {
    for (const [field, type] of Object.entries(filters)) {
      const raw = this.query[field];
      if (raw !== undefined && raw !== "" && raw !== "all") {
        const text = String(raw);
        this.list = this.list.filter((row) => matches(getValue(row, field), text, type, field));
      }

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

  search(fields) {
    const text = String(this.query.search || "").trim().toLowerCase();
    if (!text) return this;
    this.list = this.list.filter((row) =>
      fields.some((field) => String(getValue(row, field) ?? "").toLowerCase().includes(text)),
    );
    return this;
  }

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
        throw new AppError("query.badSort", 400, { allowed: Object.keys(getters).join(", ") });
      }
    }

    this.list = [...this.list].sort((a, b) => {
      for (const key of keys) {
        const descending = key.startsWith("-");
        const get = getters[key.replace(/^-/, "")];
        const valueA = get(a);
        const valueB = get(b);
        if (valueA == null && valueB == null) continue;
        if (valueA == null) return 1;
        if (valueB == null) return -1;
        const result = compare(valueA, valueB);
        if (result !== 0) return descending ? -result : result;
      }
      return 0;
    });
    return this;
  }

  paginate(defaultLimit = 10) {
    const page = Math.max(1, Math.floor(Number(this.query.page)) || 1);
    const limit = Math.min(100, Math.max(1, Math.floor(Number(this.query.limit)) || defaultLimit));
    const start = (page - 1) * limit;

    this.meta = {
      page,
      limit,
      total: this.list.length,
      totalPages: Math.ceil(this.list.length / limit),
    };
    this.list = this.list.slice(start, start + limit);
    return this;
  }

  selectFields() {
    if (!this.query.fields) return this;

    const fields = String(this.query.fields).split(",").map((f) => f.trim()).filter(Boolean);
    if (this.list.length > 0) {
      const allowed = Object.keys(this.list[0]);
      const wrong = fields.filter((f) => !allowed.includes(f));
      if (wrong.length > 0) {
        throw new AppError("query.unknownFields", 400, {
          wrong: wrong.join(", "),
          allowed: allowed.join(", "),
        });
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
