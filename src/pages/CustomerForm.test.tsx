import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import CustomerForm from "./CustomerForm";

vi.mock("@/components/layout/DashboardLayout", () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const fillValidForm = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.type(screen.getByLabelText("Full Name *"), "Asha Rao");
  await user.type(screen.getByLabelText("Email Address *"), "asha@example.test");
  await user.type(screen.getByLabelText("Phone Number *"), "9876543210");
  await user.type(screen.getByLabelText("Address *"), "12 MG Road, Pune");
  await user.click(screen.getByRole("combobox"));
  await user.click(await screen.findByRole("option", { name: "NGO Registration" }));
};

describe("CustomerForm", () => {
  beforeEach(() => vi.clearAllMocks());

  it("offers the three service types the schema accepts", async () => {
    const user = userEvent.setup();
    render(<CustomerForm />);

    await user.click(screen.getByRole("combobox"));

    const options = within(await screen.findByRole("listbox")).getAllByRole("option");
    expect(options.map((o) => o.textContent)).toEqual(["Company Registration", "NGO Registration", "Trademark Filing"]);
  });

  it("shows validation errors for an empty submission", async () => {
    const user = userEvent.setup();
    render(<CustomerForm />);

    await user.click(screen.getByRole("button", { name: /submit/i }));

    expect(await screen.findByText("Name must be at least 2 characters")).toBeInTheDocument();
    expect(screen.getByText("Invalid email address")).toBeInTheDocument();
    expect(screen.getByText("Please select a service type")).toBeInTheDocument();
  });

  it("rejects a phone number with non-digits", async () => {
    const user = userEvent.setup();
    render(<CustomerForm />);

    await user.type(screen.getByLabelText("Phone Number *"), "98765-43210");
    await user.click(screen.getByRole("button", { name: /submit/i }));

    expect(await screen.findByText("Phone number must contain only digits")).toBeInTheDocument();
  });

  it("requires an ID document once the fields are valid", async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    render(<CustomerForm />);

    await fillValidForm(user);
    await user.click(screen.getByRole("button", { name: /submit/i }));

    expect(toast.error).toHaveBeenCalledWith("Please upload an ID document");
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
