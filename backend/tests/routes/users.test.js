import { describe, expect, it } from "vitest";
import request from "supertest";
import bcrypt from "bcryptjs";
import userRoutes from "../../routes/userRoutes.js";
import User from "../../models/User.js";
import { buildApp } from "../helpers/app.js";
import { authHeader, createUser, DEFAULT_PASSWORD } from "../helpers/factories.js";

const app = buildApp({ "/api/users": userRoutes });

describe("/api/users authentication", () => {
  it("rejects anonymous requests with 401", async () => {
    const res = await request(app).get("/api/users");
    expect(res.status).toBe(401);
  });
});

describe("GET /api/users", () => {
  it("lists users without password hashes or refresh tokens", async () => {
    const admin = await createUser({ roles: ["admin"] });
    await createUser({ roles: ["executive"] });

    const res = await request(app).get("/api/users").set(authHeader(admin));

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
    for (const u of res.body.data) {
      expect(u).not.toHaveProperty("passwordHash");
      expect(u).not.toHaveProperty("refreshTokens");
    }
  });
});

describe("GET /api/users/staff", () => {
  it("returns only managers and executives to an admin", async () => {
    const admin = await createUser({ roles: ["admin"] });
    const manager = await createUser({ roles: ["manager"] });
    const exec = await createUser({ roles: ["executive"] });
    await createUser({ roles: ["client"] });

    const res = await request(app).get("/api/users/staff").set(authHeader(admin));

    expect(res.status).toBe(200);
    expect(res.body.data.map((u) => u._id).sort()).toEqual([manager.id, exec.id].sort());
  });

  it("is forbidden for non-admins", async () => {
    const manager = await createUser({ roles: ["manager"] });
    const res = await request(app).get("/api/users/staff").set(authHeader(manager));
    expect(res.status).toBe(403);
  });
});

describe("POST /api/users", () => {
  it("creates a user with a lowercased email and the given roles", async () => {
    const admin = await createUser({ roles: ["admin"] });

    const res = await request(app)
      .post("/api/users")
      .set(authHeader(admin))
      .send({ name: "New Exec", email: "New.Exec@Example.TEST", roles: ["executive"] });

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ email: "new.exec@example.test", roles: ["executive"] });
    expect(res.body.data).not.toHaveProperty("passwordHash");
  });

  it("defaults roles to client and accepts a single role string", async () => {
    const admin = await createUser({ roles: ["admin"] });

    const a = await request(app).post("/api/users").set(authHeader(admin)).send({ name: "A", email: "a@example.test" });
    const b = await request(app).post("/api/users").set(authHeader(admin)).send({ name: "B", email: "b@example.test", roles: "manager" });

    expect(a.body.data.roles).toEqual(["client"]);
    expect(b.body.data.roles).toEqual(["manager"]);
  });

  it("returns 400 when name or email is missing", async () => {
    const admin = await createUser({ roles: ["admin"] });
    const res = await request(app).post("/api/users").set(authHeader(admin)).send({ email: "x@example.test" });
    expect(res.status).toBe(400);
  });

  it("returns 400 for a duplicate email", async () => {
    const admin = await createUser({ roles: ["admin"] });
    const existing = await createUser();
    const res = await request(app).post("/api/users").set(authHeader(admin)).send({ name: "Dup", email: existing.email });
    expect(res.status).toBe(400);
  });

  it("rejects a role outside the allowed set", async () => {
    const admin = await createUser({ roles: ["admin"] });
    const res = await request(app).post("/api/users").set(authHeader(admin)).send({ name: "X", email: "x@example.test", roles: ["superuser"] });
    expect(res.status).toBe(500);
    expect(await User.countDocuments({ email: "x@example.test" })).toBe(0);
  });
});

describe("PUT /api/users/:id", () => {
  it("updates name, roles and password", async () => {
    const admin = await createUser({ roles: ["admin"] });
    const target = await createUser({ roles: ["executive"] });

    const res = await request(app)
      .put(`/api/users/${target.id}`)
      .set(authHeader(admin))
      .send({ name: "Renamed", roles: ["manager"], password: "N3wPassword!" });

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ name: "Renamed", roles: ["manager"] });
    const stored = await User.findById(target._id);
    expect(await bcrypt.compare("N3wPassword!", stored.passwordHash)).toBe(true);
  });

  it("returns 404 for a missing user", async () => {
    const admin = await createUser({ roles: ["admin"] });
    const res = await request(app).put("/api/users/64b000000000000000000000").set(authHeader(admin)).send({ name: "x" });
    expect(res.status).toBe(404);
  });
});

describe("DELETE /api/users/:id", () => {
  it("deletes the user", async () => {
    const admin = await createUser({ roles: ["admin"] });
    const target = await createUser();

    const res = await request(app).delete(`/api/users/${target.id}`).set(authHeader(admin));

    expect(res.status).toBe(200);
    expect(await User.findById(target._id)).toBeNull();
  });
});

describe("PUT /api/users/:id/password", () => {
  it("changes the password when the current one is correct", async () => {
    const user = await createUser();
    const res = await request(app)
      .put(`/api/users/${user.id}/password`)
      .set(authHeader(user))
      .send({ currentPassword: DEFAULT_PASSWORD, newPassword: "An0therPass!" });

    expect(res.status).toBe(200);
    const stored = await User.findById(user._id);
    expect(await bcrypt.compare("An0therPass!", stored.passwordHash)).toBe(true);
  });

  it("returns 400 when the current password is wrong", async () => {
    const user = await createUser();
    const res = await request(app)
      .put(`/api/users/${user.id}/password`)
      .set(authHeader(user))
      .send({ currentPassword: "nope", newPassword: "An0therPass!" });
    expect(res.status).toBe(400);
  });
});

// KNOWN SECURITY BUGS: userRoutes only applies authenticateToken. Create,
// update and delete have no requireAdmin and the controllers do not check the
// caller, so any logged-in user, including a `client`, can manage accounts.
describe("authorization (known security gaps)", () => {
  it.fails("does not let a client create an admin account", async () => {
    const client = await createUser({ roles: ["client"] });
    const res = await request(app)
      .post("/api/users")
      .set(authHeader(client))
      .send({ name: "Evil", email: "evil@example.test", roles: ["admin"] });
    expect(res.status).toBe(403);
  });

  it.fails("does not let a client promote themselves to admin", async () => {
    const client = await createUser({ roles: ["client"] });
    await request(app).put(`/api/users/${client.id}`).set(authHeader(client)).send({ roles: ["admin"] });
    const stored = await User.findById(client._id);
    expect(stored.roles).toEqual(["client"]);
  });

  it.fails("does not let an executive reset the admin's password", async () => {
    const admin = await createUser({ roles: ["admin"] });
    const exec = await createUser({ roles: ["executive"] });
    await request(app).put(`/api/users/${admin.id}`).set(authHeader(exec)).send({ password: "Hijacked1!" });
    const stored = await User.findById(admin._id);
    expect(await bcrypt.compare("Hijacked1!", stored.passwordHash)).toBe(false);
  });

  it.fails("does not let an executive delete another user", async () => {
    const exec = await createUser({ roles: ["executive"] });
    const victim = await createUser({ roles: ["manager"] });
    await request(app).delete(`/api/users/${victim.id}`).set(authHeader(exec));
    expect(await User.findById(victim._id)).not.toBeNull();
  });
});
