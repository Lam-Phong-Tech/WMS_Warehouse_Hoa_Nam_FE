/** File Excel của phiếu: mỗi chứng từ một trang tính, ô số là số thật để sửa và cộng được. */
import type { Alignment, Borders } from "exceljs";
import { placeCells, type PrintSheet, type SheetCell } from "./print-sheet";

export interface GridCell extends SheetCell {
  column: number;
  italic?: boolean;
  boxed?: boolean;
  size?: number;
}
export type GridRow = GridCell[];

/** Xếp phiếu vào hàng và cột của trang tính; ô xem trước Excel vẽ từ đúng lưới này. */
export function buildExcelGrid(sheet: PrintSheet): GridRow[] {
  const all = sheet.columns.length;
  const wide = (text: string, more: Partial<GridCell> = {}): GridRow => [
    { text, column: 1, colSpan: all, ...more },
  ];
  const signWidth = Math.floor(all / sheet.signatures.length);
  const signRow = (text: (title: string) => string, bold: boolean): GridRow =>
    sheet.signatures.map((title, index) => ({
      text: text(title),
      bold,
      align: "center",
      column: index * signWidth + 1,
      colSpan:
        index === sheet.signatures.length - 1
          ? all - index * signWidth
          : signWidth,
    }));
  return [
    wide(sheet.company, { bold: true }),
    wide(sheet.title, { bold: true, align: "center", size: 16 }),
    wide(sheet.date, {
      italic: sheet.look !== "issue",
      bold: sheet.look === "detail",
      align: "center",
    }),
    wide(`Số: ${sheet.code}`, {
      bold: sheet.look !== "plain",
      align: sheet.look === "issue" ? "center" : "right",
    }),
    ...sheet.facts.map(({ label, value, bold }) =>
      wide(`${label} ${value}`, { bold }),
    ),
    [],
    ...placeTable(sheet.head, {
      bold: true,
      align: "center",
      fill: sheet.look === "issue",
    }),
    ...placeTable(sheet.body),
    ...placeTable(sheet.sums, { bold: true }),
    ...(sheet.totals.length ? [[]] : []),
    ...sheet.totals.map(
      ({ label, cell, bold }): GridRow => [
        { text: label, bold, column: 5, colSpan: all - 5 },
        { ...cell, bold, column: all },
      ],
    ),
    ...(sheet.words ? [wide(sheet.words)] : []),
    [],
    signRow((title) => title, true),
    signRow(() => "(Ký, họ tên)", false),
  ];
}

/** Cột của lưới Excel tính từ 1. Danh sách mã trong một ô viết cách nhau bằng dấu phẩy. */
const placeTable = (
  rows: SheetCell[][],
  style: Partial<GridCell> = {},
): GridRow[] =>
  placeCells(rows).map((row) =>
    row.map((cell) => ({
      ...style,
      ...cell,
      text: cell.items ? cell.items.join(", ") : cell.text,
      align: cell.align ?? style.align,
      bold: cell.bold ?? style.bold,
      column: cell.column + 1,
      boxed: true,
    })),
  );

const thin = { style: "thin" } as const;
const box: Partial<Borders> = {
  top: thin,
  bottom: thin,
  left: thin,
  right: thin,
};
/** Cột số giãn theo số dài nhất, nếu không Excel hiện "###" thay cho số. */
function columnWidths(sheet: PrintSheet, grid: GridRow[]) {
  const widths = sheet.columns.map((column) => column.excel);
  for (const cell of grid.flat())
    if (cell.value !== undefined)
      widths[cell.column - 1] = Math.max(
        widths[cell.column - 1],
        cell.text.length + 3,
      );
    else if (cell.boxed && !cell.colSpan && !/[ ,]/.test(cell.text))
      // Mã hàng, mã thùng: rộng vừa mã, dài quá thì xuống dòng.
      widths[cell.column - 1] = Math.max(
        widths[cell.column - 1],
        Math.min(cell.text.length + 3, 30),
      );
  return widths;
}

export async function buildSheetsExcel(
  sheets: PrintSheet[],
): Promise<ArrayBuffer> {
  const { default: ExcelJS } = await import("exceljs");
  const book = new ExcelJS.Workbook();
  const names = new Set<string>();
  for (const sheet of sheets) {
    const page = book.addWorksheet(sheetName(sheet.code, names), {
      views: [{ showGridLines: false }],
      pageSetup: {
        paperSize: 9,
        orientation: "portrait",
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
        horizontalCentered: true,
        margins: {
          left: 0.5,
          right: 0.5,
          top: 0.5,
          bottom: 0.5,
          header: 0.2,
          footer: 0.2,
        },
      },
    });
    const grid = buildExcelGrid(sheet);
    const widths = columnWidths(sheet, grid);
    // In ra nhiều trang thì trang nào cũng có tiêu đề cột.
    const headRow = grid.findIndex((row) => row.some((cell) => cell.boxed)) + 1;
    page.pageSetup.printTitlesRow = `${headRow}:${headRow + sheet.head.length - 1}`;
    page.columns = widths.map((width) => ({ width }));
    grid.forEach((row, index) => {
      const rowNumber = index + 1;
      let lines = 1;
      for (const item of row) {
        const lastColumn = item.column + (item.colSpan ?? 1) - 1;
        const cell = page.getCell(rowNumber, item.column);
        cell.value = item.value ?? (item.text || null);
        if (item.value !== undefined)
          cell.numFmt = Number.isInteger(item.value) ? "#,##0" : "#,##0.###";
        const alignment: Partial<Alignment> = {
          // Ô "Bằng chữ" gộp nhiều dòng: chữ nằm ở đầu ô như bản in.
          vertical: (item.rowSpan ?? 1) > 2 ? "top" : "middle",
          wrapText: item.value === undefined,
        };
        if (item.align) alignment.horizontal = item.align;
        cell.alignment = alignment;
        for (let down = 0; down < (item.rowSpan ?? 1); down++)
          for (let column = item.column; column <= lastColumn; column++) {
            const part = page.getCell(rowNumber + down, column);
            part.font = {
              name: "Times New Roman",
              size: item.size ?? 11,
              bold: item.bold,
              italic: item.italic,
            };
            if (item.boxed) part.border = box;
            if (item.fill)
              part.fill = {
                type: "pattern",
                pattern: "solid",
                fgColor: { argb: "FFF2F2F2" },
              };
          }
        if (lastColumn > item.column || (item.rowSpan ?? 1) > 1)
          page.mergeCells(
            rowNumber,
            item.column,
            rowNumber + (item.rowSpan ?? 1) - 1,
            lastColumn,
          );
        // Excel không tự giãn chiều cao theo ô gộp nên tính sẵn số dòng chữ.
        const space = widths
          .slice(item.column - 1, lastColumn)
          .reduce((sum, width) => sum + width, 0);
        if (item.value === undefined)
          lines = Math.max(
            lines,
            Math.ceil(
              Math.ceil(item.text.length / Math.max(1, space - 1)) /
                (item.rowSpan ?? 1),
            ),
          );
      }
      page.getRow(rowNumber).height = Math.max(
        lines * 15,
        row[0]?.size ? 24 : 16,
      );
    });
  }
  return (await book.xlsx.writeBuffer()) as ArrayBuffer;
}

/** Tên trang tính tối đa 31 ký tự, không có ký tự cấm và không trùng nhau. */
function sheetName(code: string, used: Set<string>) {
  const base = code.replace(/[\\/:*?[\]]+/g, "-").slice(0, 27) || "Phiếu";
  let name = base;
  for (let copy = 2; used.has(name.toLowerCase()); copy++)
    name = `${base}-${copy}`;
  used.add(name.toLowerCase());
  return name;
}
