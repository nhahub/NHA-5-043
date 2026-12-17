/**
 * In-memory stand-in for `src/prismaClient.js` (the Prisma ORM client).
 *
 * Every model (User, Venue, ...) is one object whose query-builder methods
 * (where, whereUnique, include, select, orderBy) return the model itself, so any
 * chain the controllers build works. The methods that end a chain
 * (first, all, create, update, updateAll, delete) are jest.fn()s that a test
 * programs, e.g. `User.first.mockResolvedValueOnce(user)`.
 *
 * Callback arguments such as `(u) => u.passwordResetCode.eq(hash)` are run against a
 * recorder, and each call is stored in `model.ops`, so a test can check what a
 * query filtered on: `ops(User, "where")` -> [{ path: "passwordResetCode.eq", args: [hash] }].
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

const CHAIN_METHODS = ["where", "whereUnique", "include", "select", "orderBy"];

const TERMINAL_DEFAULTS = {
  first: () => null,
  all: () => [],
  create: (data) => ({ id: 1, ...data }),
  update: (data) => ({ ...data }),
  updateAll: () => [],
  delete: () => undefined,
};

function recorder(log, via, path = []) {
  return new Proxy(function () {}, {
    get(_, prop) {
      if (prop === "then" || typeof prop === "symbol") return undefined;
      return recorder(log, via, [...path, prop]);
    },
    apply(_, __, args) {
      log.push({ via, path: path.join("."), args });
      for (const arg of args) {
        if (typeof arg === "function") arg(recorder(log, via));
      }
      return recorder(log, via);
    },
  });
}

function createModel(name) {
  const model = { modelName: name, ops: [] };

  for (const method of CHAIN_METHODS) {
    model[method] = jest.fn((...args) => {
      for (const arg of args) {
        if (typeof arg === "function") arg(recorder(model.ops, method));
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

const db = {
  connect: jest.fn(),
  orm: { public: models },
};

function resetDb() {
  db.connect.mockReset();
  db.connect.mockResolvedValue(undefined);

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

resetDb();

module.exports = { db, models, resetDb, ops };
