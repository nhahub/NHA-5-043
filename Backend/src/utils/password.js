// Password hashing in one place.
//
// `bcrypt` is the native library: it hashes on libuv's worker threads, so a login
// does not freeze the server for everyone else (bcryptjs ran on the main thread).
// Its hashes are the same $2a$/$2b$ format, so passwords saved by bcryptjs still work.
const bcrypt = require("bcrypt");

// 10 rounds takes about a quarter of the time of 12 and is OWASP's minimum for bcrypt.
const SALT_ROUNDS = 10;

const hashPassword = (plain) => bcrypt.hash(plain, SALT_ROUNDS);

const checkPassword = (plain, hash) => bcrypt.compare(plain, hash);

// Login compares against this when the email is unknown. Made once at startup.
const DUMMY_HASH = bcrypt.hashSync("dummy-password", SALT_ROUNDS);

/** True when a saved hash was made with a different cost (e.g. the old 12). */
const needsRehash = (hash) => {
  try {
    return bcrypt.getRounds(hash) !== SALT_ROUNDS;
  } catch {
    return false; // not a bcrypt hash: leave it alone
  }
};

module.exports = { SALT_ROUNDS, hashPassword, checkPassword, needsRehash, DUMMY_HASH };
