import type { Copy } from "@/shared/i18n/useCopy";
import type { IntakeCheck } from "../services/warranty-intake.service";

/** BE: item_code tối đa 200 ký tự. */
export const ITEM_CODE_MAX_LENGTH = 200;

/** Một máy trong danh sách nhập từ Excel hoặc quét thêm; mỗi máy tạo một hồ sơ. */
export interface IntakeRow {
  key: string;
  code: string;
  reported: string;
  /** Ô mã là kiểu số quá dài: Excel đã làm mất các số cuối. */
  rounded?: boolean;
  check: IntakeCheck | null;
  /** Quét thêm vào danh sách, không nằm trong file. */
  scanned?: boolean;
  /** Lý do máy chủ từ chối ở lần lưu trước; dòng này vẫn được lưu lại. */
  saveError?: string;
}

/** Cùng cách chuẩn hóa với ô quét mã. */
export const normalizeIntakeCode = (value: string) =>
  value.trim().replace(/\s+/g, " ").toUpperCase();

export function intakeStatusText(
  status: IntakeCheck["status"],
  copy: Copy,
): string {
  if (status === "NOT_FOUND")
    return copy("Không tìm thấy mã này", "This code was not found");
  if (status === "NOT_ELIGIBLE")
    return copy(
      "Máy chưa xuất cho khách",
      "The machine has not been issued to a customer",
    );
  return status === "ACTIVE_CASE"
    ? copy("Đang có hồ sơ chưa xong", "An open case already exists")
    : "";
}

/** Lý do từng dòng chưa lưu được; dòng hợp lệ là chuỗi rỗng. */
export function intakeRowErrors(
  rows: IntakeRow[],
  copy: Copy,
): Map<string, string> {
  const seen = new Set<string>();
  return new Map(
    rows.map((row) => {
      const identity = row.check?.item?.item_id ?? row.code;
      const duplicate = Boolean(identity) && seen.has(identity);
      seen.add(identity);
      const error = !row.code
        ? copy("Thiếu mã máy", "Machine code is missing")
        : row.rounded
          ? copy(
              "Excel đã làm tròn mã, hãy để ô ở dạng Văn bản",
              "Excel rounded this code, format the cell as Text",
            )
          : row.code.length > ITEM_CODE_MAX_LENGTH
            ? copy("Mã quá dài", "The code is too long")
            : !row.check
              ? copy("Chưa kiểm tra được", "Not checked yet")
              : intakeStatusText(row.check.status, copy) ||
                (duplicate
                  ? copy("Trùng máy trong danh sách", "Duplicate machine")
                  : "");
      return [row.key, error];
    }),
  );
}
