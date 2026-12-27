import { EMPTY_TEXT } from "@/shared/constants/display";
import {
  COMPANY_NAME,
  emptyCell,
  qtyCell,
  quantityHead,
  sheetDate,
  textCell,
  type PrintSheet,
  type SheetCell,
} from "@/shared/print/print-sheet";
import type {
  OutboundDetail,
  OutboundItemMatchRecord,
} from "@/modules/outbound/services/alignedOutboundService";
import { codeOf } from "./outbound-match";

/**
 * ACTUAL: có cột thực xuất; PLAIN: không có, theo file "Phiếu Xuất Kho - 2026.xlsx";
 * CODES: như ACTUAL, dưới mỗi sản phẩm có từng thùng và serial trong thùng.
 */
export type OutboundPrintTemplate = "ACTUAL" | "PLAIN" | "CODES";

/** Thùng nhiều serial hơn thì tách thành nhiều dòng, để dòng không cao quá một trang giấy. */
const CODES_PER_ROW = 24;

/** Mã đã quét gom theo thùng, theo thứ tự quét; hàng lẻ không thùng nằm chung một nhóm. */
function cartonsOf(matches: OutboundItemMatchRecord[]) {
  const cartons = new Map<string, OutboundItemMatchRecord[]>();
  for (const match of matches) {
    const key = match.cartonCode ?? "";
    cartons.set(key, [...(cartons.get(key) ?? []), match]);
  }
  return [...cartons];
}

const count = (value: number) => qtyCell(value, "center");
const countOrBlank = (value: number) => (value ? count(value) : emptyCell);

/** Phiếu xuất kho (chứng từ tiếng Việt, không có giá). In trước khi xuất thì để trống số thực xuất. */
export function buildOutboundPrintSheet(
  detail: OutboundDetail,
  template: OutboundPrintTemplate,
): PrintSheet {
  const doc = detail.document;
  const posted = doc.status === "POSTED";
  const withActual = template !== "PLAIN";
  const actual = (value: number): SheetCell[] =>
    withActual ? [posted ? count(value) : emptyCell] : [];
  const rows = detail.lines.map((line) => {
    const cartons = cartonsOf(
      detail.itemMatches.filter(
        (match) => match.lineId === line.id && match.status !== "REMOVED",
      ),
    );
    // Số thùng lấy từ mã thùng của hàng đã quét; chưa quét thì để trống.
    return { line, cartons, boxes: cartons.filter(([code]) => code).length };
  });
  const sum = (pick: (row: (typeof rows)[number]) => number) =>
    rows.reduce((total, row) => total + pick(row), 0);

  /** Dòng con của một thùng: mã thùng, serial, rồi số lượng thẳng cột với dòng sản phẩm. */
  const cartonRows = ([carton, matches]: ReturnType<
    typeof cartonsOf
  >[number]) => {
    const quantity = matches.reduce((total, row) => total + row.quantity, 0);
    const codes = matches.map(codeOf);
    return Array.from(
      { length: Math.ceil(codes.length / CODES_PER_ROW) },
      (_, part): SheetCell[] => [
        emptyCell,
        textCell(part ? "(tiếp theo)" : carton || "Hàng lẻ"),
        {
          text: "",
          items: codes.slice(part * CODES_PER_ROW, (part + 1) * CODES_PER_ROW),
          colSpan: 2,
        },
        part || !carton ? emptyCell : count(1),
        part ? emptyCell : count(quantity),
        ...(part ? [emptyCell] : actual(quantity)),
        emptyCell,
      ],
    );
  };

  const facts: Array<[label: string, value?: string | null]> = [
    ["Tên khách hàng:", doc.recipientName],
    ["Địa chỉ:", doc.recipientAddress],
    ["Xuất tại kho:", doc.warehouseLabel],
    [
      "Lý do xuất:",
      [
        doc.note,
        doc.salesInvoice
          ? `theo chứng từ bán hàng ${doc.salesInvoice.invoiceNo}`
          : "",
      ]
        .filter(Boolean)
        .join(" "),
    ],
  ];
  if (doc.shortageReason) facts.push(["Lý do xuất thiếu:", doc.shortageReason]);

  return {
    look: "issue",
    company: COMPANY_NAME,
    title: "PHIẾU XUẤT KHO",
    date: sheetDate(doc.date),
    code: doc.code,
    facts: facts.map(([label, value]) => ({
      label,
      value: value && value !== "-" ? value : EMPTY_TEXT,
      bold: true,
    })),
    columns: [
      { excel: 5 },
      { excel: 14 },
      { excel: 32, name: true },
      { excel: 8 },
      { excel: 8 },
      { excel: 8 },
      ...(withActual ? [{ excel: 9 }] : []),
      { excel: 14, min: 22 },
    ],
    head: quantityHead(
      ["STT", "Mã hàng", "Tên hàng", "Đơn vị tính"],
      [...(withActual ? ["Thực xuất"] : []), "Ghi chú"],
    ),
    body: rows.flatMap(({ line, cartons, boxes }, index) => {
      const product = [
        textCell(String(index + 1), "center"),
        textCell(line.skuCode || EMPTY_TEXT),
        textCell(line.skuName || EMPTY_TEXT),
        textCell(line.unit ?? "", "center"),
        countOrBlank(boxes),
        count(line.expected),
        ...actual(line.scanned),
        textCell(line.note ?? ""),
      ];
      return template === "CODES"
        ? [
            product.map((cell) => ({ ...cell, bold: true, fill: true })),
            ...cartons.flatMap(cartonRows),
          ]
        : [product];
    }),
    sums: [
      [
        { text: "Cộng", align: "center", colSpan: 4 },
        countOrBlank(sum((row) => row.boxes)),
        count(sum((row) => row.line.expected)),
        ...actual(sum((row) => row.line.scanned)),
        emptyCell,
      ],
    ],
    totals: [],
    words: "",
    signatures: ["Người lập phiếu", "Người nhận hàng", "Thủ kho", "Kế toán"],
  };
}
