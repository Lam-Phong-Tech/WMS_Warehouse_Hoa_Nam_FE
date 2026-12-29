/**
 * Nội dung toa hàng theo mẫu đã chọn. Ba mẫu đầu theo sheet "Toa hàng - mới" của file
 * "Mẫu cần làm.xlsx", mẫu bốn theo "Phiếu toa hàng - 2026.xlsx" thêm thuế GTGT.
 */
import {
  COMPANY_NAME,
  emptyCell,
  formatQty,
  qtyCell,
  quantityHead,
  sheetDate,
  textCell,
  type PrintSheet,
  type SheetCell,
  type SheetColumn,
} from "@/shared/print/print-sheet";
import type { SalesInvoice } from "@/modules/sales/services/sales-invoice.service";
import type { SalesPrintTemplate } from "./sales-print-templates";

type Line = SalesInvoice["lines"][number];

const vnd = (value: number) => Math.round(value).toLocaleString("vi-VN");
const money = (value: number): SheetCell => ({
  text: value < 0 ? `−${vnd(-value)}` : vnd(value),
  value: Math.round(value),
  align: "right",
});
/** Số 0 để trống cho dễ đọc. */
const moneyOrBlank = (value: number) => (value ? money(value) : emptyCell);

/** Kho đã xuất thì in số thực giao, cho khớp với thành tiền. */
const delivered = (line: Line) => line.issued_qty ?? line.qty;
/** Số thùng chỉ đúng khi giao đủ số đặt. */
const boxes = (line: Line) =>
  line.box_qty && delivered(line) === line.qty
    ? qtyCell(line.box_qty)
    : emptyCell;

/**
 * Số tiền giảm trên một chiếc. KM là phần giảm bằng tiền của chương trình; phần giảm theo %
 * (của chương trình hoặc của dòng) quy ra tiền nằm ở CK bán hàng. Hai số cộng lại luôn bằng
 * đơn giá trừ đơn giá thanh toán.
 */
function perUnit(line: Line) {
  const off = line.unit_price - line.net_unit_price;
  // Chứng từ lưu trước khi tách hai phần chỉ có số gộp KM/chiếc.
  const promo = Math.min(
    line.promo_cash_per_unit ?? line.promo_per_unit,
    line.promo_per_unit,
    off,
  );
  // Kiểu chiết khấu theo mặt hàng không có ck_bh_per_unit: phần giảm còn lại là chiết khấu.
  return { promo, discount: off - promo };
}

const MONEY: SheetColumn = { excel: 13, min: 17 };
/** STT, tên hàng, đơn vị tính, thùng, chiếc rồi tới các cột tiền. */
const columns = (moneyColumns: number): SheetColumn[] => [
  { excel: 5 },
  { excel: 30, name: true },
  { excel: 8 },
  { excel: 8 },
  { excel: 8 },
  ...Array.from({ length: moneyColumns }, () => MONEY),
];
const head = (after: string[]) =>
  quantityHead(["STT", "Tên hàng", "Đơn vị tính"], after);

export function buildPrintSheet(
  invoice: SalesInvoice,
  template: SalesPrintTemplate,
): PrintSheet {
  const { customer } = invoice;
  const common = {
    company: COMPANY_NAME,
    date: sheetDate(invoice.invoice_date),
    code: invoice.invoice_no,
    facts: [
      { label: "Tên khách hàng:", value: customer.name, bold: true },
      ...(customer.address
        ? [{ label: "Địa chỉ:", value: customer.address }]
        : []),
    ],
  };
  return template === "BASIC"
    ? { ...common, ...basicSheet(invoice) }
    : { ...common, ...detailSheet(invoice, template) };
}

type SheetContent = Omit<PrintSheet, "company" | "date" | "code" | "facts">;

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
    look: "plain",
    title: "PHIẾU BÁN HÀNG (TOA HÀNG)",
    columns: columns(4),
    head: head(["Đơn giá", "Tiền chiết khấu", "Đơn giá sau CK", "Thành tiền"]),
    body: [
      ...invoice.lines.map((line) => [
        textCell(String(line.line_no)),
        textCell(`${line.sku_name}${line.is_gift ? " (hàng tặng)" : ""}`),
        textCell(line.unit ?? ""),
        boxes(line),
        qtyCell(delivered(line)),
        money(line.unit_price),
        money(line.gross_amount - line.amount),
        money(line.net_unit_price),
        money(line.amount),
      ]),
      ...invoice.other_gifts.map((gift, index) => [
        textCell(String(invoice.lines.length + index + 1)),
        textCell(`${gift.name} (quà tặng)`),
        textCell(gift.unit ?? ""),
        emptyCell,
        qtyCell(gift.qty),
        money(0),
        emptyCell,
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
        textCell(
          t.promo_pay_now_amount ? "" : `${formatQty(invoice.ck_tt_rate)}%`,
          "right",
        ),
      ],
      pay,
    ]);
  if (template === "FREIGHT" || t.freight_amount)
    sums.push([
      "Hỗ trợ cước V/C:",
      [qtyCell(invoice.freight_boxes), money(invoice.freight_per_box)],
      t.freight_amount,
    ]);
  sums.push(
    ["Công nợ cũ:", [], t.previous_debt],
    ["Tổng tiền thanh toán:", [], t.amount_due],
  );
  return {
    look: "detail",
    title: "TOA HÀNG",
    columns: columns(5),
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
          textCell(String(line.line_no), "center"),
          textCell(
            `${line.sku_name}${
              line.is_gift ? " (Hàng khuyến mại không thu tiền)" : ""
            }`,
          ),
          textCell(line.unit ?? "", "center"),
          boxes(line),
          qtyCell(delivered(line)),
          moneyOrBlank(line.unit_price),
          moneyOrBlank(off.promo),
          moneyOrBlank(off.discount),
          moneyOrBlank(line.net_unit_price),
          moneyOrBlank(line.amount),
        ];
      }),
      ...invoice.other_gifts.map((gift, index) => [
        textCell(String(invoice.lines.length + index + 1), "center"),
        textCell(`${gift.name} (Quà tặng)`),
        textCell(gift.unit ?? "", "center"),
        emptyCell,
        qtyCell(gift.qty),
        emptyCell,
        emptyCell,
        emptyCell,
        emptyCell,
        emptyCell,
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
