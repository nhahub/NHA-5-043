/**
 * In-memory stand-in for `src/prismaClient.js` (the Prisma ORM client).
 *
 * Every model (User, Venue, ...) is one object whose query-builder methods
 * (where, whereUnique, include, select, orderBy, limit, offset) return the model
 * itself, so any chain the controllers build works. The methods that end a chain
 * (first, all, aggregate, create, update, updateAll, delete) are jest.fn()s that a
 * test programs, e.g. `User.first.mockResolvedValueOnce(user)`.
 *
 * Callback arguments such as `(u) => u.passwordResetCode.eq(hash)` are run against a
 * recorder, and each call is stored in `model.ops`, so a test can check what a
 * query filtered on: `ops(User, "where")` -> [{ path: "passwordResetCode.eq", args: [hash] }].
 *
 * Raw SQL (`db.raw.sql`...``) builds a plan { sql, values }; `db.runtime().execute`
 * and `.query` are jest.fn()s, and `rawCalls()` lists the SQL text that was run.
 *
 * Usage in a test file:
 *   jest.mock("../../../src/prismaClient", () => require("../../helpers/mockDb").db);
 *   const { db, resetDb } = require("../../helpers/mockDb");
 *   beforeEach(resetDb);
 */

const MODELS = [
  "User",
  "Venue",
  "VenuePhoto",
  "Booking",
  "BlockedSlot",
  "Favorite",
  "Review",
  "ContactMessage",
];

const CHAIN_METHODS = ["where", "whereUnique", "include", "select", "orderBy", "limit", "offset"];

const TERMINAL_DEFAULTS = {
  first: () => null,
  all: () => [],
  aggregate: () => ({ total: 0 }),
  create: (data) => ({ id: 1, ...data }),
  update: (data) => ({ ...data }),
  updateAll: () => [],
  delete: () => undefined,
};

const recorders = new WeakSet();

// A callback the code passed in (not a recorded column passed back as a value).
const isCallback = (arg) => typeof arg === "function" && !recorders.has(arg);

function recorder(log, via, path = []) {
  const proxy = new Proxy(function () {}, {
    get(_, prop) {
      if (prop === "then" || typeof prop === "symbol") return undefined;
      return recorder(log, via, [...path, prop]);
    },
    apply(_, __, args) {
      log.push({ via, path: path.join("."), args });
      for (const arg of args) {
        if (isCallback(arg)) callWithRecorder(arg, log, via);
      }
      return recorder(log, via);
    },
  });
  recorders.add(proxy);
  return proxy;
}

// Callbacks get the row and, like the real client, a helpers object ({ fns }).
function callWithRecorder(callback, log, via) {
  return callback(recorder(log, via), { fns: recorder(log, `${via}.fns`) });
}

function createModel(name) {
  const model = { modelName: name, ops: [] };

  for (const method of CHAIN_METHODS) {
    model[method] = jest.fn((...args) => {
      // orderBy also takes a list of callbacks.
      for (const arg of args.flat()) {
        if (isCallback(arg)) callWithRecorder(arg, model.ops, method);
      }
      return model;
    });
  }

  for (const method of Object.keys(TERMINAL_DEFAULTS)) {
    model[method] = jest.fn();
  }

  return model;
}

const models = Object.fromEntries(MODELS.map((name) => [name, createModel(name)]));

const runtime = { execute: jest.fn(), query: jest.fn() };

// db.raw.sql`UPDATE ... ${id}` -> a plan holding the SQL text and its values.
const rawSql = (strings, ...values) => {
  const plan = { sql: strings.join("?").replace(/\s+/g, " ").trim(), values };
  return {
    affectedCount: () => ({ build: () => plan }),
    returnsRow: () => ({ build: () => plan }),
  };
};

const db = {
  connect: jest.fn(),
  orm: { public: models },
  raw: { sql: rawSql },
  runtime: () => runtime,
};

function resetDb() {
  db.connect.mockReset();
  db.connect.mockResolvedValue(undefined);
  runtime.execute.mockReset();
  runtime.execute.mockResolvedValue({ affectedRows: 1 });
  runtime.query.mockReset();
  runtime.query.mockResolvedValue([]);

  for (const model of Object.values(models)) {
    model.ops.length = 0;
    for (const method of CHAIN_METHODS) model[method].mockClear();
    for (const [method, makeDefault] of Object.entries(TERMINAL_DEFAULTS)) {
      model[method].mockReset();
      model[method].mockImplementation(async (data) => makeDefault(data));
    }
  }
}

/** The recorded callback calls of one chain method, e.g. ops(User, "where"). */
function ops(model, via) {
  return model.ops.filter((op) => op.via === via).map(({ path, args }) => ({ path, args }));
}

/** The raw SQL run through db.runtime().execute, as { sql, values }. */
function rawCalls() {
  return runtime.execute.mock.calls.map(([plan]) => plan);
}

resetDb();

module.exports = { db, models, resetDb, ops, rawCalls };
