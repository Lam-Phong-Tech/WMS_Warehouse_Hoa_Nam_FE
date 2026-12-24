import {
  scanRowCarton,
  scanRowIdentity,
  writeSheet,
  type ScanExcelRow,
} from "@/modules/inbound/components/inbound-scan-excel";
import type { PromotionCopy } from "@/modules/master-data/components/promotion-copy";
import type {
  OutboundCodeCheck,
  OutboundLineRecord,
} from "@/modules/outbound/services/alignedOutboundService";

const COLUMNS = ["ma_sku", "serial", "ma_thung"] as const;

export interface OutboundImportItem {
  row: number;
  sku: string;
  serial: string;
  carton: string;
  /** Các máy sẽ vào phiếu: một máy, hoặc mọi máy còn trong thùng. */
  itemIds: string[];
  error?: string;
}

export const isWholeCarton = (item: OutboundImportItem) =>
  !item.serial && Boolean(item.carton);

/**
 * Bước "Kiểm tra": báo trước mọi lỗi mà API quét sẽ báo cho từng dòng, cộng thêm đối chiếu
 * giữa các dòng trong file. API vẫn là nơi quyết định khi ghi nhận.
 */
export function checkOutboundRows(
  rows: ScanExcelRow[],
  context: {
    lines: OutboundLineRecord[];
    checked: { items: OutboundCodeCheck[]; cartons: OutboundCodeCheck[] };
  },
  copy: PromotionCopy,
): OutboundImportItem[] {
  const skus = new Map<string, { ordered: number; used: number }>();
  for (const line of context.lines) {
    const key = (line.skuCode ?? "").toUpperCase();
    const current = skus.get(key) ?? { ordered: 0, used: 0 };
    skus.set(key, {
      ordered: current.ordered + line.expected,
      used: current.used + line.scanned,
    });
  }
  const byCode = (list: OutboundCodeCheck[]) =>
    new Map(list.map((entry) => [entry.code.toUpperCase(), entry]));
  const serials = byCode(context.checked.items);
  const cartons = byCode(context.checked.cartons);
  const seen = new Map<string, number>();

  return rows.map((source) => {
    const serial = scanRowIdentity(source);
    const carton = scanRowCarton(source);
    const item: OutboundImportItem = {
      row: source.row,
      sku: source.ma_sku.trim(),
      serial,
      carton,
      itemIds: [],
    };
    const fail = (error: string) => ({ ...item, error });
    if (!serial && !carton)
      return fail(
        copy("Thiếu serial hoặc mã thùng", "Missing serial or carton code"),
      );
    if (serial && source.rounded)
      return fail(
        copy(
          "Ô đang là kiểu số nên Excel làm mất các số cuối; đổi ô sang kiểu Text rồi nhập lại",
          "The cell is numeric so Excel dropped the last digits; format it as Text and import again",
        ),
      );
    const found = serial ? serials.get(serial) : cartons.get(carton);
    if (!found || found.status === "NOT_FOUND")
      return fail(
        serial
          ? copy("Không tìm thấy serial này", "Serial not found")
          : copy("Không tìm thấy mã thùng này", "Carton not found"),
      );
    if (found.status === "NOT_IN_STOCK")
      return fail(copy("Đã xuất khỏi kho", "Already issued from stock"));
    if (found.status === "OTHER_WAREHOUSE")
      return fail(
        copy("Hàng đang ở kho khác", "The goods are in another warehouse"),
      );
    if (found.status === "IN_DOCUMENT")
      return fail(
        copy("Đã quét trong phiếu này", "Already scanned in this slip"),
      );
    if (found.status === "HELD")
      return fail(
        copy("Đang được giữ ở phiếu", "Held by slip") +
          ` ${found.docNo || copy("xuất khác", "of another warehouse")}`,
      );
    if (found.status === "MIXED_SKU")
      return fail(
        copy(
          "Thùng có nhiều mã hàng, hãy xuất từng serial",
          "The carton holds several SKUs, issue each serial",
        ),
      );
    if (item.sku && item.sku.toUpperCase() !== found.skuCode.toUpperCase())
      return fail(
        copy("Mã này thuộc mã hàng", "This code belongs to SKU") +
          ` ${found.skuCode}`,
      );
    item.sku = found.skuCode;
    if (serial && carton && found.cartonCode.toUpperCase() !== carton)
      return fail(
        copy("Serial không nằm trong thùng", "The serial is not in carton") +
          ` ${carton}`,
      );
    const need = skus.get(found.skuCode.toUpperCase());
    if (!need)
      return fail(
        copy("Phiếu xuất không có mã hàng", "The slip does not contain SKU") +
          ` ${found.skuCode}`,
      );
    const duplicate = found.itemIds.map((id) => seen.get(id)).find(Boolean);
    if (duplicate)
      return fail(copy("Trùng với dòng", "Duplicate of row") + ` ${duplicate}`);
    const left = need.ordered - need.used;
    if (left <= 0)
      return fail(
        `${found.skuCode} ${copy("đã đủ, không nhận thêm:", "is already complete:")} ${need.ordered}/${need.ordered}`,
      );
    if (found.itemIds.length > left)
      return fail(
        copy(
          `Thùng còn ${found.itemIds.length} máy, phiếu chỉ cần thêm ${left}. Hãy xuất từng serial`,
          `The carton holds ${found.itemIds.length}, the slip needs only ${left} more. Issue each serial`,
        ),
      );
    need.used += found.itemIds.length;
    for (const id of found.itemIds) seen.set(id, source.row);
    return { ...item, itemIds: found.itemIds };
  });
}

export function downloadOutboundTemplate(): void {
  writeSheet([[...COLUMNS]], "Ma xuat", "Mau_nhap_ma_xuat_kho.xlsx");
}

/** File lỗi giữ nguyên các cột mẫu nên sửa xong nhập lại được ngay. */
export function downloadOutboundErrors(
  rows: { item: OutboundImportItem; error: string }[],
  documentCode: string,
): void {
  writeSheet(
    [
      [...COLUMNS, "dong", "loi"],
      ...rows.map(({ item, error }) => [
        item.sku,
        item.serial,
        item.carton,
        item.row,
        error,
      ]),
    ],
    "Dong loi",
    `Loi_nhap_ma_xuat_${documentCode}.xlsx`,
  );
}
