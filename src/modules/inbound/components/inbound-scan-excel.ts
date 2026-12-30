import * as XLSX from "xlsx";
import type { TranslateFn } from "@/shared/i18n/useT";
import type { InboundLine, InboundScanEntry } from "../types";
import {
  isValidCartonCode,
  isValidLotNo,
  parseBoxCode,
} from "../utils/scan-codes";

/** Khớp giới hạn của API kiểm tra trước (`scan-import/check`). */
export const SCAN_IMPORT_MAX_ROWS = 5000;
const CODE_MAX = 100;

/** Lỗi của file có sẵn câu cho người dùng (khác lỗi kỹ thuật của thư viện đọc). */
export class ScanExcelError extends Error {}

const COLUMNS = [
  "ma_sku",
  "serial",
  "so_lo",
  "ma_thung",
  "so_luong",
  "ma_quet",
] as const;
type ScanColumn = (typeof COLUMNS)[number];

/** Một dòng của file "Import serial từ Excel" — mỗi dòng = một lần quét. */
export interface ScanExcelRow extends Record<ScanColumn, string> {
  /** Số dòng trên Excel (tính cả tiêu đề) để báo lỗi đúng chỗ. */
  row: number;
  /** Ô serial / mã quét là kiểu SỐ dài hơn 15 chữ số: Excel đã làm mất các số cuối. */
  rounded: boolean;
}

export interface ScanImportItem {
  row: number;
  source: ScanExcelRow;
  sku: string;
  /** Mã hiện cho người dùng: serial / mã quét / mã hộp. */
  code: string;
  lotNo: string;
  /** Mã thùng chứa máy này; trống = hàng lẻ. */
  cartonCode: string;
  quantity: number;
  /** Chuỗi gửi vào API quét — cùng định dạng với quét tay. */
  payload: string;
  error?: string;
}

export interface TakenScanCode {
  code: string;
  status:
    | "REGISTERED"
    | "RECEIVING"
    | "IN_DOCUMENT"
    | "CARTON_RECEIVED"
    | "CARTON_RECEIVING"
    | "CARTON_INVALID";
  docNo?: string;
}

const HEADER_ALIASES: Record<ScanColumn, string[]> = {
  ma_sku: [
    "ma_sku",
    "ma sku",
    "mã sku",
    "sku",
    "sku_code",
    "ma_hang",
    "mã hàng",
  ],
  serial: ["serial", "so_serial", "số serial", "serial_number"],
  so_lo: ["so_lo", "so lo", "số lô", "lot", "lot_no"],
  ma_thung: [
    "ma_thung",
    "ma thung",
    "mã thùng",
    "thùng",
    "carton",
    "carton_code",
    "carton code",
    "carton no",
  ],
  so_luong: ["so_luong", "so luong", "số lượng", "sl", "qty"],
  ma_quet: ["ma_quet", "ma quet", "mã quét", "code"],
};

export function cellText(raw: unknown, shown: unknown): string {
  // Serial toàn số được Excel lưu dạng số: ưu tiên chữ đang hiện (giữ số 0 đầu),
  // còn khi Excel hiện kiểu 3,04E+10 / 30,476 thì lấy giá trị gốc.
  if (typeof raw === "number") {
    const text = String(shown ?? "").trim();
    return /^\d+$/.test(text) ? text : String(raw);
  }
  return String(raw ?? "").trim();
}

/**
 * Đọc sheet đầu, tìm dòng tiêu đề trong 10 dòng đầu. `cartonRows` (xuất kho): mã SKU không
 * bắt buộc và một dòng chỉ có mã thùng là xuất cả thùng.
 */
export function parseScanExcel(
  buffer: ArrayBuffer,
  t: TranslateFn,
  {
    cartonRows = false,
    noHeader,
  }: { cartonRows?: boolean; noHeader?: string } = {},
): ScanExcelRow[] {
  const workbook = XLSX.read(buffer, { type: "array" });
  const sheet = workbook.Sheets[workbook.SheetNames[0] ?? ""];
  if (!sheet) throw new ScanExcelError(t("inbound.receive.import.errNoSheet"));
  const options = { header: 1, defval: "", blankrows: true } as const;
  const raw = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    ...options,
    raw: true,
  });
  const shown = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    ...options,
    raw: false,
  });
  // sheet_to_json bỏ qua các dòng trống phía trên vùng dữ liệu.
  const origin = XLSX.utils.decode_range(sheet["!ref"] ?? "A1").s;
  const firstRow = origin.r;

  let headerIndex = -1;
  let columns: Record<ScanColumn, number> | null = null;
  for (let index = 0; index < Math.min(raw.length, 10); index += 1) {
    const cells = (raw[index] ?? []).map((cell) =>
      String(cell ?? "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " "),
    );
    const found = Object.fromEntries(
      COLUMNS.map((key) => [
        key,
        cells.findIndex((cell) => HEADER_ALIASES[key].includes(cell)),
      ]),
    ) as Record<ScanColumn, number>;
    const hasCode = found.serial >= 0 || found.ma_quet >= 0;
    if (
      cartonRows ? hasCode || found.ma_thung >= 0 : found.ma_sku >= 0 && hasCode
    ) {
      headerIndex = index;
      columns = found;
      break;
    }
  }
  if (!columns)
    throw new ScanExcelError(
      noHeader ?? t("inbound.receive.import.errNoHeader"),
    );

  // Ô mã thùng thường được gộp cho cả thùng, Excel chỉ lưu giá trị ở ô đầu.
  const cartonAt = new Map<number, number>();
  for (const { s, e } of sheet["!merges"] ?? []) {
    const column = columns.ma_thung + origin.c;
    if (columns.ma_thung < 0 || column < s.c || column > e.c) continue;
    for (let row = s.r; row <= e.r; row += 1)
      cartonAt.set(row - firstRow, s.r - firstRow);
  }

  const rows: ScanExcelRow[] = [];
  for (let index = headerIndex + 1; index < raw.length; index += 1) {
    const read = (key: ScanColumn) =>
      columns[key] < 0
        ? ""
        : cellText(raw[index]?.[columns[key]], shown[index]?.[columns[key]]);
    const row = {
      row: firstRow + index + 1,
      ma_sku: read("ma_sku"),
      serial: read("serial"),
      so_lo: read("so_lo"),
      ma_thung:
        columns.ma_thung < 0
          ? ""
          : cellText(
              raw[cartonAt.get(index) ?? index]?.[columns.ma_thung],
              shown[cartonAt.get(index) ?? index]?.[columns.ma_thung],
            ),
      so_luong: read("so_luong"),
      ma_quet: read("ma_quet"),
      rounded: [columns.serial, columns.ma_quet].some((column) => {
        const value = raw[index]?.[column];
        return typeof value === "number" && value >= 1e15;
      }),
    };
    // Ô gộp kéo quá dòng cuối không tạo ra dòng quét mới.
    if (
      COLUMNS.some((key) => key !== "ma_thung" && row[key] !== "") ||
      (cartonRows && read("ma_thung") !== "")
    )
      rows.push(row);
  }
  if (rows.length === 0)
    throw new ScanExcelError(t("inbound.receive.import.errEmpty"));
  if (rows.length > SCAN_IMPORT_MAX_ROWS)
    throw new ScanExcelError(t("inbound.receive.import.errTooMany"));
  return rows;
}

function compositeFields(code: string): Record<string, string> {
  return Object.fromEntries(
    code
      .split("|")
      .slice(1)
      .map((segment) => {
        const at = segment.indexOf("=");
        return [segment.slice(0, at).trim(), segment.slice(at + 1).trim()];
      }),
  );
}

/** Mã cần hỏi server "đã có trong hệ thống chưa" (không gồm mã hộp linh kiện). */
export function scanRowIdentity(row: ScanExcelRow): string {
  const scanned = row.ma_quet.trim().toUpperCase();
  if (parseBoxCode(scanned)) return "";
  if (/^HN\d+\|/.test(scanned)) return compositeFields(scanned).ITEM ?? "";
  return scanned || row.serial.trim().toUpperCase();
}

export function scanRowCarton(row: ScanExcelRow): string {
  return row.ma_thung.trim().toUpperCase();
}

/**
 * Bước "Kiểm tra": áp trước các luật mà API quét sẽ áp cho từng dòng để người dùng
 * thấy lỗi ngay trên file. API vẫn là nơi quyết định khi ghi nhận.
 */
export function checkScanRows(
  rows: ScanExcelRow[],
  context: {
    lines: InboundLine[];
    entries: InboundScanEntry[];
    taken: TakenScanCode[];
    defaultLot: string;
  },
  t: TranslateFn,
): ScanImportItem[] {
  const skus = new Map<
    string,
    { code: string; component: boolean; document: number; used: number }
  >();
  for (const line of context.lines) {
    const key = line.sku.trim().toUpperCase();
    const current = skus.get(key);
    skus.set(key, {
      code: line.sku,
      component: line.productType.toUpperCase() === "COMPONENT",
      document: (current?.document ?? 0) + line.expected,
      used: (current?.used ?? 0) + line.scanned,
    });
  }
  const inDocument = new Set(
    context.entries
      .filter((entry) => entry.status === "ACTIVE")
      .flatMap((entry) => [
        entry.candidateItemUnique,
        entry.itemCode,
        entry.serialNumber,
      ])
      .filter(Boolean)
      .map((code) => String(code).toUpperCase()),
  );
  // Mã thùng và mã máy là hai loại mã khác nhau nên tra riêng.
  const isCarton = (row: TakenScanCode) => row.status.startsWith("CARTON_");
  const takenMap = (carton: boolean) =>
    new Map(
      context.taken
        .filter((row) => isCarton(row) === carton)
        .map((row) => [row.code.toUpperCase(), row]),
    );
  const taken = takenMap(false);
  const takenCartons = takenMap(true);
  const identities = new Set(rows.map(scanRowIdentity).filter(Boolean));
  // Mỗi thùng chỉ chứa một mã hàng, tính cả các máy đã quét trong phiếu.
  const cartonSkus = new Map<string, string>();
  for (const entry of context.entries)
    if (entry.status === "ACTIVE" && entry.containerCode && entry.sku)
      cartonSkus.set(
        entry.containerCode.toUpperCase(),
        entry.sku.trim().toUpperCase(),
      );
  const seen = new Map<string, number>();

  return rows.map((source) => {
    const skuKey = source.ma_sku.trim().toUpperCase();
    const serial = source.serial.trim().toUpperCase();
    const scanned = source.ma_quet.trim().toUpperCase();
    const box = parseBoxCode(scanned);
    const composite = /^HN\d+\|/.test(scanned)
      ? compositeFields(scanned)
      : null;
    const identity = scanRowIdentity(source);
    const cartonCode = scanRowCarton(source);
    const explicitLot = source.so_lo.trim().toUpperCase();
    const lotNo =
      explicitLot || composite?.LOT || context.defaultLot.trim().toUpperCase();
    const sku = skus.get(skuKey);
    const quantityText = source.so_luong.trim();
    const quantity = quantityText === "" ? 1 : Number(quantityText);
    const item: ScanImportItem = {
      row: source.row,
      source,
      sku: sku?.code ?? source.ma_sku.trim(),
      code: box?.boxCode ?? identity,
      lotNo,
      cartonCode,
      quantity: Number.isFinite(quantity) ? quantity : 0,
      payload: "",
    };
    const fail = (error: string): ScanImportItem => ({ ...item, error });

    if (!skuKey) return fail(t("inbound.receive.import.rowNoSku"));
    if (!sku) return fail(t("inbound.receive.import.rowSkuNotInDocument"));
    if (lotNo && !isValidLotNo(lotNo))
      return fail(t("inbound.scan.lotInvalid"));
    if (composite?.LOT && explicitLot && composite.LOT !== explicitLot)
      return fail(t("inbound.receive.import.rowLotMismatch"));
    const embeddedSku = box?.skuCode ?? composite?.SKU;
    if (embeddedSku && embeddedSku !== skuKey)
      return fail(
        t("inbound.receive.import.rowCodeOtherSku", { sku: embeddedSku }),
      );

    if (cartonCode) {
      const used = takenCartons.get(cartonCode);
      const cartonSku = cartonSkus.get(cartonCode);
      if (sku.component || box)
        return fail(t("inbound.receive.import.rowCartonComponent"));
      if (!isValidCartonCode(cartonCode))
        return fail(t("inbound.carton.fieldInvalid"));
      if (identities.has(cartonCode))
        return fail(t("inbound.receive.import.rowCartonIsSerial"));
      if (used?.status === "CARTON_RECEIVED")
        return fail(t("inbound.receive.import.rowCartonReceived"));
      if (used?.status === "CARTON_RECEIVING")
        return fail(
          t("inbound.receive.import.rowCartonReceiving") +
            (used.docNo ? ` (${used.docNo})` : ""),
        );
      if (used) return fail(t("inbound.receive.import.rowCartonTaken"));
      if (cartonSku && cartonSku !== skuKey)
        return fail(
          t("inbound.receive.import.rowCartonOtherSku", { sku: cartonSku }),
        );
    }

    if (box) {
      if (!sku.component)
        return fail(t("inbound.receive.import.rowBoxNotComponent"));
      if (!/^\d+$/.test(quantityText) || quantity < 1)
        return fail(t("inbound.receive.import.rowBoxQuantity"));
      item.payload = box.boxCode;
    } else {
      if (!identity)
        return fail(
          t(
            sku.component
              ? "inbound.receive.import.rowComponentNeedsBox"
              : "inbound.receive.import.rowNoSerial",
            { sku: sku.code },
          ),
        );
      if (quantity !== 1)
        return fail(t("inbound.receive.import.rowSerialQuantity"));
      if (source.rounded)
        return fail(t("inbound.receive.import.rowSerialRounded"));
      if (
        /[^\x20-\x7e]|\|/.test(identity) ||
        identity.length > CODE_MAX ||
        skuKey.includes("|")
      )
        return fail(t("inbound.receive.import.rowBadCode"));

      const firstRow = seen.get(identity);
      if (firstRow !== undefined)
        return fail(
          t("inbound.receive.import.rowDuplicate", { row: firstRow }),
        );
      seen.set(identity, source.row);
      const used = taken.get(identity);
      if (inDocument.has(identity) || used?.status === "IN_DOCUMENT")
        return fail(t("inbound.receive.import.rowInDocument"));
      if (used)
        return fail(
          used.status === "RECEIVING"
            ? t("inbound.receive.import.rowReceiving") +
                (used.docNo ? ` (${used.docNo})` : "")
            : used.docNo
              ? t("inbound.receive.import.rowRegisteredAt", { doc: used.docNo })
              : t("inbound.receive.import.rowRegistered"),
        );
      item.payload = composite
        ? scanned
        : `HN1|SKU=${skuKey}|ITEM=${identity}${serial && serial !== identity ? `|SER=${serial}` : ""}`;
    }

    if (sku.used + quantity > sku.document)
      return fail(
        t("inbound.receive.import.rowOverDocument", {
          sku: sku.code,
          scanned: sku.used,
          expected: sku.document,
        }),
      );
    sku.used += quantity;
    if (cartonCode) cartonSkus.set(cartonCode, skuKey);
    return item;
  });
}

export function writeSheet(rows: unknown[][], name: string, fileName: string) {
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  sheet["!cols"] = (rows[0] ?? []).map(() => ({ wch: 24 }));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, name);
  XLSX.writeFile(workbook, fileName);
}

export function downloadScanTemplate(): void {
  writeSheet([[...COLUMNS]], "Ma quet", "Mau_import_ma_quet_nhap_kho.xlsx");
}

/** File lỗi giữ nguyên các cột mẫu nên sửa xong import lại được ngay. */
export function downloadScanErrors(
  rows: { source: ScanExcelRow; error: string }[],
  documentCode: string,
): void {
  writeSheet(
    [
      [...COLUMNS, "dong", "loi"],
      ...rows.map(({ source, error }) => [
        ...COLUMNS.map((key) => source[key]),
        source.row,
        error,
      ]),
    ],
    "Dong loi",
    `Loi_import_ma_quet_${documentCode}.xlsx`,
  );
}
