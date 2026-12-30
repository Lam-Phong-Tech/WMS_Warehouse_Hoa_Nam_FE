import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { parseIntakeExcel } from "./warranty-intake-excel";
import { intakeRowErrors } from "./warranty-intake-rows";

const copy = (vi: string) => vi;

function sheet(cells: unknown[][]): ArrayBuffer {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.aoa_to_sheet(cells),
    "Sheet1",
  );
  return XLSX.write(workbook, {
    type: "array",
    bookType: "xlsx",
  }) as ArrayBuffer;
}

describe("nhập máy bảo hành từ Excel", () => {
  it("tìm dòng tiêu đề ở dưới tên bảng, bỏ dòng trống, chuẩn hóa mã", () => {
    expect(
      parseIntakeExcel(
        sheet([
          ["DANH SÁCH MÁY"],
          ["STT", "Khách phản ánh", "MÃ MÁY"],
          [1, " Không chạy ", " ser-1 "],
          ["", "", ""],
          [2, "", "SER-2"],
        ]),
        copy,
      ),
    ).toEqual([
      { code: "SER-1", reported: "Không chạy", rounded: false },
      { code: "SER-2", reported: "", rounded: false },
    ]);
  });

  it("nhận file chỉ có cột mã máy", () => {
    expect(parseIntakeExcel(sheet([["Serial"], ["A1"]]), copy)).toEqual([
      { code: "A1", reported: "", rounded: false },
    ]);
  });

  it("báo rõ khi thiếu cột mã máy, không có dòng nào hoặc quá 200 máy", () => {
    expect(() => parseIntakeExcel(sheet([["Tên"], ["A"]]), copy)).toThrow(
      "Không thấy cột “Mã máy”",
    );
    expect(() => parseIntakeExcel(sheet([["Mã máy"]]), copy)).toThrow(
      "File chưa có dòng máy nào",
    );
    expect(() =>
      parseIntakeExcel(
        sheet([
          ["Mã máy"],
          ...Array.from({ length: 201 }, (_, index) => [`S${index}`]),
        ]),
        copy,
      ),
    ).toThrow("tối đa 200 máy, file có 201 dòng");
  });

  it("mã bị Excel làm tròn và dòng thiếu mã được nêu lý do", () => {
    const rows = parseIntakeExcel(
      sheet([
        ["Mã máy", "Khách phản ánh"],
        [1234567890123456, "Không chạy"],
        ["", "Rò nước"],
      ]),
      copy,
    ).map((row, index) => ({ ...row, key: String(index), check: null }));
    expect([...intakeRowErrors(rows, copy).values()]).toEqual([
      "Excel đã làm tròn mã, hãy để ô ở dạng Văn bản",
      "Thiếu mã máy",
    ]);
  });
});
