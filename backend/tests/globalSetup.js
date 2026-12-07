import { MongoMemoryServer } from "mongodb-memory-server";

/**
 * Starts one throwaway in-memory MongoDB for the whole run.
 * Each test file connects to its own database on it (see setup.js),
 * so tests never touch the real MONGO_URI.
 */
export default async function globalSetup({ provide }) {
  const mongod = await MongoMemoryServer.create();
  provide("mongoUri", mongod.getUri());
  return async () => {
    await mongod.stop();
  };
}
