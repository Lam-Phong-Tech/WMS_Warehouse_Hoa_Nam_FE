import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { OutboundDetail } from "@/modules/outbound/services/alignedOutboundService";
import { OutboundPrintDialog } from "./OutboundPrintDialog";

const files = vi.hoisted(() => ({
  pdf: vi.fn().mockResolvedValue(new ArrayBuffer(1)),
}));
vi.mock("@/shared/print/print-pdf", () => ({ buildSheetsPdf: files.pdf }));

const detail = (code: string) =>
  ({
    document: { code, date: "2026-12-13", status: "POSTED" },
    lines: [
      {
        id: "l1",
        skuCode: "MB-750",
        skuName: "Máy bơm nước",
        unit: "Cái",
        expected: 1,
        scanned: 1,
      },
    ],
    itemMatches: [
      {
        id: "m1",
        lineId: "l1",
        serialNumber: "SN-0001",
        cartonCode: "THUNG-01",
        quantity: 1,
        status: "POSTED",
      },
    ],
  }) as unknown as OutboundDetail;

const open = (...codes: string[]) => {
  const print = vi.fn();
  vi.stubGlobal("print", print);
  const onClose = vi.fn();
  render(<OutboundPrintDialog details={codes.map(detail)} onClose={onClose} />);
  return { print, onClose, user: userEvent.setup() };
};
const preview = () => within(screen.getByRole("region", { name: "Xem trước" }));

describe("hộp chọn mẫu in phiếu xuất", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("mặc định mẫu có thực xuất, chọn mẫu nào thì xem trước đúng mẫu đó", async () => {
    const { user } = open("PX-01");
    expect(screen.getByRole("radio", { name: /Mẫu 1/ })).toBeChecked();
    expect(preview().getByText("Thực xuất")).toBeVisible();
    expect(preview().queryByText("SN-0001")).toBeNull();

    await user.click(screen.getByRole("radio", { name: /Mẫu 2/ }));
    expect(preview().queryByText("Thực xuất")).toBeNull();

    await user.click(screen.getByRole("radio", { name: /Mẫu 3/ }));
    expect(preview().getByText("THUNG-01")).toBeVisible();
    expect(preview().getByText("SN-0001")).toBeVisible();
  });

  it("dấu X ở góc phải đóng hộp, không in gì", async () => {
    const { user, print, onClose } = open("PX-01");
    await user.click(screen.getByRole("button", { name: "Đóng" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(print).not.toHaveBeenCalled();
  });

  it("in ra máy in đúng mẫu đã chọn rồi đóng hộp", async () => {
    const { user, print, onClose } = open("PX-01", "PX-02");
    await user.click(screen.getByRole("radio", { name: /Mẫu 3/ }));
    await user.click(screen.getByRole("button", { name: "In" }));
    const printed = document.querySelectorAll(".si-print-root > .si-print");
    expect(printed).toHaveLength(2);
    expect(printed[1]).toHaveTextContent("Số: PX-02");
    expect(printed[1]).toHaveTextContent("SN-0001");
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(print).toHaveBeenCalledTimes(1);
  });

  it("tải PDF mang tên theo mã phiếu", async () => {
    const names: string[] = [];
    URL.createObjectURL = vi.fn(() => "blob:x");
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      names.push(this.download);
    });
    const { user } = open("PX-01");
    await user.click(screen.getByRole("radio", { name: /PDF/ }));
    await user.click(screen.getByRole("button", { name: "Tải PDF" }));
    await waitFor(() => expect(names).toEqual(["Phieu-xuat-PX-01.pdf"]));
    expect(files.pdf.mock.calls[0][0]).toHaveLength(1);
  });
});
