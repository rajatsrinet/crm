import { afterAll, afterEach, beforeAll, inject, vi } from "vitest";
import mongoose from "mongoose";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-jwt-secret";
delete process.env.ACCESS_TOKEN_SECRET;
delete process.env.REFRESH_TOKEN_SECRET;

// Controllers lazily `import('../server.js')` to reach Socket.IO. Importing the
// real module would connect to the production DB, listen on a port and start
// cron, so tests get a recording stub instead.
vi.mock("../server.js", async () => {
  const { fakeIo } = await import("./helpers/fakeIo.js");
  return { io: fakeIo };
});

// Keep winston from writing logs/ files and from cluttering test output.
vi.mock("../utils/logger.js", () => {
  const noop = () => {};
  return { default: { info: noop, warn: noop, error: noop, debug: noop, add: noop } };
});

// The controllers log heavily with console.log; silence it unless debugging.
if (!process.env.DEBUG_TESTS) {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
}

beforeAll(async () => {
  const dbName = `crm_test_${process.pid}_${Math.random().toString(36).slice(2, 8)}`;
  await mongoose.connect(inject("mongoUri"), { dbName });
});

afterEach(async () => {
  const { fakeIo } = await import("./helpers/fakeIo.js");
  fakeIo.reset();
  const collections = await mongoose.connection.db.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
