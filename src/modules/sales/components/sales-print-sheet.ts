/**
 * Nội dung một toa hàng theo mẫu đã chọn, dùng chung cho bản in, bản xem trước, file PDF và
 * file Excel, để bốn nơi luôn ra cùng một phiếu. Ba mẫu đầu theo sheet "Toa hàng - mới" của file
 * "Mẫu cần làm.xlsx", mẫu bốn theo "Phiếu toa hàng - 2026.xlsx" thêm thuế GTGT.
 */
import type { SalesInvoice } from "@/modules/sales/services/sales-invoice.service";
import type { SalesPrintTemplate } from "./sales-print-templates";

export const COMPANY_NAME = "CÔNG TY CỔ PHẦN THƯƠNG MẠI ĐIỆN MÁY HOA NAM";

export interface SheetCell {
  text: string;
  /** Số thật của ô, để file Excel cộng và sửa được. */
  value?: number;
  align?: "center" | "right";
  colSpan?: number;
  rowSpan?: number;
}

export interface PrintSheet {
  /** Mẫu 1, 2, 3: chữ có chân, phần cộng tiền nằm liền trong bảng. */
  detail: boolean;
  company: string;
  title: string;
  date: string;
  no: string;
  customer: string;
  address: string;
  columnCount: number;
  head: SheetCell[][];
  body: SheetCell[][];
  /** Dòng cộng tiền liền trong bảng (mẫu 1, 2, 3). */
  sums: SheetCell[][];
  /** Dòng cộng tiền dưới bảng (mẫu 4). */
  totals: Array<{ label: string; cell: SheetCell; bold: boolean }>;
  words: string;
  signatures: string[];
}

type Line = SalesInvoice["lines"][number];

const vnd = (value: number) => Math.round(value).toLocaleString("vi-VN");
const qty = (value: number) =>
  value.toLocaleString("vi-VN", { maximumFractionDigits: 3 });

const text = (value: string, align?: SheetCell["align"]): SheetCell => ({
  text: value,
  align,
});
const money = (value: number): SheetCell => ({
  text: value < 0 ? `−${vnd(-value)}` : vnd(value),
  value: Math.round(value),
  align: "right",
});
const count = (value: number): SheetCell => ({
  text: qty(value),
  value,
  align: "right",
});
const empty: SheetCell = { text: "" };
/** Số 0 để trống cho dễ đọc. */
const moneyOrBlank = (value: number) => (value ? money(value) : empty);

/** Kho đã xuất thì in số thực giao, cho khớp với thành tiền. */
const delivered = (line: Line) => line.issued_qty ?? line.qty;
/** Số thùng chỉ đúng khi giao đủ số đặt. */
const boxes = (line: Line) =>
  line.box_qty && delivered(line) === line.qty ? count(line.box_qty) : empty;

/** Số tiền giảm trên một chiếc, tách khuyến mại và chiết khấu bán hàng. */
function perUnit(line: Line) {
  const off = line.unit_price - line.net_unit_price;
  const promo = Math.min(line.promo_per_unit, off);
  // Kiểu chiết khấu theo mặt hàng không có ck_bh_per_unit: phần giảm còn lại là chiết khấu.
  return { promo, discount: off - promo };
}

/** Tiêu đề hai tầng: Số lượng chia Thùng và Chiếc, các cột khác cao hai dòng. */
function head(after: string[]): SheetCell[][] {
  const tall = (label: string): SheetCell => ({ text: label, rowSpan: 2 });
  return [
    [
      ...["STT", "Tên hàng", "Đơn vị tính"].map(tall),
      { text: "Số lượng", colSpan: 2 },
      ...after.map(tall),
    ],
    [text("Thùng"), text("Chiếc")],
  ];
}

export function buildPrintSheet(
  invoice: SalesInvoice,
  template: SalesPrintTemplate,
): PrintSheet {
  const [year, month, day] = invoice.invoice_date.split("-");
  const common = {
    company: COMPANY_NAME,
    date: `Ngày ${Number(day)} tháng ${Number(month)} năm ${year}`,
    no: `Số: ${invoice.invoice_no}`,
    customer: invoice.customer.name,
    address: invoice.customer.address ?? "",
  };
  return template === "BASIC"
    ? { ...common, ...basicSheet(invoice) }
    : { ...common, ...detailSheet(invoice, template) };
}

type SheetContent = Omit<
  PrintSheet,
  "company" | "date" | "no" | "customer" | "address"
>;

function basicSheet(invoice: SalesInvoice): SheetContent {
  const t = invoice.totals;
  const pay = t.ck_tt_amount + t.promo_pay_now_amount;
  const totals: PrintSheet["totals"] = [];
  const add = (label: string, value: number, bold = false) =>
    totals.push({ label, cell: money(value), bold });
  add("Cộng tiền hàng (đã trừ KM, CK):", t.goods_amount);
  if (t.invoice_discount_amount)
    add("Chiết khấu hóa đơn:", -t.invoice_discount_amount);
  if (t.promo_order_amount)
    add("Khuyến mại trên tổng đơn:", -t.promo_order_amount);
  if (t.vat_amount) add("Thuế GTGT:", t.vat_amount);
  if (pay) add("Chiết khấu thanh toán:", -pay);
  if (t.freight_amount) add("Cước vận chuyển:", -t.freight_amount);
  add("Tổng tiền thanh toán:", t.total_payment, true);
  if (t.previous_debt) {
    add("Công nợ cũ:", t.previous_debt);
    add("Khách còn phải trả:", t.amount_due, true);
  }
  return {
    detail: false,
    title: "PHIẾU BÁN HÀNG (TOA HÀNG)",
    columnCount: 9,
    head: head(["Đơn giá", "Tiền chiết khấu", "Đơn giá sau CK", "Thành tiền"]),
    body: [
      ...invoice.lines.map((line) => [
        text(String(line.line_no)),
        text(`${line.sku_name}${line.is_gift ? " (hàng tặng)" : ""}`),
        text(line.unit ?? ""),
        boxes(line),
        count(delivered(line)),
        money(line.unit_price),
        money(line.gross_amount - line.amount),
        money(line.net_unit_price),
        money(line.amount),
      ]),
      ...invoice.other_gifts.map((gift, index) => [
        text(String(invoice.lines.length + index + 1)),
        text(`${gift.name} (quà tặng)`),
        text(gift.unit ?? ""),
        empty,
        count(gift.qty),
        money(0),
        empty,
        money(0),
        money(0),
      ]),
    ],
    sums: [],
    totals,
    words: `Số tiền bằng chữ: ${
      (t.previous_debt ? t.amount_due_in_words : t.total_payment_in_words) ?? ""
    }`,
    signatures: ["Bên mua hàng", "Người lập phiếu", "Bên bán hàng"],
  };
}

/** Mẫu 1, 2, 3: cột KM và CK bán hàng riêng, phần cộng tiền nằm liền trong bảng. */
function detailSheet(
  invoice: SalesInvoice,
  template: SalesPrintTemplate,
): SheetContent {
  const t = invoice.totals;
  const pay = t.ck_tt_amount + t.promo_pay_now_amount;
  // Mỗi dòng cộng: nhãn, các ô giữa (tỷ lệ, số thùng, tiền mỗi thùng), số tiền.
  const sums: Array<[label: string, middle: SheetCell[], amount: number]> = [
    ["Cộng tiền hàng (Đã trừ KM/CKBH):", [], t.goods_amount],
  ];
  if (t.invoice_discount_amount)
    sums.push(["Chiết khấu hóa đơn:", [], t.invoice_discount_amount]);
  if (t.promo_order_amount)
    sums.push(["Khuyến mại trên tổng đơn:", [], t.promo_order_amount]);
  if (t.vat_amount) sums.push(["Thuế GTGT:", [], t.vat_amount]);
  if (template === "TWO_CK" || pay)
    sums.push([
      "Chiết khấu thanh toán:",
      // Có thêm khuyến mại thanh toán ngay thì tỷ lệ không còn khớp số tiền.
      [
        text(
          t.promo_pay_now_amount ? "" : `${qty(invoice.ck_tt_rate)}%`,
          "right",
        ),
      ],
      pay,
    ]);
  if (template === "FREIGHT" || t.freight_amount)
    sums.push([
      "Hỗ trợ cước V/C:",
      [count(invoice.freight_boxes), money(invoice.freight_per_box)],
      t.freight_amount,
    ]);
  sums.push(
    ["Công nợ cũ:", [], t.previous_debt],
    ["Tổng tiền thanh toán:", [], t.amount_due],
  );
  return {
    detail: true,
    title: "TOA HÀNG",
    columnCount: 10,
    head: head([
      "Đơn giá",
      "Số tiền KM",
      "Số tiền CK bán hàng",
      "Đơn giá thanh toán",
      "Thành tiền",
    ]),
    body: [
      ...invoice.lines.map((line) => {
        const off = perUnit(line);
        return [
          text(String(line.line_no), "center"),
          text(
            `${line.sku_name}${
              line.is_gift ? " (Hàng khuyến mại không thu tiền)" : ""
            }`,
          ),
          text(line.unit ?? "", "center"),
          boxes(line),
          count(delivered(line)),
          moneyOrBlank(line.unit_price),
          moneyOrBlank(off.promo),
          moneyOrBlank(off.discount),
          moneyOrBlank(line.net_unit_price),
          moneyOrBlank(line.amount),
        ];
      }),
      ...invoice.other_gifts.map((gift, index) => [
        text(String(invoice.lines.length + index + 1), "center"),
        text(`${gift.name} (Quà tặng)`),
        text(gift.unit ?? "", "center"),
        empty,
        count(gift.qty),
        empty,
        empty,
        empty,
        empty,
        empty,
      ]),
    ],
    sums: sums.map(([label, middle, amount], index) => [
      ...(index === 0
        ? [
            {
              text: `Cộng thành tiền (Bằng chữ): ${t.amount_due_in_words ?? ""}`,
              colSpan: 5,
              rowSpan: sums.length,
            },
          ]
        : []),
      { text: label, colSpan: 4 - middle.length },
      ...middle,
      money(amount),
    ]),
    totals: [],
    words: "",
    signatures: ["Bên mua hàng", "Bên bán hàng"],
  };
}
