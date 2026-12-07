import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Calendar } from "./calendar";

// These tests pin the react-day-picker v9 port: the v8 classNames/IconLeft
// props were silently ignored by v9, leaving the calendar unstyled.
describe("Calendar", () => {
  const january = new Date(2026, 0, 1);

  it("renders the month caption and the weekday header row", () => {
    const { container } = render(<Calendar defaultMonth={january} />);
    expect(screen.getByText("January 2026")).toBeInTheDocument();
    // v9 hides the weekday row from assistive tech, so query the DOM directly.
    expect(container.querySelectorAll("thead th")).toHaveLength(7);
  });

  it("applies the shadcn styles to the grid and day buttons", () => {
    // Days are only rendered as buttons when the calendar is selectable.
    render(<Calendar mode="single" defaultMonth={january} />);
    expect(screen.getByRole("grid")).toHaveClass("w-full", "border-collapse");
    expect(screen.getByText("20").closest("button")).toHaveClass("h-9", "w-9");
  });

  it("highlights the selected day", () => {
    render(<Calendar mode="single" selected={new Date(2026, 0, 15)} defaultMonth={january} />);
    const cell = screen.getByText("15").closest("td");
    expect(cell).toHaveClass("[&>button]:bg-primary");
    expect(screen.getByText("16").closest("td")).not.toHaveClass("[&>button]:bg-primary");
  });

  it("renders lucide chevrons in the navigation buttons and moves between months", async () => {
    render(<Calendar defaultMonth={january} />);
    const next = screen.getByRole("button", { name: /next month/i });
    expect(next.querySelector("svg.lucide-chevron-right")).not.toBeNull();
    expect(screen.getByRole("button", { name: /previous month/i }).querySelector("svg.lucide-chevron-left")).not.toBeNull();

    await userEvent.click(next);

    expect(screen.getByText("February 2026")).toBeInTheDocument();
  });

  it("calls onSelect with the clicked date", async () => {
    const onSelect = vi.fn();
    render(<Calendar mode="single" onSelect={onSelect} defaultMonth={january} />);

    await userEvent.click(screen.getByText("20"));

    const picked: Date = onSelect.mock.calls[0][0];
    expect([picked.getFullYear(), picked.getMonth(), picked.getDate()]).toEqual([2026, 0, 20]);
  });
});
