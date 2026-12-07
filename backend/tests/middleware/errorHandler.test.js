import { afterEach, describe, expect, it, vi } from "vitest";
import errorHandler from "../../middleware/errorHandler.js";

const run = (err) => {
  const res = { status: vi.fn(() => res), json: vi.fn(() => res) };
  const req = { url: "/x", method: "GET", ip: "127.0.0.1", get: () => "agent" };
  errorHandler(err, req, res, vi.fn());
  return res;
};

describe("errorHandler", () => {
  const originalEnv = process.env.NODE_ENV;
  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
  });

  it("uses the error's status code and includes details outside production", () => {
    const err = Object.assign(new Error("Not here"), { status: 404 });
    const res = run(err);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: false, message: "Not here", stack: expect.any(String) }));
  });

  it("defaults to 500", () => {
    const res = run(new Error("boom"));
    expect(res.status).toHaveBeenCalledWith(500);
  });

  it("hides the message and stack in production", () => {
    process.env.NODE_ENV = "production";
    const res = run(new Error("secret internals"));
    const body = res.json.mock.calls[0][0];
    expect(body.message).toBe("Internal Server Error");
    expect(body).not.toHaveProperty("stack");
  });
});
