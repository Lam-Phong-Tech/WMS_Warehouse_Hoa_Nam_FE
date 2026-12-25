import { API_ENDPOINTS } from "@/shared/api/endpoints";
import { http } from "@/shared/api/http";

/** Một mã hàng cho ô "Mã hàng" của bảng dòng hàng phiếu nhập. */
export interface InboundSkuOption {
  skuId: string;
  skuCode: string;
  skuName: string;
  unit: string;
  skuType: string;
  /** Tồn khả dụng ở kho đang chọn (mọi kho khi chưa chọn kho). */
  stockQty: number;
  /** Chỉ có khi người dùng có quyền xem giá (inbound.price.manage). */
  fixedUnitPrice?: number | null;
  lastUnitPrice?: number | null;
  saleUnitPrice?: number | null;
  /** TK kho của SKU (TK Nợ mặc định) — chỉ có khi có quyền giá. */
  inventoryAccount?: string;
}

interface RawSku {
  sku_id: string;
  sku_code: string;
  sku_name: string | null;
  unit: string | null;
  sku_type: string | null;
  stock_qty: number | null;
  fixed_unit_price?: number | null;
  last_unit_price?: number | null;
  sale_unit_price?: number | null;
  inventory_account?: string | null;
}

function optionOf(row: RawSku): InboundSkuOption {
  return {
    skuId: String(row.sku_id),
    skuCode: row.sku_code,
    skuName: row.sku_name ?? "",
    unit: row.unit ?? "",
    skuType: row.sku_type ?? "",
    stockQty: Number(row.stock_qty ?? 0),
    ...("fixed_unit_price" in row
      ? {
          fixedUnitPrice: row.fixed_unit_price ?? null,
          lastUnitPrice: row.last_unit_price ?? null,
          saleUnitPrice: row.sale_unit_price ?? null,
          inventoryAccount: row.inventory_account ?? undefined,
        }
      : {}),
  };
}

export async function lookupInboundSkus(
  params: {
    keyword?: string;
    warehouseId?: string;
    inStock?: boolean;
    ids?: string[];
    /** Tra theo mã hàng (nhập dòng từ Excel). */
    codes?: string[];
    /** Số kết quả tối đa khi tìm theo từ khóa (BE: 1–200, mặc định 50). */
    limit?: number;
  },
  signal?: AbortSignal,
): Promise<InboundSkuOption[]> {
  const rows = await http.get<RawSku[]>(API_ENDPOINTS.INBOUND_SKU_LOOKUP, {
    params: {
      keyword: params.keyword || undefined,
      warehouse_id: params.warehouseId || undefined,
      in_stock: params.inStock ? 1 : undefined,
      ids: params.ids?.length ? params.ids : undefined,
      codes: params.codes?.length ? params.codes : undefined,
      limit: params.limit,
    },
    signal,
  });
  return (Array.isArray(rows) ? rows : []).map(optionOf);
}

/** Số NK dự kiến của một kho (chỉ xem trước, số chính thức cấp lúc lưu phiếu). */
export interface InboundNextNumber {
  warehouseId: string;
  docNo: string | null;
}

export async function peekInboundNumbers(warehouseIds: string[]): Promise<InboundNextNumber[]> {
  if (warehouseIds.length === 0) return [];
  const rows = await http.get<{ warehouse_id: string; doc_no: string | null }[]>(
    API_ENDPOINTS.INBOUND_NEXT_NUMBER,
    { params: { warehouse_ids: warehouseIds } },
  );
  return (Array.isArray(rows) ? rows : []).map((row) => ({
    warehouseId: String(row.warehouse_id),
    docNo: row.doc_no ?? null,
  }));
}
