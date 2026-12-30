import * as XLSX from "xlsx";
import type { Copy } from "@/shared/i18n/useCopy";
import {
  cellText,
  ScanExcelError,
  writeSheet,
} from "@/modules/inbound/components/inbound-scan-excel";
import { INTAKE_MAX_ROWS } from "../services/warranty-intake.service";
import { normalizeIntakeCode, type IntakeRow } from "./warranty-intake-rows";

const CODE_HEADERS = ["ma may", "ma may / serial", "serial", "so serial"];
const REPORTED_HEADERS = ["khach phan anh", "loi khach phan anh", "loi"];
const REPORTED_MAX_LENGTH = 2000;

const fold = (value: unknown) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[\s_]+/g, " ")
    .trim();

/** Đọc sheet đầu, tìm dòng tiêu đề trong 10 dòng đầu; cột "Khách phản ánh" có thể thiếu. */
export function parseIntakeExcel(
  buffer: ArrayBuffer,
  copy: Copy,
): Pick<IntakeRow, "code" | "reported" | "rounded">[] {
  const workbook = XLSX.read(buffer, { type: "array" });
  const sheet = workbook.Sheets[workbook.SheetNames[0] ?? ""];
  if (!sheet)
    throw new ScanExcelError(
      copy("File không có dữ liệu.", "The file has no data."),
    );
  const options = { header: 1, defval: "", blankrows: false } as const;
  const raw = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    ...options,
    raw: true,
  });
  const shown = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    ...options,
    raw: false,
  });
  const headerIndex = raw
    .slice(0, 10)
    .findIndex((cells) =>
      cells.some((cell) => CODE_HEADERS.includes(fold(cell))),
    );
  if (headerIndex < 0)
    throw new ScanExcelError(
      copy(
        "Không thấy cột “Mã máy”. Tải file mẫu để xem đúng định dạng.",
        "No “Mã máy” column was found. Download the template to see the format.",
      ),
    );
  const headers = (raw[headerIndex] ?? []).map(fold);
  const codeColumn = headers.findIndex((cell) => CODE_HEADERS.includes(cell));
  const reportedColumn = headers.findIndex((cell) =>
    REPORTED_HEADERS.includes(cell),
  );
  const rows = raw
    .slice(headerIndex + 1)
    .map((cells, index) => {
      const value = cells[codeColumn];
      return {
        code: normalizeIntakeCode(
          cellText(value, shown[headerIndex + 1 + index]?.[codeColumn]),
        ),
        reported: String(cells[reportedColumn] ?? "")
          .trim()
          .slice(0, REPORTED_MAX_LENGTH),
        rounded: typeof value === "number" && value >= 1e15,
      };
    })
    .filter((row) => row.code || row.reported);
  if (!rows.length)
    throw new ScanExcelError(
      copy(
        "File chưa có dòng máy nào dưới tiêu đề.",
        "The file has no machine rows below the header.",
      ),
    );
  if (rows.length > INTAKE_MAX_ROWS)
    throw new ScanExcelError(
      copy(
        `Mỗi lần chỉ nhận tối đa ${INTAKE_MAX_ROWS} máy, file có ${rows.length} dòng.`,
        `At most ${INTAKE_MAX_ROWS} machines at a time, the file has ${rows.length} rows.`,
      ),
    );
  return rows;
}

export function downloadIntakeTemplate(): void {
  writeSheet(
    [["Mã máy", "Khách phản ánh"]],
    "May bao hanh",
    "Mau_tiep_nhan_bao_hanh.xlsx",
  );
}
