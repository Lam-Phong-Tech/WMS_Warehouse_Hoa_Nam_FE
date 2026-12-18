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
  /** Số đã quét — dòng đã quét không đổi mã, không giảm dưới số này, không xóa. */
  scanned: number;
  /** Người dùng đã rời ô Mã hàng mà chưa chọn mã. */
  touched?: boolean;
}

export function newDraftLine(): DraftLine {
  return {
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
    scanned: 0,
  };
}

/** Giá mặc định theo SKU: giá mua cố định → trống thì giá mua gần nhất. */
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
    priceSource: source,
    unitPrice:
      source === "FIXED" ? String(fixed) : source === "LAST" ? String(last) : "",
  };
}

export function lineAmount(line: DraftLine): number | null {
  const qty = Number(line.qty);
  const price = line.unitPrice === "" ? NaN : Number(line.unitPrice);
  if (!line.productId || !Number.isFinite(qty) || !Number.isFinite(price)) {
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
    const qty = Number(line.qty);
    if (!line.productId) {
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

