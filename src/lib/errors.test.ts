import { describe, expect, it } from "vitest";
import { AxiosError, type AxiosResponse } from "axios";
import { getApiErrorDetails, getApiErrorMessage, getApiErrorStatus } from "./errors";

const axiosError = (status: number, data: unknown) =>
  new AxiosError("Request failed", "ERR_BAD_RESPONSE", undefined, undefined, {
    status,
    data,
    statusText: "",
    headers: {},
    config: {},
  } as AxiosResponse);

describe("getApiErrorMessage", () => {
  it("returns the server's message for an axios error", () => {
    expect(getApiErrorMessage(axiosError(400, { message: "Email taken" }), "fallback")).toBe("Email taken");
  });

  it("falls back when the response has no message", () => {
    expect(getApiErrorMessage(axiosError(500, {}), "fallback")).toBe("fallback");
  });

  it("falls back for a network error without a response", () => {
    expect(getApiErrorMessage(new AxiosError("Network Error"), "fallback")).toBe("fallback");
  });

  it.each([new Error("plain"), "string", null, undefined, { message: "looks like axios" }])(
    "falls back for the non-axios value %j",
    (value) => {
      expect(getApiErrorMessage(value, "fallback")).toBe("fallback");
    },
  );
});

describe("getApiErrorStatus", () => {
  it("returns the HTTP status of an axios error", () => {
    expect(getApiErrorStatus(axiosError(401, {}))).toBe(401);
  });

  it("returns undefined for other errors", () => {
    expect(getApiErrorStatus(new Error("x"))).toBeUndefined();
    expect(getApiErrorStatus(new AxiosError("Network Error"))).toBeUndefined();
  });
});

describe("getApiErrorDetails", () => {
  it("returns the response body when there is one", () => {
    expect(getApiErrorDetails(axiosError(422, { field: "email" }))).toEqual({ field: "email" });
  });

  it("returns the message when there is no response", () => {
    expect(getApiErrorDetails(new AxiosError("Network Error"))).toBe("Network Error");
  });

  it("returns non-axios errors unchanged", () => {
    const err = new Error("x");
    expect(getApiErrorDetails(err)).toBe(err);
  });
});
