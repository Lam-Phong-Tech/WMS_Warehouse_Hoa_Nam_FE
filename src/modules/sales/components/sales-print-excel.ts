/** File Excel của toa hàng: mỗi chứng từ một trang tính, ô số là số thật để sửa và cộng được. */
import type { Alignment, Borders } from "exceljs";
import type { PrintSheet, SheetCell } from "./sales-print-sheet";

export interface GridCell extends SheetCell {
  column: number;
  bold?: boolean;
  italic?: boolean;
  boxed?: boolean;
  size?: number;
}
export type GridRow = GridCell[];

/** Xếp phiếu vào hàng và cột của trang tính; ô xem trước Excel vẽ từ đúng lưới này. */
export function buildExcelGrid(sheet: PrintSheet): GridRow[] {
  const all = sheet.columnCount;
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
    wide(sheet.date, { italic: true, bold: sheet.detail, align: "center" }),
    wide(sheet.no, { bold: sheet.detail, align: "right" }),
    wide(`Tên khách hàng: ${sheet.customer}`, { bold: true }),
    ...(sheet.address ? [wide(`Địa chỉ: ${sheet.address}`)] : []),
    [],
    ...placeTable(sheet.head, { bold: true, align: "center" }),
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

/** Gắn số cột cho từng ô, chừa chỗ các ô gộp nhiều dòng ở phía trên. */
function placeTable(
  rows: SheetCell[][],
  style: Partial<GridCell> = {},
): GridRow[] {
  const taken = new Set<string>();
  return rows.map((row, rowIndex) => {
    let column = 1;
    return row.map((cell) => {
      while (taken.has(`${rowIndex}:${column}`)) column++;
      const placed: GridCell = { ...style, ...cell, column, boxed: true };
      placed.align = cell.align ?? style.align;
      for (let down = 0; down < (cell.rowSpan ?? 1); down++)
        for (let right = 0; right < (cell.colSpan ?? 1); right++)
          taken.add(`${rowIndex + down}:${column + right}`);
      column += cell.colSpan ?? 1;
      return placed;
    });
  });
}

const thin = { style: "thin" } as const;
const box: Partial<Borders> = {
  top: thin,
  bottom: thin,
  left: thin,
  right: thin,
};
/** Cột số giãn theo số dài nhất, nếu không Excel hiện "###" thay cho số. */
function columnWidths(sheet: PrintSheet, grid: GridRow[]) {
  const widths = Array.from(
    { length: sheet.columnCount },
    (_, index): number =>
      index === 0 ? 5 : index === 1 ? 30 : index < 5 ? 8 : 13,
  );
  for (const cell of grid.flat())
    if (cell.value !== undefined)
      widths[cell.column - 1] = Math.max(
        widths[cell.column - 1],
        cell.text.length + 3,
      );
  return widths;
}

export async function buildSalesExcel(
  sheets: PrintSheet[],
): Promise<ArrayBuffer> {
  const { default: ExcelJS } = await import("exceljs");
  const book = new ExcelJS.Workbook();
  const names = new Set<string>();
  for (const sheet of sheets) {
    const page = book.addWorksheet(sheetName(sheet.no, names), {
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
function sheetName(no: string, used: Set<string>) {
  const base =
    no
      .replace(/^Số: /, "")
      .replace(/[\\/:*?[\]]+/g, "-")
      .slice(0, 27) || "Toa hàng";
  let name = base;
  for (let copy = 2; used.has(name.toLowerCase()); copy++)
    name = `${base}-${copy}`;
  used.add(name.toLowerCase());
  return name;
}
