import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ProtectedRoute from "./ProtectedRoute";
import { useAuth } from "@/contexts/AuthContext";

vi.mock("@/contexts/AuthContext", () => ({ useAuth: vi.fn() }));

type AuthState = ReturnType<typeof useAuth>;

const setAuth = (state: Partial<AuthState>) => {
  vi.mocked(useAuth).mockReturnValue({
    user: null,
    isLoading: false,
    isAuthenticated: false,
    login: vi.fn(),
    logout: vi.fn(),
    updateUser: vi.fn(),
    ...state,
  });
};

const renderAt = (allowedRoles?: string[]) =>
  render(
    <MemoryRouter initialEntries={["/secret"]}>
      <Routes>
        <Route
          path="/secret"
          element={
            <ProtectedRoute allowedRoles={allowedRoles}>
              <p>Secret page</p>
            </ProtectedRoute>
          }
        />
        <Route path="/login" element={<p>Login page</p>} />
        <Route path="/unauthorized" element={<p>Unauthorized page</p>} />
      </Routes>
    </MemoryRouter>,
  );

const user = (roles: string[]) => ({ id: "1", email: "a@example.test", roles });

describe("ProtectedRoute", () => {
  beforeEach(() => vi.mocked(useAuth).mockReset());

  it("shows a spinner, not the page, while auth is loading", () => {
    setAuth({ isLoading: true });
    renderAt();
    expect(screen.queryByText("Secret page")).not.toBeInTheDocument();
    expect(screen.queryByText("Login page")).not.toBeInTheDocument();
  });

  it("redirects anonymous users to /login", () => {
    setAuth({ isAuthenticated: false });
    renderAt();
    expect(screen.getByText("Login page")).toBeInTheDocument();
  });

  it("renders the page for an authenticated user when no roles are required", () => {
    setAuth({ isAuthenticated: true, user: user(["client"]) });
    renderAt();
    expect(screen.getByText("Secret page")).toBeInTheDocument();
  });

  it("renders the page when any of the user's roles is allowed", () => {
    setAuth({ isAuthenticated: true, user: user(["executive", "manager"]) });
    renderAt(["admin", "manager"]);
    expect(screen.getByText("Secret page")).toBeInTheDocument();
  });

  it("redirects to /unauthorized when none of the user's roles is allowed", () => {
    setAuth({ isAuthenticated: true, user: user(["client"]) });
    renderAt(["admin"]);
    expect(screen.getByText("Unauthorized page")).toBeInTheDocument();
  });
});
