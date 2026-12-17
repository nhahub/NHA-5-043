module.exports = {
  testEnvironment: "node",
  roots: ["<rootDir>/tests"],
  // Runs once in the parent process: pins the timezone so date logic is the same on every machine.
  globalSetup: "<rootDir>/tests/setup/globalSetup.js",
  // Runs in every test file before the code under test is loaded.
  setupFiles: ["<rootDir>/tests/setup/env.js"],
  setupFilesAfterEnv: ["<rootDir>/tests/setup/afterEnv.js"],
  clearMocks: true,
  collectCoverageFrom: [
    "src/**/*.js",
    // Swagger text, the generated ORM client and its one-line re-export are not app logic.
    "!src/docs/**",
    "!src/prisma/**",
    "!src/prismaClient.js",
  ],
  coverageReporters: ["text", "text-summary", "html"],
};
