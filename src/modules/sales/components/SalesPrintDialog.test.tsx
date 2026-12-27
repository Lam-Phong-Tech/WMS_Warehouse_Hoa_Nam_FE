import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { SalesInvoice } from "@/modules/sales/services/sales-invoice.service";
import { SalesPrintDialog } from "./SalesPrintDialog";

const files = vi.hoisted(() => ({ pdf: vi.fn(), excel: vi.fn() }));
vi.mock("@/shared/print/print-pdf", () => ({ buildSheetsPdf: files.pdf }));
vi.mock("@/shared/print/print-excel", async (original) => ({
  ...(await original<typeof import("@/shared/print/print-excel")>()),
  buildSheetsExcel: files.excel,
}));

const invoice = (no: string) =>
  ({
    id: no,
    invoice_no: no,
    invoice_date: "2026-12-24",
    customer: { name: "Minh Phát", address: "Hà Nội" },
    lines: [
      {
        line_no: 1,
        sku_name: "Máy mài",
        unit: "Chiếc",
        box_qty: 0,
        qty: 4,
        issued_qty: null,
        unit_price: 1000,
        promo_per_unit: 0,
        net_unit_price: 1000,
        gross_amount: 4000,
        amount: 4000,
        is_gift: false,
      },
    ],
    other_gifts: [],
    ck_tt_rate: 0,
    freight_boxes: 0,
    freight_per_box: 0,
    totals: { goods_amount: 4000, total_payment: 4000, amount_due: 4000 },
  }) as unknown as SalesInvoice;

const open = (...numbers: string[]) => {
  const print = vi.fn();
  vi.stubGlobal("print", print);
  const onClose = vi.fn();
  render(
    <SalesPrintDialog invoices={numbers.map(invoice)} onClose={onClose} />,
  );
  return { print, onClose, user: userEvent.setup() };
};
const preview = () => within(screen.getByRole("region", { name: "Xem trước" }));

describe("hộp Chọn mẫu in", () => {
  const names: string[] = [];
  beforeEach(() => {
    names.length = 0;
    files.pdf.mockReset().mockResolvedValue(new ArrayBuffer(1));
    files.excel.mockReset().mockResolvedValue(new ArrayBuffer(1));
    URL.createObjectURL = vi.fn(() => "blob:x");
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      names.push(this.download);
    });
  });

  it("mặc định in ra máy in theo mẫu đang chọn, xem trước đổi theo mẫu", async () => {
    const { user, print, onClose } = open("BH00001");
    preview().getByRole("heading", { name: "PHIẾU BÁN HÀNG (TOA HÀNG)" });
    await user.click(screen.getByRole("radio", { name: /Mẫu 1/ }));
    preview().getByRole("heading", { name: "TOA HÀNG" });
    preview().getByText("Hỗ trợ cước V/C:");
    await user.click(screen.getByRole("button", { name: "In" }));
    // Bản in là đúng mẫu đang xem trước.
    expect(
      document.querySelector(".si-print-root .si-print--detail"),
    ).toHaveTextContent("Hỗ trợ cước V/C:");
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(print).toHaveBeenCalledTimes(1);
    expect(names).toEqual([]);
  });

  it("chọn PDF hoặc Excel thì tải file mang số chứng từ rồi đóng hộp", async () => {
    const { user, print, onClose } = open("BH00001");
    await user.click(screen.getByRole("radio", { name: /PDF/ }));
    preview().getByText("BH00001.pdf");
    await user.click(screen.getByRole("button", { name: "Tải PDF" }));
    await waitFor(() => expect(names).toEqual(["BH00001.pdf"]));
    await user.click(screen.getByRole("radio", { name: /Excel/ }));
    preview().getByRole("columnheader", { name: "A" });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Tải Excel" })).toBeEnabled(),
    );
    await user.click(screen.getByRole("button", { name: "Tải Excel" }));
    await waitFor(() => expect(names).toEqual(["BH00001.pdf", "BH00001.xlsx"]));
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(print).not.toHaveBeenCalled();
  });

  it("nhiều chứng từ: lật xem từng phiếu, tải chung một file", async () => {
    const { user } = open("BH00001", "BH00002");
    preview().getByText("Số: BH00001");
    await user.click(preview().getByRole("button", { name: "Chứng từ sau" }));
    preview().getByText("Số: BH00002");
    await user.click(screen.getByRole("radio", { name: /PDF/ }));
    await user.click(screen.getByRole("button", { name: "Tải PDF" }));
    await waitFor(() => expect(names).toEqual(["Toa-hang-2-chung-tu.pdf"]));
    expect(files.pdf.mock.calls[0][0]).toHaveLength(2);
  });

  it("tạo file lỗi thì giữ hộp để bấm tải lại", async () => {
    files.excel.mockRejectedValue(new Error("mất mạng"));
    const { user, onClose } = open("BH00001");
    await user.click(screen.getByRole("radio", { name: /Excel/ }));
    await user.click(screen.getByRole("button", { name: "Tải Excel" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Tải Excel" })).toBeEnabled(),
    );
    expect(onClose).not.toHaveBeenCalled();
    expect(names).toEqual([]);
  });
});
