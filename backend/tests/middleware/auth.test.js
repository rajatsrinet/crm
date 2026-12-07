import { describe, expect, it, vi } from "vitest";
import jwt from "jsonwebtoken";
import { authenticateToken, requireAdmin } from "../../middleware/auth.js";

const mockRes = () => {
  const res = {};
  res.status = vi.fn(() => res);
  res.json = vi.fn(() => res);
  return res;
};

const sign = (payload, opts = {}) => jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: "1h", ...opts });

describe("authenticateToken", () => {
  it("rejects a request without a token with 401", () => {
    const req = { headers: {}, cookies: {} };
    const res = mockRes();
    const next = vi.fn();

    authenticateToken(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it("accepts a valid Bearer token and exposes the user with _id mirrored from id", () => {
    const req = { headers: { authorization: `Bearer ${sign({ id: "u1", roles: ["admin"] })}` }, cookies: {} };
    const res = mockRes();
    const next = vi.fn();

    authenticateToken(req, res, next);

    expect(next).toHaveBeenCalledOnce();
    expect(req.user).toMatchObject({ id: "u1", _id: "u1", roles: ["admin"] });
  });

  it("falls back to the accessToken cookie", () => {
    const req = { headers: {}, cookies: { accessToken: sign({ id: "u2", roles: ["client"] }) } };
    const next = vi.fn();

    authenticateToken(req, mockRes(), next);

    expect(next).toHaveBeenCalledOnce();
    expect(req.user.id).toBe("u2");
  });

  it("normalizes a legacy single `role` claim into a `roles` array", () => {
    const req = { headers: { authorization: `Bearer ${sign({ id: "u3", role: "manager" })}` }, cookies: {} };

    authenticateToken(req, mockRes(), vi.fn());

    expect(req.user.roles).toEqual(["manager"]);
  });

  it("rejects an expired token with 403", () => {
    const expired = sign({ id: "u4", roles: [] }, { expiresIn: -10 });
    const req = { headers: { authorization: `Bearer ${expired}` }, cookies: {} };
    const res = mockRes();
    const next = vi.fn();

    authenticateToken(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it("rejects a token signed with a different secret with 403", () => {
    const forged = jwt.sign({ id: "u5", roles: ["admin"] }, "attacker-secret");
    const req = { headers: { authorization: `Bearer ${forged}` }, cookies: {} };
    const res = mockRes();
    const next = vi.fn();

    authenticateToken(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });
});

describe("requireAdmin", () => {
  it("calls next for a user with the admin role among others", () => {
    const next = vi.fn();
    requireAdmin({ user: { roles: ["manager", "admin"] } }, mockRes(), next);
    expect(next).toHaveBeenCalledOnce();
  });

  it.each([[["manager"]], [["executive", "developer"]], [[]]])("returns 403 for roles %j", (roles) => {
    const res = mockRes();
    const next = vi.fn();
    requireAdmin({ user: { roles } }, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it("returns 403 when there is no authenticated user", () => {
    const res = mockRes();
    requireAdmin({}, res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(403);
  });
});
