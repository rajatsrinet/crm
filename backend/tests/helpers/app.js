import express from "express";
import cookieParser from "cookie-parser";
import errorHandler from "../../middleware/errorHandler.js";
import { fakeIo } from "./fakeIo.js";

/**
 * Builds an Express app the same way server.js does, but mounting only the
 * routers under test, without listening, connecting to MongoDB or starting cron.
 *
 * @param {Record<string, import("express").Router>} routers e.g. { "/api/tasks": taskRoutes }
 */
export const buildApp = (routers) => {
  const app = express();
  app.set("io", fakeIo);
  app.use(cookieParser());
  app.use(express.json());
  for (const [path, router] of Object.entries(routers)) {
    app.use(path, router);
  }
  app.use(errorHandler);
  return app;
};
