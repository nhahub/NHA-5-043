// A fast, predictable stand-in for bcryptjs: "hashing" prefixes the text, so tests can
// tell a hashed value apart and still check the cost factor the code asked for.
module.exports = {
  hash: jest.fn(async (text) => `hashed:${text}`),
  hashSync: jest.fn((text) => `hashed:${text}`),
  compare: jest.fn(async (text, hash) => hash === `hashed:${text}`),
};
