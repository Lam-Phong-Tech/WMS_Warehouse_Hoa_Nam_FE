import * as XLSX from "xlsx";

/** Một dòng đọc từ file Excel "Nhập dòng hàng" (cột ma_hang, so_luong, don_gia). */
export interface ExcelLineRow {
  /** Số dòng trên file Excel (tính cả dòng tiêu đề) để báo lỗi đúng chỗ. */
  row: number;
  code: string;
  qty: string;
  price: string;
}

const HEADER_ALIASES: Record<"code" | "qty" | "price", string[]> = {
  code: [
    "ma_hang",
    "ma hang",
    "mã hàng",
    "ma sku",
    "mã sku",
    "sku",
    "sku_code",
  ],
  qty: [
    "so_luong",
    "so luong",
    "số lượng",
    "sl",
    "qty",
    "sl chung tu",
    "sl chứng từ",
    "required_qty",
    "sl yeu cau",
    "sl yêu cầu",
  ],
  price: ["don_gia", "don gia", "đơn giá", "unit_price", "gia"],
};

function norm(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/**
 * Đọc sheet đầu: tìm dòng tiêu đề trong 10 dòng đầu (ma_hang / "Mã hàng"…), lấy các
 * dòng có mã hàng bên dưới. Ném Error có câu tiếng Việt khi file không đúng mẫu.
 */
export function parseExcelLines(buffer: ArrayBuffer): ExcelLineRow[] {
  const workbook = XLSX.read(buffer, { type: "array" });
  const sheet = workbook.Sheets[workbook.SheetNames[0] ?? ""];
  if (!sheet) throw new Error("File không có sheet nào.");
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    raw: false,
    defval: "",
  });
  let headerIndex = -1;
  const columns = { code: -1, qty: -1, price: -1 };
  for (let index = 0; index < Math.min(rows.length, 10); index += 1) {
    const cells = (rows[index] ?? []).map(norm);
    const code = cells.findIndex((cell) => HEADER_ALIASES.code.includes(cell));
    const qty = cells.findIndex((cell) => HEADER_ALIASES.qty.includes(cell));
    if (code >= 0 && qty >= 0) {
      headerIndex = index;
      columns.code = code;
      columns.qty = qty;
      columns.price = cells.findIndex((cell) =>
        HEADER_ALIASES.price.includes(cell),
      );
      break;
    }
  }
  if (headerIndex < 0) {
    throw new Error(
      "Không thấy dòng tiêu đề có cột “ma_hang” và “so_luong”. Tải file mẫu để xem đúng định dạng.",
    );
  }
  const result: ExcelLineRow[] = [];
  for (let index = headerIndex + 1; index < rows.length; index += 1) {
    const cells = rows[index] ?? [];
    const code = String(cells[columns.code] ?? "").trim();
    if (!code) continue;
    result.push({
      row: index + 1,
      code,
      qty: String(cells[columns.qty] ?? "")
        .trim()
        .replace(/[.,\s](?=\d{3}\b)/g, ""),
      price:
        columns.price >= 0
          ? String(cells[columns.price] ?? "")
              .trim()
              .replace(/[.,\s](?=\d{3}\b)/g, "")
          : "",
    });
  }
  return result;
}

/** File mẫu: cột ma_hang, so_luong, don_gia (đơn giá chỉ dùng khi người nhập có quyền giá). */
export function downloadExcelLineTemplate(withPrice = true): void {
  const rows = [
    ["ma_hang", "so_luong", "don_gia"],
    ["HN-001", 10, ""],
  ];
  const sheet = XLSX.utils.aoa_to_sheet(
    withPrice ? rows : rows.map((row) => row.slice(0, 2)),
  );
  sheet["!cols"] = [{ wch: 22 }, { wch: 12 }, { wch: 14 }];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "Dong hang");
  XLSX.writeFile(
    workbook,
    withPrice
      ? "mau_nhap_dong_hang_phieu_nhap.xlsx"
      : "mau_nhap_dong_hang.xlsx",
  );
}
