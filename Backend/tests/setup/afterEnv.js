// The app logs every handled error. Keep the test output readable; tests can still
// assert on these spies (their calls are cleared before each test by `clearMocks`).
jest.spyOn(console, "log").mockImplementation(() => {});
jest.spyOn(console, "warn").mockImplementation(() => {});
jest.spyOn(console, "error").mockImplementation(() => {});

afterEach(() => {
  jest.useRealTimers();
});
