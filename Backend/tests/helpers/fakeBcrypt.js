// A fast, predictable stand-in for bcrypt: "hashing" prefixes the text, so tests can
// tell a hashed value apart and still check the cost factor the code asked for.
// getRounds says 10 (the current cost); a test can make it 12 to act like an old hash.
module.exports = {
  hash: jest.fn(async (text) => `hashed:${text}`),
  hashSync: jest.fn((text) => `hashed:${text}`),
  compare: jest.fn(async (text, hash) => hash === `hashed:${text}`),
  getRounds: jest.fn(() => 10),
};
