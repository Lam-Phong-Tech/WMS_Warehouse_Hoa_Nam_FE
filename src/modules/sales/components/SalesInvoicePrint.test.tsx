import { expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { SalesInvoice } from "@/modules/sales/services/sales-invoice.service";
import { SalesInvoicePrint } from "./SalesInvoicePrint";

const line = {
  line_no: 1,
  sku_name: "Máy mài",
  unit: "Chiếc",
  box_qty: 1,
  qty: 4,
  unit_price: 1000,
  net_unit_price: 1000,
  gross_amount: 2000,
  amount: 2000,
  is_gift: false,
};
const invoice = (issued: number | null) =>
  ({
    id: String(issued),
    invoice_no: "BH00001",
    invoice_date: "2026-12-24",
    customer: { name: "Minh Phát" },
    lines: [{ ...line, issued_qty: issued }],
    other_gifts: [],
    totals: { goods_amount: 2000, total_payment: 2000 },
  }) as unknown as SalesInvoice;

it("phiếu xuất thiếu in số thực giao, chưa xuất in số đặt kèm số thùng", () => {
  vi.stubGlobal("print", vi.fn());
  const cells = () =>
    [
      ...document.querySelectorAll(
        ".si-print tbody tr:first-child td:nth-child(4), .si-print tbody tr:first-child td:nth-child(5)",
      ),
    ].map((cell) => cell.textContent);
  const { rerender } = render(
    <SalesInvoicePrint invoices={[invoice(2)]} onDone={() => {}} />,
  );
  expect(screen.getByText("Số: BH00001")).toBeInTheDocument();
  expect(cells()).toEqual(["", "2"]);
  rerender(<SalesInvoicePrint invoices={[invoice(null)]} onDone={() => {}} />);
  expect(cells()).toEqual(["1", "4"]);
});

it("KM tổng đơn in thành dòng riêng trước thuế, không lẫn vào chiết khấu thanh toán", () => {
  vi.stubGlobal("print", vi.fn());
  const base = invoice(null);
  const totals = {
    ...base.totals,
    promo_order_amount: 200,
    vat_amount: 180,
    ck_tt_amount: 0,
    promo_pay_now_amount: 0,
  };
  render(
    <SalesInvoicePrint invoices={[{ ...base, totals }]} onDone={vi.fn()} />,
  );
  const labels = [...document.querySelectorAll(".si-print dt")].map(
    (term) => term.textContent,
  );
  expect(labels.slice(1, 3)).toEqual([
    "Khuyến mại trên tổng đơn:",
    "Thuế GTGT:",
  ]);
  expect(labels).not.toContain("Chiết khấu thanh toán:");
});
