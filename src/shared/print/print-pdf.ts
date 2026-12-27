/** File PDF của phiếu, khổ A4 dọc, cùng nội dung và cách trình bày với bản in. */
import type { jsPDF } from "jspdf";
import type { CellDef, RowInput, UserOptions } from "jspdf-autotable";
import interBold from "./fonts/inter-bold.ttf";
import interItalic from "./fonts/inter-italic.ttf";
import interRegular from "./fonts/inter-regular.ttf";
import tinosBoldItalic from "./fonts/tinos-bold-italic.ttf";
import tinosBold from "./fonts/tinos-bold.ttf";
import tinosRegular from "./fonts/tinos-regular.ttf";
import { placeCells, type PrintSheet, type SheetCell } from "./print-sheet";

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
/** Nền nhạt của tiêu đề và dòng sản phẩm trên phiếu kho. */
const SOFT = 242;
/** Mã dài hơn mức này thì xuống dòng, không lấn hết chỗ của tên hàng. */
const CODE_MAX = 42;
/** Một điểm chữ (pt) tính ra mm. */
const PT = 25.4 / 72;

export async function buildSheetsPdf(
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
  sheet.look === "detail" ? "tinos" : "inter";
type ItemsCell = CellDef & { items?: string[] };
/** Dấu tiếng Việt gõ rời (NFD) phải ghép lại thì phông mới có chữ. */
const clean = (value: string) => value.normalize("NFC");

function drawSheet(
  doc: jsPDF,
  autoTable: (doc: jsPDF, options: UserOptions) => void,
  sheet: PrintSheet,
) {
  const family = familyOf(sheet);
  const detail = sheet.look === "detail";
  const issue = sheet.look === "issue";
  const size = detail ? 9.75 : 9;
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
    weight: detail ? "bolditalic" : issue ? "normal" : "italic",
    align: "center",
  });
  write(`Số: ${sheet.code}`, {
    weight: detail || issue ? "bold" : "normal",
    align: issue ? "center" : "right",
  });
  y += 1.5;
  for (const { label, value, bold } of sheet.facts)
    field(label, value, bold ? "bold" : "normal");
  y += 2;

  const { widths, fontSize } = columnWidths(doc, sheet, family, size);
  const itemLine = fontSize * PT * LINE;
  /** Serial xếp thành các cột đều nhau, rộng theo mã dài nhất. */
  const itemLayout = (items: string[], width: number) => {
    doc.setFont(family, "normal");
    doc.setFontSize(fontSize);
    const step =
      Math.max(...items.map((item) => doc.getTextWidth(clean(item)))) + 3;
    return {
      step,
      perRow: Math.max(1, Math.floor((width - 2 * PAD_X + 3) / step)),
    };
  };
  const cells = (rows: SheetCell[][], bold: boolean): RowInput[] =>
    placeCells(rows).map((row) =>
      row.map(
        (cell): ItemsCell => ({
          content: clean(cell.text),
          colSpan: cell.colSpan,
          rowSpan: cell.rowSpan,
          items: cell.items,
          styles: {
            halign: cell.align ?? "left",
            fontStyle: bold || cell.bold ? "bold" : "normal",
            fillColor: cell.fill ? SOFT : false,
            minCellHeight: cell.items
              ? Math.ceil(
                  cell.items.length /
                    itemLayout(
                      cell.items,
                      widths
                        .slice(cell.column, cell.column + (cell.colSpan ?? 1))
                        .reduce((sum, width) => sum + width, 0),
                    ).perRow,
                ) *
                  itemLine +
                2 * PAD_Y
              : 0,
            // Ô "Bằng chữ" cao nhiều dòng: chữ nằm ở đầu ô như bản in.
            valign: (cell.rowSpan ?? 1) > 1 ? "top" : "middle",
          },
        }),
      ),
    );
  const table: UserOptions = {
    theme: "grid",
    didDrawCell: ({ section, cell }) => {
      const items = (cell.raw as ItemsCell | null)?.items;
      if (section !== "body" || !items) return;
      const { perRow, step } = itemLayout(items, cell.width);
      doc.setFont(family, "normal");
      doc.setFontSize(fontSize);
      items.forEach((item, index) =>
        doc.text(
          clean(item),
          cell.x + PAD_X + (index % perRow) * step,
          cell.y + PAD_Y + (Math.floor(index / perRow) + 0.5) * itemLine,
          { baseline: "middle" },
        ),
      );
    },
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
      lineColor: issue ? 136 : 0,
      lineWidth: 0.2,
      cellPadding: { horizontal: PAD_X, vertical: PAD_Y },
    },
    headStyles: {
      fillColor: issue ? SOFT : false,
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
  const name = sheet.columns.findIndex((column) => column.name);
  for (let fontSize = size; ; fontSize -= 0.5) {
    doc.setFontSize(fontSize);
    const widths = sheet.columns.map((column) => column.min ?? 0);
    const measure = (value: string, column: number, weight: Weight) => {
      doc.setFont(family, weight);
      widths[column] = Math.max(
        widths[column],
        // Dư một chút vì thư viện bảng làm tròn khi xét chữ có vừa ô không.
        doc.getTextWidth(clean(value)) + 2 * PAD_X + 0.4,
      );
    };
    const measureRows = (rows: SheetCell[][], weight: Weight) => {
      for (const cell of placeCells(rows).flat()) {
        if (cell.colSpan || cell.items) continue;
        const style = cell.bold ? "bold" : weight;
        if (cell.value !== undefined) measure(cell.text, cell.column, style);
        else
          for (const word of cell.text.split(" "))
            measure(word, cell.column, style);
      }
    };
    measureRows(sheet.head, "bold");
    measureRows(sheet.body, "normal");
    widths.forEach((width, column) => {
      widths[column] = Math.min(width, CODE_MAX);
    });
    measureRows(sheet.sums, "bold");
    widths[name] = 0;
    const left = WIDTH - widths.reduce((sum, width) => sum + width, 0);
    if (left < nameMin && fontSize > 6) continue;
    // Dư chỗ thì chia bớt cho các cột số để bảng thoáng như bản in.
    const spare = Math.max(
      0,
      left - WIDTH * (sheet.look === "issue" ? 0.38 : 0.27),
    );
    const share = spare / (sheet.columns.length - 1);
    return {
      fontSize,
      widths: widths.map((width, column) =>
        column === name ? Math.max(left - spare, 15) : width + share,
      ),
    };
  }
}
