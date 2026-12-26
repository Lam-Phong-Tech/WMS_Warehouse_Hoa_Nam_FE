import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { parseExcelLines } from "./inbound-lines-excel";

function book(rows: unknown[][]): ArrayBuffer {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), "S");
  return XLSX.write(workbook, {
    type: "array",
    bookType: "xlsx",
  }) as ArrayBuffer;
}

describe("parseExcelLines", () => {
  it("đọc cột ma_hang/so_luong/don_gia, bỏ dòng trống, giữ số dòng Excel", () => {
    const rows = parseExcelLines(
      book([
        ["Phiếu nhập NCC Honda"],
        ["Mã hàng", "Số lượng", "Đơn giá"],
        ["HN-001", 3, 120000],
        ["", "", ""],
        ["hn-002", "1.000", ""],
      ]),
    );
    expect(rows).toEqual([
      { row: 3, code: "HN-001", qty: "3", price: "120000" },
      { row: 5, code: "hn-002", qty: "1000", price: "" },
    ]);
  });

  it("báo lỗi khi không có dòng tiêu đề đúng mẫu", () => {
    expect(() =>
      parseExcelLines(
        book([
          ["abc", "xyz"],
          ["HN-001", 1],
        ]),
      ),
    ).toThrow(/ma_hang/);
  });

  it("đọc được file toa xuất cũ (sku_code, required_qty)", () => {
    const rows = parseExcelLines(
      book([
        ["request_no", "request_date", "sku_code", "required_qty"],
        ["T-1", "2026-12-01", "HN-009", 7],
      ]),
    );
    expect(rows).toEqual([{ row: 2, code: "HN-009", qty: "7", price: "" }]);
  });
});
