import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import QuotationForm from "./QuotationForm";
import type { Quotation } from "@/types/quotation";

describe("QuotationForm", () => {
  it("fills title, documents and steps from the chosen service and submits numeric amounts", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<QuotationForm onSubmit={onSubmit} onCancel={vi.fn()} />);

    await user.type(screen.getByPlaceholderText("Select a service"), "company");
    await user.click(screen.getByText("Company Registration"));
    expect(screen.getByLabelText("Title *")).toHaveValue("Company Registration");

    await user.type(screen.getByLabelText("Base Amount (₹) *"), "1500.50");
    await user.click(screen.getByRole("button", { name: "Create Quotation" }));

    expect(onSubmit).toHaveBeenCalledOnce();
    const data = onSubmit.mock.calls[0][0];
    expect(data).toMatchObject({
      serviceKey: "company_registration",
      title: "Company Registration",
      baseAmount: 1500.5,
      gstPercent: 18,
      notes: "",
    });
    expect(data.steps.length).toBeGreaterThan(0);
    expect(Array.isArray(data.documents)).toBe(true);
  });

  it("filters the service list as you type and reports no matches", async () => {
    const user = userEvent.setup();
    render(<QuotationForm onSubmit={vi.fn()} onCancel={vi.fn()} />);

    await user.type(screen.getByPlaceholderText("Select a service"), "zzzz");

    expect(screen.getByText("No results found")).toBeInTheDocument();
  });

  it("submits 0% GST when the no-GST checkbox is ticked", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<QuotationForm onSubmit={onSubmit} onCancel={vi.fn()} />);

    await user.type(screen.getByLabelText("Title *"), "Custom");
    await user.type(screen.getByLabelText("Base Amount (₹) *"), "100");
    const gst = screen.getByLabelText("GST Percent *");
    await user.click(gst.parentElement!.querySelector('input[type="checkbox"]')!);
    expect(gst).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Create Quotation" }));

    expect(onSubmit.mock.calls[0][0].gstPercent).toBe(0);
  });

  it("prefills an existing quotation and normalizes partial document sections", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const quotation: Quotation = {
      _id: "q1",
      quotationNumber: "Q-001",
      title: "Society Registration",
      serviceKey: "society_registration",
      createdAt: "2026-01-01T00:00:00.000Z",
      baseAmount: 500,
      documents: { membersDetails: ["Aadhar card"] },
    };
    render(<QuotationForm quotation={quotation} onSubmit={onSubmit} onCancel={vi.fn()} />);

    expect(screen.getByLabelText("Title *")).toHaveValue("Society Registration");
    expect(screen.getByLabelText("Base Amount (₹) *")).toHaveValue(500);

    await user.click(screen.getByRole("button", { name: "Update Quotation" }));

    expect(onSubmit.mock.calls[0][0].documents).toEqual({
      membersDetails: ["Aadhar card"],
      societyDetails: [],
      witnessDetails: [],
    });
  });

  it("calls onCancel without submitting", async () => {
    const onSubmit = vi.fn();
    const onCancel = vi.fn();
    render(<QuotationForm onSubmit={onSubmit} onCancel={onCancel} />);

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onCancel).toHaveBeenCalledOnce();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
