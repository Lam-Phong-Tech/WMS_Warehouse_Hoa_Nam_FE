/** File PDF của toa hàng, khổ A4 dọc, cùng nội dung và cách trình bày với bản in. */
import type { jsPDF } from "jspdf";
import type { CellDef, RowInput, UserOptions } from "jspdf-autotable";
import interBold from "@/assets/fonts/pdf/inter-bold.ttf";
import interItalic from "@/assets/fonts/pdf/inter-italic.ttf";
import interRegular from "@/assets/fonts/pdf/inter-regular.ttf";
import tinosBoldItalic from "@/assets/fonts/pdf/tinos-bold-italic.ttf";
import tinosBold from "@/assets/fonts/pdf/tinos-bold.ttf";
import tinosRegular from "@/assets/fonts/pdf/tinos-regular.ttf";
import type { PrintSheet, SheetCell } from "./sales-print-sheet";

type Family = "inter" | "tinos";
type Weight = "normal" | "bold" | "italic" | "bolditalic";
/** Phông có đủ chữ tiếng Việt, nhúng vào PDF để máy nào mở cũng đúng dấu. */
const FONTS: Array<[Family, Weight, url: string]> = [
  ["inter", "normal", interRegular],
  ["inter", "bold", interBold],
  ["inter", "italic", interItalic],
  ["tinos", "normal", tinosRegular],
  ["tinos", "bold", tinosBold],
  ["tinos", "bolditalic", tinosBoldItalic],
];
/** Đọc phông dạng base64; test thay bằng đọc file trên đĩa. */
export type FontLoader = (url: string) => Promise<string>;

const fetchFont: FontLoader = async (url) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Font ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
};

const PAGE_WIDTH = 210;
const PAGE_HEIGHT = 297;
const MARGIN = 14;
const WIDTH = PAGE_WIDTH - 2 * MARGIN;
const PAD_X = 1.2;
const PAD_Y = 0.9;
const LINE = 1.3;
const MONEY_MIN = 17;
/** Một điểm chữ (pt) tính ra mm. */
const PT = 25.4 / 72;

export async function buildSalesPdf(
  sheets: PrintSheet[],
  loadFont: FontLoader = fetchFont,
): Promise<ArrayBuffer> {
  const families = new Set(sheets.map(familyOf));
  const [{ jsPDF: Pdf }, { autoTable }, fonts] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    Promise.all(
      FONTS.filter(([family]) => families.has(family)).map(
        async ([family, weight, url]) =>
          [family, weight, await loadFont(url)] as const,
      ),
    ),
  ]);
  const doc = new Pdf({ unit: "mm", format: "a4", compress: true });
  for (const [family, weight, data] of fonts) {
    const file = `${family}-${weight}.ttf`;
    doc.addFileToVFS(file, data);
    doc.addFont(file, family, weight);
  }
  sheets.forEach((sheet, index) => {
    if (index) doc.addPage();
    drawSheet(doc, autoTable, sheet);
  });
  return doc.output("arraybuffer");
}

const familyOf = (sheet: PrintSheet): Family =>
  sheet.detail ? "tinos" : "inter";
/** Dấu tiếng Việt gõ rời (NFD) phải ghép lại thì phông mới có chữ. */
const clean = (value: string) => value.normalize("NFC");

function drawSheet(
  doc: jsPDF,
  autoTable: (doc: jsPDF, options: UserOptions) => void,
  sheet: PrintSheet,
) {
  const family = familyOf(sheet);
  const size = sheet.detail ? 9.75 : 9;
  const lineHeight = size * PT * LINE;
  let y = MARGIN;
  /** Viết một đoạn chữ, tự xuống dòng, trả con trỏ xuống dưới đoạn vừa viết. */
  const write = (
    value: string,
    options: {
      weight?: Weight;
      size?: number;
      align?: "left" | "center" | "right";
      x?: number;
      width?: number;
    } = {},
  ) => {
    const { weight = "normal", align = "left", x = MARGIN } = options;
    const fontSize = options.size ?? size;
    const width = options.width ?? WIDTH - (x - MARGIN);
    const step = fontSize * PT * LINE;
    doc.setFont(family, weight);
    doc.setFontSize(fontSize);
    for (const line of doc.splitTextToSize(clean(value), width) as string[]) {
      room(step);
      const at =
        align === "center" ? x + width / 2 : align === "right" ? x + width : x;
      doc.text(line, at, y + step / 2, { align, baseline: "middle" });
      y += step;
    }
  };
  /** Hết chỗ thì sang trang mới. */
  const room = (height: number) => {
    if (y + height <= PAGE_HEIGHT - MARGIN) return;
    doc.addPage();
    y = MARGIN;
  };
  const field = (label: string, value: string, weight: Weight) => {
    const top = y;
    write(label);
    y = top;
    doc.setFont(family, "normal");
    write(value, { weight, x: MARGIN + doc.getTextWidth(`${label} `) });
  };

  write(sheet.company, { weight: "bold" });
  y += 2;
  write(sheet.title, { weight: "bold", size: 15, align: "center" });
  write(sheet.date, {
    weight: sheet.detail ? "bolditalic" : "italic",
    align: "center",
  });
  write(sheet.no, { weight: sheet.detail ? "bold" : "normal", align: "right" });
  y += 1.5;
  field("Tên khách hàng:", sheet.customer, "bold");
  if (sheet.address) field("Địa chỉ:", sheet.address, "normal");
  y += 2;

  const { widths, fontSize } = columnWidths(doc, sheet, family, size);
  const cells = (rows: SheetCell[][], bold: boolean): RowInput[] =>
    rows.map((row) =>
      row.map(
        (cell): CellDef => ({
          content: clean(cell.text),
          colSpan: cell.colSpan,
          rowSpan: cell.rowSpan,
          styles: {
            halign: cell.align ?? "left",
            fontStyle: bold ? "bold" : "normal",
            // Ô "Bằng chữ" cao nhiều dòng: chữ nằm ở đầu ô như bản in.
            valign: (cell.rowSpan ?? 1) > 1 ? "top" : "middle",
          },
        }),
      ),
    );
  const table: UserOptions = {
    theme: "grid",
    margin: MARGIN,
    tableWidth: WIDTH,
    rowPageBreak: "avoid",
    columnStyles: Object.fromEntries(
      widths.map((cellWidth, index) => [index, { cellWidth }]),
    ),
    styles: {
      font: family,
      fontSize,
      textColor: 0,
      lineColor: 0,
      lineWidth: 0.2,
      cellPadding: { horizontal: PAD_X, vertical: PAD_Y },
    },
    headStyles: {
      fillColor: false,
      textColor: 0,
      fontStyle: "bold",
      halign: "center",
      valign: "middle",
    },
  };
  const place = (options: UserOptions) => {
    autoTable(doc, { ...table, ...options, startY: y });
    y = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable
      .finalY;
  };
  place({
    head: sheet.head.map((row) =>
      row.map((cell) => ({
        content: clean(cell.text),
        colSpan: cell.colSpan,
        rowSpan: cell.rowSpan,
      })),
    ),
    body: cells(sheet.body, false),
  });
  // Phần cộng tiền là bảng riêng để không bị cắt đôi sang trang sau.
  if (sheet.sums.length)
    place({ body: cells(sheet.sums, true), pageBreak: "avoid" });
  y += 2;

  if (sheet.totals.length) {
    room(sheet.totals.length * lineHeight);
    const x = MARGIN + WIDTH * 0.45;
    for (const { label, cell, bold } of sheet.totals) {
      const weight = bold ? "bold" : "normal";
      const top = y;
      write(label, { weight, x });
      y = top;
      write(cell.text, { weight, align: "right" });
    }
    y += 2;
  }
  if (sheet.words) write(sheet.words);

  // Chừa chỗ ký; không để dòng ký nằm một mình ở mép dưới trang.
  room(5 + 2 * lineHeight + 15);
  y += 5;
  const signWidth = WIDTH / sheet.signatures.length;
  const top = y;
  sheet.signatures.forEach((title, index) => {
    const at = {
      align: "center",
      x: MARGIN + index * signWidth,
      width: signWidth,
    } as const;
    y = top;
    write(title, { ...at, weight: "bold" });
    write("(Ký, họ tên)", at);
  });
}

/**
 * Cột số rộng vừa đủ số dài nhất để không bị ngắt giữa chừng, phần còn lại cho tên hàng. Số quá
 * dài thì giảm cỡ chữ của bảng cho tới khi tên hàng còn đủ chỗ.
 */
function columnWidths(
  doc: jsPDF,
  sheet: PrintSheet,
  family: Family,
  size: number,
) {
  const nameMin = WIDTH * 0.22;
  for (let fontSize = size; ; fontSize -= 0.5) {
    doc.setFontSize(fontSize);
    const widths = Array.from({ length: sheet.columnCount }, () => 0);
    const measure = (value: string, column: number, weight: Weight) => {
      doc.setFont(family, weight);
      widths[column] = Math.max(
        widths[column],
        // Dư một chút vì thư viện bảng làm tròn khi xét chữ có vừa ô không.
        doc.getTextWidth(clean(value)) + 2 * PAD_X + 0.4,
      );
    };
    const header = [
      ...sheet.head[0].slice(0, 3),
      ...sheet.head[1],
      ...sheet.head[0].slice(4),
    ];
    header.forEach((cell, column) =>
      cell.text.split(" ").forEach((word) => measure(word, column, "bold")),
    );
    for (const row of sheet.body)
      row.forEach((cell, column) => {
        if (cell.value === undefined)
          cell.text.split(" ").forEach((word) => {
            if (column !== 1) measure(word, column, "normal");
          });
        else measure(cell.text, column, "normal");
      });
    for (const row of sheet.sums) {
      // Ô số của dòng cộng nằm sát mép phải.
      let column = sheet.columnCount;
      for (const cell of [...row].reverse()) {
        column -= cell.colSpan ?? 1;
        if (!cell.colSpan) measure(cell.text, column, "bold");
      }
    }
    // Cột tiền chưa có số vẫn đủ rộng để tiêu đề không dồn thành bốn, năm dòng.
    for (let column = 5; column < widths.length; column++)
      widths[column] = Math.max(widths[column], MONEY_MIN);
    widths[1] = 0;
    const left = WIDTH - widths.reduce((sum, width) => sum + width, 0);
    if (left < nameMin && fontSize > 6) continue;
    // Dư chỗ thì chia bớt cho các cột số để bảng thoáng như bản in.
    const spare = Math.max(0, left - WIDTH * 0.27);
    const share = spare / (sheet.columnCount - 1);
    return {
      fontSize,
      widths: widths.map((width, column) =>
        column === 1 ? Math.max(left - spare, 15) : width + share,
      ),
    };
  }
}
