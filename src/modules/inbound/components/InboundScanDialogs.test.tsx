import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/test-utils";
import type { InboundLine } from "../types";
import { InboundPostedDialog, InboundShortDialog } from "./InboundScanDialogs";

const lines = [
  { id: "1", sku: "KP 90A6", expected: 180, scanned: 180 },
  { id: "2", sku: "KP 90A1", expected: 202, scanned: 150 },
] as InboundLine[];

function renderShort(misaConnected: boolean) {
  const onClose = vi.fn();
  const onConfirm = vi.fn();
  renderWithProviders(
    <InboundShortDialog
      lines={lines}
      misaConnected={misaConnected}
      pending={false}
      onClose={onClose}
      onConfirm={onConfirm}
    />,
  );
  return { onClose, onConfirm };
}

describe("InboundShortDialog", () => {
  it("names the SKUs whose quantity changes on MISA", () => {
    renderShort(true);
    expect(screen.getByText(/KP 90A1: 202 → 150.*52/)).toBeInTheDocument();
  });

  it("says nothing about MISA when no request was sent", () => {
    renderShort(false);
    expect(screen.queryByText(/MISA/)).not.toBeInTheDocument();
  });

  it("does not post when the user switches back to keep scanning", () => {
    const { onClose, onConfirm } = renderShort(false);
    fireEvent.change(screen.getByLabelText(/Lý do nhận thiếu/), {
      target: { value: "NCC giao thiếu" },
    });
    fireEvent.click(screen.getByLabelText(/Quay lại quét tiếp/));
    fireEvent.click(screen.getByRole("button", { name: "Ghi nhận thiếu" }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });
});

describe("InboundPostedDialog", () => {
  const props = {
    documentCode: "NK00125",
    quantity: 402,
    skuCount: 3,
    codeCount: 384,
    movementCodes: [],
    onClose: vi.fn(),
  };

  it("shows what happens on MISA after posting", () => {
    renderWithProviders(
      <InboundPostedDialog
        {...props}
        misa={{
          title: "Đề nghị MISA",
          body: "Không phải cập nhật",
          warning: false,
        }}
      />,
    );
    expect(screen.getByText("Không phải cập nhật")).toBeInTheDocument();
  });

  it("omits the MISA block for receipts that are not sent", () => {
    renderWithProviders(<InboundPostedDialog {...props} />);
    expect(screen.queryByText(/MISA/)).not.toBeInTheDocument();
  });
});
