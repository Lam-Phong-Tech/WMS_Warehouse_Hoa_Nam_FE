import type { InboundSkuOption } from "@/modules/inbound/services/inboundSkuLookupService";
import type { InboundPriceSource } from "@/modules/inbound/types";

/** Một dòng hàng đang soạn trên form phiếu nhập (lập danh sách trước, kiểu MISA). */
export interface DraftLine {
  key: string;
  /** Dòng đã lưu trên server. */
  id?: string;
  productId: string;
  skuCode: string;
  skuName: string;
  unit: string;
  /** Chữ đang gõ ở ô Mã hàng khi chưa chọn được mã. */
  skuText: string;
  qty: string;
  priceSource: InboundPriceSource | "";
  unitPrice: string;
  fixedPrice: number | null;
  lastPrice: number | null;
  salePrice: number | null;
  /** Số đã quét — dòng đã quét không đổi mã, không giảm dưới số này, không xóa. */
  scanned: number;
  /** Người dùng đã rời ô Mã hàng mà chưa chọn mã. */
  touched?: boolean;
  /** Kho nhận của dòng; khác nhau giữa các dòng thì khi lưu tách mỗi kho một phiếu. */
  warehouseId: string;
  /** TK Nợ / TK Có; trống = tài khoản mặc định theo cấu hình kết nối MISA của kho. */
  debitAccount: string;
  creditAccount: string;
  /** Dòng ghi chú (diễn giải MISA): không mã hàng, không tính tiền, không quét. */
  isNote?: boolean;
  noteText?: string;
}

/** Dùng khi chưa tải được tài khoản mặc định của kho. */
export const DEFAULT_DEBIT_ACCOUNT = "1561";
export const DEFAULT_CREDIT_ACCOUNT = "3311";
/** Gợi ý khi chưa đọc được danh mục tài khoản của MISA. */
export const DEBIT_ACCOUNTS = ["1561", "1562", "152", "153"];
export const CREDIT_ACCOUNTS = ["3311", "1111", "1121"];

export function newDraftLine(warehouseId = ""): DraftLine {
  return {
    warehouseId,
    debitAccount: "",
    creditAccount: "",
    key: crypto.randomUUID(),
    productId: "",
    skuCode: "",
    skuName: "",
    unit: "",
    skuText: "",
    qty: "1",
    priceSource: "",
    unitPrice: "",
    fixedPrice: null,
    lastPrice: null,
    salePrice: null,
    scanned: 0,
  };
}

export function newNoteLine(): DraftLine {
  return { ...newDraftLine(), isNote: true, noteText: "" };
}

/** Dòng hàng chưa nhập gì (dòng trống mặc định) — bỏ qua khi lưu. */
export function isBlankLine(line: DraftLine): boolean {
  return (
    !line.isNote &&
    !line.id &&
    !line.productId &&
    !line.skuText.trim() &&
    line.scanned === 0
  );
}

/**
 * Giá mặc định theo SKU: giá mua cố định → trống thì giá mua gần nhất. Đơn giá bán
 * chỉ dùng khi người lập tự chọn.
 */
export function applySku(line: DraftLine, sku: InboundSkuOption): DraftLine {
  const fixed = sku.fixedUnitPrice ?? null;
  const last = sku.lastUnitPrice ?? null;
  const source: InboundPriceSource | "" =
    fixed !== null ? "FIXED" : last !== null ? "LAST" : "";
  return {
    ...line,
    productId: sku.skuId,
    skuCode: sku.skuCode,
    skuName: sku.skuName,
    unit: sku.unit,
    skuText: "",
    touched: false,
    fixedPrice: fixed,
    lastPrice: last,
    salePrice: sku.saleUnitPrice ?? null,
    priceSource: source,
    debitAccount: sku.inventoryAccount || line.debitAccount,
    unitPrice:
      source === "FIXED"
        ? String(fixed)
        : source === "LAST"
          ? String(last)
          : "",
  };
}

export function lineAmount(line: DraftLine): number | null {
  const qty = Number(line.qty);
  const price = line.unitPrice === "" ? NaN : Number(line.unitPrice);
  if (
    line.isNote ||
    !line.productId ||
    !Number.isFinite(qty) ||
    !Number.isFinite(price)
  ) {
    return null;
  }
  return Math.round(qty * price);
}

/** Lỗi theo dòng — trả về map key → thông báo. */
export function validateDraftLines(
  lines: DraftLine[],
  priceVisible: boolean,
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const line of lines) {
    if (line.isNote) {
      if (!line.noteText?.trim())
        errors[line.key] = "Nhập nội dung ghi chú hoặc xóa dòng.";
      continue;
    }
    const qty = Number(line.qty);
    if (!line.warehouseId) {
      errors[line.key] = "Chọn kho nhận cho dòng.";
    } else if (!line.productId) {
      errors[line.key] = line.skuText.trim()
        ? "Mã hàng không tồn tại trong danh mục."
        : "Chưa chọn mã hàng.";
    } else if (!Number.isInteger(qty) || qty < 1) {
      errors[line.key] = "Số lượng phải là số nguyên lớn hơn 0.";
    } else if (qty < line.scanned) {
      errors[line.key] =
        `Số lượng không được nhỏ hơn số đã quét (${line.scanned}).`;
    } else if (
      priceVisible &&
      line.priceSource === "MANUAL" &&
      (line.unitPrice === "" || !(Number(line.unitPrice) >= 0))
    ) {
      errors[line.key] = "Nhập đơn giá cho dòng chọn “Nhập giá khác”.";
    }
  }
  return errors;
}
