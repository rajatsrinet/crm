import { describe, expect, it } from "vitest";
import request from "supertest";
import healthRoutes from "../../routes/healthRoutes.js";
import { buildApp } from "../helpers/app.js";

describe("GET /api/health", () => {
  it("reports ok with the database connected", async () => {
    const res = await request(buildApp({ "/api/health": healthRoutes })).get("/api/health");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: "ok", db: "connected" });
    expect(typeof res.body.uptime).toBe("number");
  });
});
