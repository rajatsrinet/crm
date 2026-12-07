import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AxiosError, type AxiosResponse } from "axios";
import { toast } from "sonner";
import axiosInstance from "@/lib/axiosInstance";
import { AuthProvider, useAuth } from "./AuthContext";

vi.mock("@/lib/axiosInstance", () => ({ default: { post: vi.fn() } }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("howler", () => ({ Howl: vi.fn(() => ({ play: vi.fn() })), Howler: { ctx: null } }));

const playEmotion = vi.fn();
vi.mock("@/hooks/useAIEmotion", () => ({ useAIEmotion: () => ({ playEmotion }) }));

const post = vi.mocked(axiosInstance.post);

let auth: ReturnType<typeof useAuth>;
const Probe = () => {
  auth = useAuth();
  return <p>{auth.user ? `Signed in as ${auth.user.email}` : "Signed out"}</p>;
};

const renderProvider = () =>
  render(
    <MemoryRouter initialEntries={["/"]}>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<Probe />} />
          <Route path="/dashboard" element={<p>Dashboard page</p>} />
          <Route path="/login" element={<p>Login page</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );

const storedUser = { id: "u1", email: "asha@example.test", name: "Asha", roles: ["manager"] };

describe("AuthProvider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("starts signed out when nothing is stored", () => {
    renderProvider();
    expect(screen.getByText("Signed out")).toBeInTheDocument();
    expect(auth.isAuthenticated).toBe(false);
  });

  it("restores the session from localStorage", () => {
    localStorage.setItem("token", "abc");
    localStorage.setItem("user", JSON.stringify(storedUser));

    renderProvider();

    expect(screen.getByText("Signed in as asha@example.test")).toBeInTheDocument();
    expect(auth.isAuthenticated).toBe(true);
  });

  it("clears a corrupt stored user instead of crashing", () => {
    localStorage.setItem("token", "abc");
    localStorage.setItem("user", "{not json");
    vi.spyOn(console, "error").mockImplementation(() => {});

    renderProvider();

    expect(screen.getByText("Signed out")).toBeInTheDocument();
    expect(localStorage.getItem("token")).toBeNull();
    expect(localStorage.getItem("user")).toBeNull();
  });

  it("login stores the token and user, then navigates to the dashboard", async () => {
    post.mockResolvedValueOnce({ data: { accessToken: "new-token", user: storedUser } });
    renderProvider();

    await act(() => auth.login("asha@example.test", "secret"));

    expect(post).toHaveBeenCalledWith("/api/auth/login", { email: "asha@example.test", password: "secret" });
    expect(localStorage.getItem("token")).toBe("new-token");
    expect(JSON.parse(localStorage.getItem("user")!)).toEqual(storedUser);
    expect(await screen.findByText("Dashboard page")).toBeInTheDocument();
  });

  it("login shows the server's error message and rethrows", async () => {
    const error = new AxiosError("Request failed", "ERR_BAD_REQUEST", undefined, undefined, {
      status: 401,
      data: { message: "Invalid credentials" },
    } as AxiosResponse);
    post.mockRejectedValueOnce(error);
    vi.spyOn(console, "error").mockImplementation(() => {});
    renderProvider();

    await expect(act(() => auth.login("asha@example.test", "wrong"))).rejects.toBe(error);

    expect(toast.error).toHaveBeenCalledWith("Invalid credentials");
    expect(localStorage.getItem("token")).toBeNull();
    expect(screen.getByText("Signed out")).toBeInTheDocument();
  });

  it("updateUser merges into the user and persists it", async () => {
    localStorage.setItem("token", "abc");
    localStorage.setItem("user", JSON.stringify(storedUser));
    renderProvider();

    act(() => auth.updateUser({ name: "Asha R" }));

    await waitFor(() => expect(auth.user?.name).toBe("Asha R"));
    expect(JSON.parse(localStorage.getItem("user")!).name).toBe("Asha R");
  });

  describe("logout", () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["setTimeout"] });
    });
    afterEach(() => {
      // logout schedules a hard redirect; drop it so jsdom doesn't try to navigate.
      vi.clearAllTimers();
      vi.useRealTimers();
    });

    it("clears the session, plays the logout sound and reports finalized activities", async () => {
      localStorage.setItem("token", "abc");
      localStorage.setItem("user", JSON.stringify(storedUser));
      post.mockResolvedValueOnce({ data: { logoutConfirmation: { updatedActivities: ["a1", "a2"] } } });
      const refetch = vi.fn();
      window.addEventListener("activitiesRefetch", refetch);
      renderProvider();

      await act(() => auth.logout());

      expect(post).toHaveBeenCalledWith("/api/auth/logout");
      expect(localStorage.getItem("token")).toBeNull();
      expect(localStorage.getItem("user")).toBeNull();
      expect(screen.getByText("Signed out")).toBeInTheDocument();
      expect(playEmotion).toHaveBeenCalledWith("logout");
      expect(toast.success).toHaveBeenCalledWith(expect.stringContaining("Finalized 2 activities"));
      expect(refetch).toHaveBeenCalledOnce();
      window.removeEventListener("activitiesRefetch", refetch);
    });

    it("still signs out locally and goes to /login when the API call fails", async () => {
      localStorage.setItem("token", "abc");
      localStorage.setItem("user", JSON.stringify(storedUser));
      post.mockRejectedValueOnce(new Error("offline"));
      vi.spyOn(console, "error").mockImplementation(() => {});
      renderProvider();

      await act(() => auth.logout());

      expect(localStorage.getItem("token")).toBeNull();
      expect(toast.error).toHaveBeenCalled();
      expect(screen.getByText("Login page")).toBeInTheDocument();
    });
  });
});

describe("useAuth", () => {
  it("throws outside an AuthProvider", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Probe />)).toThrow("useAuth must be used within an AuthProvider");
  });
});
