// server.js starts the app as soon as it is required, so each test loads a fresh copy
// with the app and database mocked and process.exit stubbed.
let exit;

beforeEach(() => {
  jest.resetModules();
  exit = jest.spyOn(process, "exit").mockImplementation(() => {});
});

afterEach(() => {
  exit.mockRestore();
  process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/el3abha_test";
});

function startServer({ connect = jest.fn().mockResolvedValue() } = {}) {
  const server = { on: jest.fn() };
  const app = { listen: jest.fn((port, callback) => { callback(); return server; }) };
  jest.doMock("../../src/app", () => app);
  jest.doMock("../../src/prismaClient", () => ({ connect }));

  require("../../src/server");
  return { app, server, connect };
}

const flush = () => new Promise(setImmediate);

test("connects to the database, then listens on PORT", async () => {
  const { app, connect } = startServer();
  await flush();

  expect(connect).toHaveBeenCalled();
  expect(app.listen).toHaveBeenCalledWith("5999", expect.any(Function));
  expect(console.log).toHaveBeenCalledWith("Server is running on port 5999");
  expect(exit).not.toHaveBeenCalled();
});

test("logs the database host without the password", async () => {
  startServer();
  await flush();

  expect(console.log).toHaveBeenCalledWith("DB host:", "localhost", "port:", "5432");
});

test("exits when the database can't be reached", async () => {
  const { app } = startServer({ connect: jest.fn().mockRejectedValue(new Error("ECONNREFUSED")) });
  await flush();

  expect(app.listen).not.toHaveBeenCalled();
  expect(console.error).toHaveBeenCalledWith("Failed to connect to the database:", "ECONNREFUSED");
  expect(exit).toHaveBeenCalledWith(1);
});

test("exits when the HTTP server fails", async () => {
  const { server } = startServer();
  await flush();

  const [event, onError] = server.on.mock.calls[0];
  onError(new Error("EADDRINUSE"));

  expect(event).toBe("error");
  expect(exit).toHaveBeenCalledWith(1);
});

test("says so when DATABASE_URL is missing", async () => {
  delete process.env.DATABASE_URL;

  startServer();
  await flush();

  expect(console.log).toHaveBeenCalledWith("DATABASE_URL missing or invalid:", undefined);
});
