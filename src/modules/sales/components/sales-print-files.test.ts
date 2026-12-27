import { readFileSync } from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import type { SalesInvoice } from "@/modules/sales/services/sales-invoice.service";
import { buildSheetsExcel } from "@/shared/print/print-excel";
import { buildSheetsPdf } from "@/shared/print/print-pdf";
import { buildPrintSheet } from "./sales-print-sheet";
import {
  SALES_PRINT_TEMPLATES,
  type SalesPrintTemplate,
} from "./sales-print-templates";

const line = {
  line_no: 1,
  sku_name: "Máy mài góc cầm tay",
  unit: "Chiếc",
  box_qty: 1,
  qty: 4,
  issued_qty: null,
  unit_price: 200000,
  promo_per_unit: 50000,
  net_unit_price: 147000,
  gross_amount: 800000,
  amount: 588000,
  is_gift: false,
};
const invoice = (no: string, lines = 1) =>
  ({
    id: no,
    invoice_no: no,
    invoice_date: "2026-12-24",
    customer: { name: "=Cửa hàng Minh Phát", address: "Cầu Giấy, Hà Nội" },
    ck_tt_rate: 2,
    freight_boxes: 7,
    freight_per_box: 13000,
    lines: Array.from({ length: lines }, (_, index) => ({
      ...line,
      line_no: index + 1,
    })),
    other_gifts: [],
    totals: {
      goods_amount: 588000,
      invoice_discount_amount: 0,
      promo_order_amount: 0,
      vat_amount: 0,
      ck_bh_amount: 12000,
      ck_tt_amount: 11760,
      promo_pay_now_amount: 0,
      freight_amount: 91000,
      previous_debt: 0,
      total_payment: 485240,
      amount_due: 485240,
      amount_due_in_words: "Bốn trăm tám mươi lăm nghìn đồng.",
      total_payment_in_words: "Bốn trăm tám mươi lăm nghìn đồng.",
    },
  }) as unknown as SalesInvoice;
const sheets = (template: SalesPrintTemplate, ...invoices: SalesInvoice[]) =>
  invoices.map((item) => buildPrintSheet(item, template));

const readExcel = async (data: ArrayBuffer) => {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(data);
  return book;
};
const cellsOf = (page: ExcelJS.Worksheet) => {
  const cells: Array<{ address: string; value: ExcelJS.CellValue }> = [];
  page.eachRow((row) =>
    row.eachCell((cell) => {
      if (cell.master === cell)
        cells.push({ address: cell.address, value: cell.value });
    }),
  );
  return cells;
};

describe("file Excel của toa hàng", () => {
  it("số tiền và số lượng là số thật, chữ người dùng nhập không thành công thức", async () => {
    const book = await readExcel(
      await buildSheetsExcel(sheets("TWO_CK", invoice("BH00001"))),
    );
    const page = book.getWorksheet("BH00001")!;
    const values = cellsOf(page).map((cell) => cell.value);
    expect(values).toContain("TOA HÀNG");
    expect(values).toContain("Tên khách hàng: =Cửa hàng Minh Phát");
    // Dòng hàng: đơn giá, KM, CK bán hàng, đơn giá thanh toán, thành tiền.
    expect(values).toEqual(
      expect.arrayContaining([1, 4, 200000, 50000, 3000, 147000, 588000]),
    );
    const total = cellsOf(page).find(
      (cell) => cell.value === "Tổng tiền thanh toán:",
    )!;
    const row = page.getRow(Number(total.address.replace(/\D/g, "")));
    expect(row.getCell(10).value).toBe(485240);
    expect(row.getCell(10).numFmt).toBe("#,##0");
  });

  it("số rất lớn vẫn vừa cột, không hiện ###", async () => {
    const big = invoice("BH00001");
    big.totals.amount_due = 616844400000;
    const book = await readExcel(await buildSheetsExcel(sheets("ONE_CK", big)));
    expect(
      book.getWorksheet("BH00001")!.getColumn(10).width,
    ).toBeGreaterThanOrEqual("616.844.400.000".length + 2);
  });

  it("nhiều chứng từ thì mỗi chứng từ một trang tính", async () => {
    const book = await readExcel(
      await buildSheetsExcel(
        sheets("BASIC", invoice("BH00001"), invoice("BH/00002")),
      ),
    );
    expect(book.worksheets.map((page) => page.name)).toEqual([
      "BH00001",
      "BH-00002",
    ]);
  });
});

describe("file PDF của toa hàng", () => {
  const fromDisk = async (url: string) =>
    readFileSync(
      path.join(process.cwd(), url.replace(/^.*?\/?src\//, "src/")),
    ).toString("base64");
  const pages = (data: ArrayBuffer) =>
    (
      Buffer.from(data)
        .toString("latin1")
        .match(/\/Type \/Page\b(?!s)/g) ?? []
    ).length;

  it("mẫu nào cũng tạo được, một chứng từ ngắn nằm gọn một trang", async () => {
    for (const template of SALES_PRINT_TEMPLATES)
      expect(
        pages(
          await buildSheetsPdf(sheets(template, invoice("BH00001")), fromDisk),
        ),
      ).toBe(1);
  });

  it("nhiều chứng từ thì mỗi chứng từ bắt đầu ở một trang mới, phiếu dài tự sang trang", async () => {
    expect(
      pages(
        await buildSheetsPdf(
          sheets("BASIC", invoice("BH00001"), invoice("BH00002")),
          fromDisk,
        ),
      ),
    ).toBe(2);
    expect(
      pages(
        await buildSheetsPdf(
          sheets("ONE_CK", invoice("BH00001", 90)),
          fromDisk,
        ),
      ),
    ).toBeGreaterThan(1);
  });
});
