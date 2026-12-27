/**
 * Nội dung một tờ phiếu, dùng chung cho bản in, bản xem trước, file PDF và file Excel để bốn nơi
 * luôn ra cùng một phiếu. Mỗi loại chứng từ tự dựng PrintSheet của mình.
 */
export const COMPANY_NAME = "CÔNG TY CỔ PHẦN THƯƠNG MẠI ĐIỆN MÁY HOA NAM";

export interface SheetCell {
  text: string;
  /** Số thật của ô, để file Excel cộng và sửa được. */
  value?: number;
  /** Danh sách mã ngắn (serial) xếp thành nhiều cột trong một ô, thay cho text. */
  items?: string[];
  align?: "center" | "right";
  bold?: boolean;
  /** Nền nhạt, cho dòng sản phẩm có các dòng con bên dưới. */
  fill?: boolean;
  colSpan?: number;
  rowSpan?: number;
}

export interface SheetColumn {
  /** Độ rộng trong file Excel, tính theo số ký tự. */
  excel: number;
  /** Bề rộng ít nhất trong file PDF (mm). */
  min?: number;
  /** Cột tên hàng: nhận phần rộng còn lại và được xuống dòng. */
  name?: boolean;
}

export interface PrintSheet {
  /** detail: toa hàng chữ có chân; plain: toa hàng mẫu 4; issue: phiếu xuất kho. */
  look: "detail" | "plain" | "issue";
  company: string;
  title: string;
  date: string;
  /** Số chứng từ, dùng đặt tên trang tính. */
  code: string;
  facts: Array<{ label: string; value: string; bold?: boolean }>;
  columns: SheetColumn[];
  head: SheetCell[][];
  body: SheetCell[][];
  /** Dòng cộng tiền liền trong bảng. */
  sums: SheetCell[][];
  /** Dòng cộng tiền dưới bảng. */
  totals: Array<{ label: string; cell: SheetCell; bold: boolean }>;
  words: string;
  signatures: string[];
}

export type PlacedCell<T extends SheetCell = SheetCell> = T & {
  /** Cột đầu tiên của ô, tính từ 0. */
  column: number;
};

/** Gắn vị trí cột cho từng ô, chừa chỗ các ô gộp nhiều dòng ở phía trên. */
export function placeCells(rows: SheetCell[][]): PlacedCell[][] {
  const taken = new Set<string>();
  return rows.map((row, rowIndex) => {
    let column = 0;
    return row.map((cell) => {
      while (taken.has(`${rowIndex}:${column}`)) column++;
      const placed = { ...cell, column };
      for (let down = 0; down < (cell.rowSpan ?? 1); down++)
        for (let right = 0; right < (cell.colSpan ?? 1); right++)
          taken.add(`${rowIndex + down}:${column + right}`);
      column += cell.colSpan ?? 1;
      return placed;
    });
  });
}

export const formatQty = (value: number) =>
  value.toLocaleString("vi-VN", { maximumFractionDigits: 3 });
export const textCell = (
  text: string,
  align?: SheetCell["align"],
): SheetCell => ({ text, align });
export const emptyCell: SheetCell = { text: "" };
export const qtyCell = (
  value: number,
  align: SheetCell["align"] = "right",
): SheetCell => ({ text: formatQty(value), value, align });

/** Ngày YYYY-MM-DD viết kiểu chứng từ. */
export function sheetDate(value: string) {
  const [year, month, day] = value.slice(0, 10).split("-");
  return year && month && day
    ? `Ngày ${Number(day)} tháng ${Number(month)} năm ${year}`
    : "";
}

/** Tiêu đề hai tầng: Số lượng chia Thùng và Chiếc, các cột khác cao hai dòng. */
export function quantityHead(before: string[], after: string[]): SheetCell[][] {
  const tall = (text: string): SheetCell => ({ text, rowSpan: 2 });
  return [
    [...before.map(tall), { text: "Số lượng", colSpan: 2 }, ...after.map(tall)],
    [textCell("Thùng"), textCell("Chiếc")],
  ];
}
