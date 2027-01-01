// The database version of ApiFeatures: reads the same query string (filters, search,
// sort, page, limit, fields) and gives the same errors and meta, but asks Postgres for
// only the rows of the page and the total count, instead of loading the whole table.
//
//   const { items, meta } = await findPage(Venue.where({ isActive: true }), req.query, {
//     model: "Venue",
//     filters: { city: "text", hourlyPrice: "number", facilities: "array" },
//     search: ["name", "city"],
//     sorts: ["name", "hourlyPrice"],
//     defaultSort: "-createdAt",
//     include: (venues) => venues.include("photos"),
//     map: (venue) => venue,
//   });
//
// Filter types, as in ApiFeatures:
//   exact   one of a comma list, case ignored      ?sportCategory=football,padel
//   text    contains, case ignored                 ?city=cai
//   number  equal, or a range with [gte|gt|lte|lt]  ?hourlyPrice[lte]=500
//   boolean "true" or "false"                      ?isActive=false
//   array   the list holds every item given        ?facilities=water,parking
const contract = require("../prisma/contract.json");
const AppError = require("./appError");
const ApiFeatures = require("./ApiFeatures");

const MODELS = contract.domain.namespaces.public.models;
const ENUMS = contract.storage.namespaces.public.entries.native_enum;

const INT_CODECS = ["pg/int2@1", "pg/int4@1", "pg/int8@1"];
const INT_LIMITS = { "pg/int2@1": 32767, "pg/int4@1": 2147483647, "pg/int8@1": Number.MAX_SAFE_INTEGER };
const RANGE_OPS = ["gte", "gt", "lte", "lt"];

// A filter that no row can match: the page is empty without asking the database.
const NOTHING = Symbol("nothing");

function fieldInfo(model, field) {
  const info = MODELS[model]?.fields?.[field];
  if (!info) throw new Error(`${model}.${field} is not a field`);
  const typeName = info.type.typeParams?.typeName;
  return {
    codecId: info.type.codecId,
    list: Boolean(info.many),
    enumType: typeName,
    enumValues: typeName ? ENUMS[typeName].members : undefined,
  };
}

// LIKE treats % and _ as wildcards and \ as the escape character.
const escapeLike = (text) => text.replace(/[\\%_]/g, (c) => `\\${c}`);
const likePattern = (text) => `%${escapeLike(text)}%`;

/**
 * A true/false SQL condition from pieces: a string is SQL written here, and
 * { value } is a column or a request value, sent to Postgres as a parameter.
 *   sqlCondition(fns, ["(", { value: row.name }, " ILIKE ", { value: "%a%" }, ")"])
 */
function sqlCondition(fns, pieces) {
  const strings = [""];
  const values = [];
  for (const piece of pieces) {
    if (typeof piece === "string") {
      strings[strings.length - 1] += piece;
    } else {
      values.push(piece.value);
      strings.push("");
    }
  }
  return fns.raw(Object.assign(strings, { raw: [...strings] }), ...values).returns("pg/bool@1");
}

// (a ILIKE p1 OR b ILIKE p2 ...), for pairs of [column, pattern].
const anyLike = (fns, pairs) =>
  sqlCondition(fns, [
    "(",
    ...pairs.flatMap(([column, pattern], i) => [i ? " OR " : "", { value: column }, " ILIKE ", { value: pattern }]),
    ")",
  ]);

function parseNumber(text, field) {
  const number = Number(text);
  if (text === "" || Number.isNaN(number)) {
    throw new AppError("query.notNumber", 400, { field });
  }
  return number;
}

// An Int column cannot take 10.5 or a number past its range, so turn the comparison
// into the integer one that keeps the same rows.
function intComparison(op, number, max) {
  const rounded = {
    eq: Number.isInteger(number) ? number : NaN,
    gte: Math.ceil(number),
    gt: Math.floor(number),
    lte: Math.floor(number),
    lt: Math.ceil(number),
  }[op];
  if (Number.isNaN(rounded)) return NOTHING;
  if (rounded > max) return op === "lte" || op === "lt" ? null : NOTHING;
  if (rounded < -max) return op === "gte" || op === "gt" ? null : NOTHING;
  return rounded;
}

function numberCondition(field, info, op, number) {
  let value = number;
  if (INT_CODECS.includes(info.codecId)) {
    value = intComparison(op, number, INT_LIMITS[info.codecId]);
    if (value === NOTHING) return NOTHING;
    if (value === null) return (row) => row[field].isNotNull(); // every row with a value
  } else if (!Number.isFinite(number)) {
    if ((op === "lte" || op === "lt") === number > 0) return (row) => row[field].isNotNull();
    return NOTHING;
  }
  return (row) => row[field][op](value);
}

// "football,Padel" -> ["football", "padel"]; values the enum does not have are dropped.
function enumMatches(info, text) {
  const wanted = text.toLowerCase().split(",");
  return info.enumValues.filter((value) => wanted.includes(value.toLowerCase()));
}

function filterCondition(model, field, type, text) {
  const info = fieldInfo(model, field);

  if (type === "exact") {
    if (info.enumValues) {
      const values = enumMatches(info, text);
      return values.length ? (row) => row[field].in(values) : NOTHING;
    }
    const values = text.split(",");
    return (row, { fns }) => anyLike(fns, values.map((value) => [row[field], escapeLike(value)]));
  }
  if (type === "text") return (row) => row[field].ilike(likePattern(text));
  if (type === "number") return numberCondition(field, info, "eq", parseNumber(text, field));
  if (type === "boolean") {
    if (text !== "true" && text !== "false") return NOTHING;
    return (row) => row[field].eq(text === "true");
  }
  if (type === "array") {
    const items = text.split(",");
    if (info.enumValues && items.some((item) => !info.enumValues.includes(item))) return NOTHING;
    // column @> ARRAY[item]::"Facility"[], one per item. The type name comes from the
    // contract, never from the request.
    const cast = info.enumType ? `"${info.enumType}"[]` : "text[]";
    return items.map((item) => (row, { fns }) =>
      sqlCondition(fns, [{ value: row[field] }, " @> ARRAY[", { value: item }, `]::${cast}`]),
    );
  }
  throw new Error(`Unknown filter type "${type}" for ${field}`);
}

function buildConditions(model, query, filters, searchFields) {
  const conditions = [];
  for (const [field, type] of Object.entries(filters)) {
    const raw = query[field];
    if (raw !== undefined && raw !== "" && raw !== "all") {
      conditions.push(filterCondition(model, field, type, String(raw)));
    }
    if (type !== "number") continue;
    for (const op of RANGE_OPS) {
      const limit = query[`${field}[${op}]`];
      if (limit === undefined) continue;
      const number = parseNumber(String(limit), `${field}[${op}]`);
      conditions.push(numberCondition(field, fieldInfo(model, field), op, number));
    }
  }

  const text = String(query.search || "").trim();
  if (text && searchFields.length) {
    const pattern = likePattern(text);
    conditions.push((row, { fns }) => anyLike(fns, searchFields.map((field) => [row[field], pattern])));
  }
  return conditions.flat();
}

function buildOrder(query, sorts, defaultSort) {
  const keys = String(query.sort || defaultSort).split(",").map((k) => k.trim()).filter(Boolean);
  for (const key of keys) {
    if (!sorts.includes(key.replace(/^-/, ""))) {
      throw new AppError("query.badSort", 400, { allowed: sorts.join(", ") });
    }
  }
  const order = keys.map((key) => {
    const field = key.replace(/^-/, "");
    return key.startsWith("-")
      ? (row) => row[field].desc({ nulls: "last" })
      : (row) => row[field].asc({ nulls: "last" });
  });
  // Rows with equal values keep a fixed order, so pages never repeat or skip a row.
  const last = keys[keys.length - 1];
  order.push(last && last.startsWith("-") ? (row) => row.id.desc() : (row) => row.id.asc());
  return order;
}

function pageOf(query, defaultLimit) {
  const page = Math.max(1, Math.floor(Number(query.page)) || 1);
  const limit = Math.min(100, Math.max(1, Math.floor(Number(query.limit)) || defaultLimit));
  return { page, limit, offset: (page - 1) * limit };
}

async function findPage(collection, query, options) {
  const {
    model,
    filters = {},
    search = [],
    sorts = [],
    defaultSort,
    defaultLimit = 10,
    include = (c) => c,
    map = (row) => row,
  } = options;

  const conditions = buildConditions(model, query, filters, search);
  const order = buildOrder(query, sorts, defaultSort);
  const { page, limit, offset } = pageOf(query, defaultLimit);

  let rows = [];
  let total = 0;
  if (!conditions.includes(NOTHING)) {
    const filtered = conditions.reduce((list, condition) => list.where(condition), collection);
    const pageRows = () => include(filtered).orderBy(order).limit(limit).offset(offset).all();
    const count = async () => (await filtered.aggregate((a) => ({ total: a.count() }))).total;

    if (page === 1) {
      rows = await pageRows();
      // A first page that is not full already holds every row, so the count is known.
      total = rows.length < limit ? rows.length : await count();
    } else {
      [rows, total] = await Promise.all([pageRows(), count()]);
    }
  }

  const meta = { page, limit, total, totalPages: Math.ceil(total / limit) };
  const { items } = new ApiFeatures(rows.map(map), query).selectFields().result();
  return { items, meta };
}

module.exports = { findPage, likePattern };
