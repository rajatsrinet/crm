import { describe, expect, it } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import authRoutes from "../../routes/authRoutes.js";
import User from "../../models/User.js";
import UserActivity from "../../models/UserActivity.js";
import { buildApp } from "../helpers/app.js";
import { fakeIo } from "../helpers/fakeIo.js";
import { createUser, DEFAULT_PASSWORD, tokenFor } from "../helpers/factories.js";

const app = buildApp({ "/api/auth": authRoutes });

const login = (email, password = DEFAULT_PASSWORD) =>
  request(app).post("/api/auth/login").send({ email, password });

const refreshCookie = (res) =>
  res.headers["set-cookie"].find((c) => c.startsWith("refreshToken=")).split(";")[0];

describe("POST /api/auth/login", () => {
  it("returns an access token, the public user profile and an httpOnly refresh cookie", async () => {
    const user = await createUser({ roles: ["manager"], name: "Asha" });

    const res = await login(user.email);

    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({ id: user._id.toString(), email: user.email, name: "Asha", roles: ["manager"] });
    expect(res.body.user).not.toHaveProperty("passwordHash");

    const claims = jwt.verify(res.body.accessToken, process.env.JWT_SECRET);
    expect(claims).toMatchObject({ id: user._id.toString(), email: user.email, roles: ["manager"] });

    const cookie = res.headers["set-cookie"].find((c) => c.startsWith("refreshToken="));
    expect(cookie).toMatch(/HttpOnly/i);
  });

  it("treats the email case-insensitively (the schema lowercases it, in queries too)", async () => {
    const user = await createUser();
    const res = await login(user.email.toUpperCase());
    expect(res.status).toBe(200);
  });

  it("returns 404 for an unknown email", async () => {
    const res = await login("nobody@example.test");
    expect(res.status).toBe(404);
  });

  it("returns 401 for a wrong password", async () => {
    const user = await createUser();
    const res = await login(user.email, "wrong-password");
    expect(res.status).toBe(401);
    expect(res.body).not.toHaveProperty("accessToken");
  });

  it("records an open login activity and notifies the admin and manager rooms", async () => {
    const user = await createUser();

    await login(user.email);

    const activity = await UserActivity.findOne({ userId: user._id, activityType: "login" });
    expect(activity).not.toBeNull();
    expect(activity.metadata.startTime).toBeDefined();
    expect(activity.metadata.endTime).toBeUndefined();

    const rooms = fakeIo.emitted.filter((e) => e.event === "new-activity").map((e) => e.room);
    expect(rooms).toEqual(expect.arrayContaining(["activity_admin", "activity_manager"]));
  });

  it("keeps at most 3 refresh tokens per user", async () => {
    const user = await createUser();

    for (let i = 0; i < 5; i += 1) {
      const res = await login(user.email);
      expect(res.status).toBe(200);
    }

    const stored = await User.findById(user._id);
    expect(stored.refreshTokens).toHaveLength(3);
  });
});

describe("POST /api/auth/refresh-token", () => {
  it("returns 401 without a refresh cookie", async () => {
    const res = await request(app).post("/api/auth/refresh-token");
    expect(res.status).toBe(401);
  });

  it("returns 403 for a refresh token that was never issued", async () => {
    const user = await createUser();
    const unknown = jwt.sign({ id: user._id.toString() }, process.env.JWT_SECRET, { expiresIn: "7d" });

    const res = await request(app).post("/api/auth/refresh-token").set("Cookie", `refreshToken=${unknown}`);

    expect(res.status).toBe(403);
  });

  it("issues a new access token and rotates the refresh token", async () => {
    const user = await createUser();
    const loginRes = await login(user.email);
    const oldCookie = refreshCookie(loginRes);

    const res = await request(app).post("/api/auth/refresh-token").set("Cookie", oldCookie);

    expect(res.status).toBe(200);
    expect(jwt.verify(res.body.accessToken, process.env.JWT_SECRET).id).toBe(user._id.toString());
    expect(refreshCookie(res)).not.toBe(oldCookie);

    // The old refresh token must no longer work.
    const replay = await request(app).post("/api/auth/refresh-token").set("Cookie", oldCookie);
    expect(replay.status).toBe(403);
  });
});

describe("logout", () => {
  it("POST /api/auth/auth/logout revokes the refresh token cookie", async () => {
    const user = await createUser();
    const cookie = refreshCookie(await login(user.email));

    const res = await request(app).post("/api/auth/auth/logout").set("Cookie", cookie);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    const stored = await User.findById(user._id);
    expect(stored.refreshTokens).toHaveLength(0);
  });

  // KNOWN BUG: the router declares "/auth/logout", so the real path is
  // /api/auth/auth/logout. The frontend (AuthContext.logout) calls
  // /api/auth/logout, which 404s, so every logout takes the error fallback.
  it.fails("is reachable at /api/auth/logout, the path the frontend calls", async () => {
    const res = await request(app).post("/api/auth/logout");
    expect(res.status).toBe(200);
  });

  // KNOWN BUG: the logout route has no authenticateToken middleware, so
  // req.user is never set and open activities (login session, lunch, meeting)
  // are never closed, even when the caller sends a valid access token.
  it.fails("closes the user's open login session", async () => {
    const user = await createUser();
    const cookie = refreshCookie(await login(user.email));

    await request(app)
      .post("/api/auth/auth/logout")
      .set("Cookie", cookie)
      .set("Authorization", `Bearer ${tokenFor(user)}`);

    const session = await UserActivity.findOne({ userId: user._id, activityType: "login" });
    expect(session.metadata.endTime).toBeDefined();
  });
});
