import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { SalesInvoice } from "@/modules/sales/services/sales-invoice.service";
import { PrintSheets } from "@/shared/print/PrintSheets";
import { buildPrintSheet } from "./sales-print-sheet";
import {
  suggestPrintTemplate,
  type SalesPrintTemplate,
} from "./sales-print-templates";

/** Bản in ra máy in của một hay nhiều chứng từ. */
const SalesInvoicePrint = ({
  invoices,
  template,
  onDone,
}: {
  invoices: SalesInvoice[];
  template: SalesPrintTemplate;
  onDone: () => void;
}) => (
  <PrintSheets
    sheets={invoices.map((item) => buildPrintSheet(item, template))}
    title="Toa hàng"
    onDone={onDone}
  />
);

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
    <SalesInvoicePrint
      template="BASIC"
      invoices={[invoice(2)]}
      onDone={() => {}}
    />,
  );
  expect(screen.getByText("Số: BH00001")).toBeInTheDocument();
  expect(cells()).toEqual(["", "2"]);
  rerender(
    <SalesInvoicePrint
      template="BASIC"
      invoices={[invoice(null)]}
      onDone={() => {}}
    />,
  );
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
    <SalesInvoicePrint
      template="BASIC"
      invoices={[{ ...base, totals }]}
      onDone={vi.fn()}
    />,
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

describe("bốn mẫu in toa hàng", () => {
  const totals = {
    goods_amount: 147000,
    invoice_discount_amount: 0,
    promo_order_amount: 0,
    vat_amount: 0,
    ck_bh_amount: 3000,
    ck_tt_amount: 0,
    promo_pay_now_amount: 0,
    freight_amount: 0,
    previous_debt: 0,
    total_payment: 147000,
    amount_due: 147000,
    amount_due_in_words: "Một trăm bốn mươi bảy nghìn đồng chẵn.",
  } as SalesInvoice["totals"];
  const document_ = (more: Partial<SalesInvoice["totals"]>) =>
    ({
      ...invoice(null),
      customer: { name: "Minh Phát", address: "Cầu Giấy, Hà Nội" },
      ck_tt_rate: 2,
      freight_boxes: 7,
      freight_per_box: 13000,
      lines: [
        {
          ...line,
          qty: 1,
          unit_price: 200000,
          promo_per_unit: 50000,
          net_unit_price: 147000,
          amount: 147000,
        },
      ],
      totals: { ...totals, ...more },
    }) as SalesInvoice;
  const sums = (
    template: SalesPrintTemplate,
    more: Partial<SalesInvoice["totals"]> = {},
  ) => {
    vi.stubGlobal("print", vi.fn());
    const { unmount } = render(
      <SalesInvoicePrint
        template={template}
        invoices={[document_(more)]}
        onDone={vi.fn()}
      />,
    );
    const rows = [...document.querySelectorAll(".si-print__sums tr")].map(
      (row) =>
        [...row.querySelectorAll("td:not([rowspan])")].map(
          (cell) => cell.textContent,
        ),
    );
    unmount();
    return rows;
  };
  const goods = ["Cộng tiền hàng (Đã trừ KM/CKBH):", "147.000"];
  const debt = ["Công nợ cũ:", "0"];
  const total = ["Tổng tiền thanh toán:", "147.000"];

  it("mỗi mẫu có đúng dòng của mình", () => {
    expect(sums("FREIGHT")).toEqual([
      goods,
      ["Hỗ trợ cước V/C:", "7", "13.000", "0"],
      debt,
      total,
    ]);
    expect(sums("TWO_CK")).toEqual([
      goods,
      ["Chiết khấu thanh toán:", "2%", "0"],
      debt,
      total,
    ]);
    expect(sums("ONE_CK")).toEqual([goods, debt, total]);
  });

  it("khoản tiền mẫu không nêu vẫn in thêm dòng, không để tổng bị lệch", () => {
    expect(
      sums("ONE_CK", {
        ck_tt_amount: 2940,
        freight_amount: 91000,
        previous_debt: 500000,
        amount_due: 553060,
      }),
    ).toEqual([
      goods,
      ["Chiết khấu thanh toán:", "2%", "2.940"],
      ["Hỗ trợ cước V/C:", "7", "13.000", "91.000"],
      ["Công nợ cũ:", "500.000"],
      ["Tổng tiền thanh toán:", "553.060"],
    ]);
  });

  it("tách cột KM và CK bán hàng; mẫu nào cũng có tên công ty và dòng địa chỉ riêng", () => {
    vi.stubGlobal("print", vi.fn());
    const props = { invoices: [document_({})], onDone: vi.fn() };
    const { rerender } = render(
      <SalesInvoicePrint template="ONE_CK" {...props} />,
    );
    const cells = [
      ...document.querySelectorAll(".si-print tbody:first-of-type td"),
    ].map((cell) => cell.textContent);
    expect(cells.slice(5)).toEqual([
      "200.000",
      "50.000",
      "3.000",
      "147.000",
      "147.000",
    ]);
    for (const template of ["ONE_CK", "BASIC"] as const) {
      rerender(<SalesInvoicePrint template={template} {...props} />);
      screen.getByText("CÔNG TY CỔ PHẦN THƯƠNG MẠI ĐIỆN MÁY HOA NAM");
      expect(screen.getByText("Địa chỉ:").parentElement).toHaveTextContent(
        "Địa chỉ:Cầu Giấy, Hà Nội",
      );
    }
  });

  it("KM gồm tiền và %: cột KM chỉ in phần tiền, phần % quy ra tiền ở CK bán hàng", () => {
    const row = (
      template: SalesPrintTemplate,
      cash: number | null | undefined,
    ) => {
      const invoice = document_({});
      Object.assign(invoice.lines[0], {
        unit_price: 150000,
        promo_per_unit: 52000,
        promo_cash_per_unit: cash,
        net_unit_price: 98000,
        amount: 98000,
      });
      return buildPrintSheet(invoice, template)
        .body[0].slice(5)
        .map((cell) => cell.text);
    };
    for (const template of ["FREIGHT", "TWO_CK", "ONE_CK"] as const)
      expect(row(template, 50000)).toEqual([
        "150.000",
        "50.000",
        "2.000",
        "98.000",
        "98.000",
      ]);
    // Chương trình chỉ giảm %: không có tiền KM.
    expect(row("ONE_CK", 0).slice(1, 3)).toEqual(["", "52.000"]);
    // Chứng từ lưu trước khi tách: giữ cách in cũ.
    expect(row("ONE_CK", null).slice(1, 3)).toEqual(["52.000", ""]);
  });

  it("gợi ý mẫu theo khoản tiền đang có trên chứng từ", () => {
    expect(suggestPrintTemplate(document_({ freight_amount: 1 }))).toBe(
      "FREIGHT",
    );
    expect(suggestPrintTemplate(document_({ ck_tt_amount: 1 }))).toBe("TWO_CK");
    expect(suggestPrintTemplate(document_({}))).toBe("ONE_CK");
    expect(suggestPrintTemplate(document_({ ck_bh_amount: 0 }))).toBe("BASIC");
  });
});
