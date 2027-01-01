// Uses the real bcrypt library (no mock), at the real cost.
const bcrypt = require("bcrypt");
const {
  SALT_ROUNDS,
  hashPassword,
  checkPassword,
  needsRehash,
  DUMMY_HASH,
} = require("../../../src/utils/password");

describe("password", () => {
  test("hashes with 10 rounds and checks the password", async () => {
    const hash = await hashPassword("Password123");

    expect(SALT_ROUNDS).toBe(10);
    expect(bcrypt.getRounds(hash)).toBe(10);
    expect(await checkPassword("Password123", hash)).toBe(true);
    expect(await checkPassword("wrong", hash)).toBe(false);
  });

  test("still accepts hashes saved with the old cost of 12", async () => {
    const oldHash = await bcrypt.hash("Password123", 12);
    expect(await checkPassword("Password123", oldHash)).toBe(true);
  });

  test("accepts a $2a$ hash, the prefix bcryptjs wrote", async () => {
    const hash = (await hashPassword("Password123")).replace(/^\$2b\$/, "$2a$");
    expect(await checkPassword("Password123", hash)).toBe(true);
  });

  test("asks for a new hash only when the cost differs", async () => {
    expect(needsRehash(await bcrypt.hash("x", 12))).toBe(true);
    expect(needsRehash(await hashPassword("x"))).toBe(false);
    expect(needsRehash("not a bcrypt hash")).toBe(false);
  });

  test("the dummy hash for unknown emails costs the same as a real one", () => {
    expect(bcrypt.getRounds(DUMMY_HASH)).toBe(SALT_ROUNDS);
  });
});
