import { http } from "@/shared/api/http";
import { API_ENDPOINTS } from "@/shared/api/endpoints";
import type {
  SkuAccountingInput,
  SkuUnitConversionInput,
} from "@/modules/master-data/types/mvp-master.types";

/**
 * Liên kết SKU ↔ Vật tư hàng hóa MISA AMIS (docs/MISA_AMIS_SKU_Link_Plan.md ở
 * BE): chiều về (GĐ2) và đẩy SKU sang MISA (GĐ4, `pushSkuToMisa`).
 */

/** LINKED · PENDING (đã gửi, chờ MISA tạo) · MISSING (MISA đã xoá) · FAILED. */
export type SkuMisaState = "LINKED" | "PENDING" | "MISSING" | "FAILED";

export interface SkuMisaDiffField {
  wms: string | null;
  misa: string | null;
}

export interface SkuMisaLink {
  connection: string;
  state: SkuMisaState;
  amis_id: string;
  amis_code: string | null;
  amis_inactive: boolean;
  /** Trường lệch WMS ↔ MISA (code, name, unit, status); null = khớp. */
  diff: Record<string, SkuMisaDiffField> | null;
  /** Lý do lần gửi sang MISA gần nhất bị lỗi (state FAILED). */
  last_error?: string | null;
  pushed_at?: string | null;
}

export interface SkuMisaStatus {
  write_enabled: boolean;
  /** Tài khoản cho mục Thông tin ngầm định (config amis.account_options). */
  account_options?: string[];
  /** Nhóm HHDV chịu thuế TTĐB (config amis.special_tax_groups). */
  special_tax_groups?: Array<{ code: string; name: string }>;
  connections: Array<{
    key: string;
    name: string;
    last_success_at: string | null;
    last_failed: boolean;
    item_count: number;
    /** Được tạo VTHH trên kết nối này (ghi được kho thuộc kết nối). */
    can_push?: boolean;
  }>;
}

export interface SkuMisaPushResult {
  connection: string;
  /** PENDING: MISA đã nhận; LINKED: MISA đã có; FAILED/null: lỗi. */
  state: SkuMisaState | null;
  message: string;
  error: { code: string; message: string; fix_in_wms?: boolean } | null;
}

export interface SkuMisaSyncResult {
  connection: string;
  error: { code: string; message: string } | null;
  linked?: number;
  confirmed?: number;
  restored?: number;
  missing?: number;
  diff?: number;
  unmatched?: number;
  duplicates?: number;
}

export interface MisaItem {
  amis_id: string;
  code: string;
  name: string | null;
  unit_name: string | null;
  category_names: string | null;
  sale_price1: number | null;
  inactive: boolean;
  /** SKU đang dùng cùng mã (đã liên kết hoặc chỉ trùng mã); null = chưa có SKU. */
  sku: { sku_id: string; sku_code: string; linked: boolean } | null;
}

export interface MisaPrefill {
  sku: {
    sku_code: string;
    sku_name: string | null;
    sku_type: "PRODUCT" | "COMPONENT";
    unit: string | null;
    min_stock: number | null;
    status: "ACTIVE" | "INACTIVE";
  };
  /** Trường kế toán đọc từ VTHH; trường MISA bỏ trống thì không có. */
  accounting: Partial<Omit<SkuAccountingInput, "version">> & {
    category_names?: string;
  };
  misa: {
    connection: string;
    amis_id: string;
    amis_code: string;
    unit_known: boolean;
    existing_sku_id: string | null;
    /** Phần MISA có nhưng không điền được (đơn vị chuyển đổi, kho ngầm định). */
    warnings?: string[];
  };
}

/** MISA phản hồi chậm hơn API nội bộ, nhất là khi phải xin token mới. */
const MISA_TIMEOUT_MS = 120_000;

export function getSkuMisaStatus(): Promise<SkuMisaStatus> {
  return http.get<SkuMisaStatus>(API_ENDPOINTS.PRODUCTS_MISA);
}

export function syncSkusFromMisa(): Promise<SkuMisaSyncResult[]> {
  return http.post<SkuMisaSyncResult[]>(
    API_ENDPOINTS.PRODUCTS_MISA_SYNC,
    {},
    { timeout: MISA_TIMEOUT_MS },
  );
}

/** sku_id → liên kết theo từng kết nối. */
export async function getSkuMisaLinks(
  skuIds: string[],
): Promise<Record<string, SkuMisaLink[]>> {
  const ids = [...new Set(skuIds.filter(Boolean))].slice(0, 200);
  if (!ids.length) return {};
  return (
    (await http.get<Record<string, SkuMisaLink[]>>(
      API_ENDPOINTS.PRODUCTS_MISA_LINKS,
      { params: { sku_ids: ids.join(",") } },
    )) ?? {}
  );
}

export async function searchMisaItems(params: {
  connection: string;
  q?: string;
  without_sku?: boolean;
  limit?: number;
}): Promise<MisaItem[]> {
  return (
    (await http.get<MisaItem[]>(API_ENDPOINTS.PRODUCTS_MISA_ITEMS, {
      params: {
        connection: params.connection,
        q: params.q?.trim() || undefined,
        without_sku: params.without_sku ? 1 : undefined,
        limit: params.limit ?? 20,
      },
    })) ?? []
  );
}

export function getMisaPrefill(
  connection: string,
  amisId: string,
): Promise<MisaPrefill> {
  return http.get<MisaPrefill>(
    API_ENDPOINTS.PRODUCTS_MISA_PREFILL.replace(
      ":amisId",
      encodeURIComponent(amisId),
    ),
    { params: { connection } },
  );
}

/** Một dòng tab "Có trên MISA, chưa có SKU": VTHH gộp theo mã qua HN/HCM. */
export interface MisaUnlinkedItem {
  code: string;
  name: string | null;
  unit_name: string | null;
  category_names: string | null;
  sale_price1: number | null;
  inactive: boolean;
  sources: Array<{ connection: string; amis_id: string }>;
}

export async function getMisaUnlinkedItems(params: {
  q?: string;
  page?: number;
  per_page?: number;
}): Promise<{ data: MisaUnlinkedItem[]; total: number }> {
  const result = await http.getPage<MisaUnlinkedItem[]>(
    API_ENDPOINTS.PRODUCTS_MISA_UNLINKED,
    {
      params: {
        q: params.q?.trim() || undefined,
        page: params.page ?? 1,
        per_page: params.per_page ?? 20,
      },
    },
  );
  return {
    data: Array.isArray(result.data) ? result.data : [],
    total: Number(result.meta?.total ?? 0),
  };
}

export interface MisaBulkCreateResult {
  created: number;
  failed: number;
  results: Array<{
    connection: string;
    amis_id: string;
    sku_id: string | null;
    sku_code?: string;
    linked?: string[];
    warning?: string | null;
    error: { code: string; message: string } | null;
  }>;
}

/** Tạo SKU nháp từ các VTHH đã chọn (tối đa 50 mỗi lần). */
export function bulkCreateSkusFromMisa(
  items: Array<{ connection: string; amis_id: string }>,
): Promise<MisaBulkCreateResult> {
  return http.post<MisaBulkCreateResult>(
    API_ENDPOINTS.PRODUCTS_MISA_BULK_CREATE,
    { items },
    { timeout: MISA_TIMEOUT_MS },
  );
}

/** Tạo SKU thành VTHH trên các kết nối MISA (cũng dùng cho "Gửi lại"). */
export function pushSkuToMisa(
  skuId: string,
  connections: string[],
): Promise<{ results: SkuMisaPushResult[]; links: SkuMisaLink[] }> {
  return http.post(
    API_ENDPOINTS.PRODUCT_MISA_PUSH.replace(":id", encodeURIComponent(skuId)),
    { connections },
    { timeout: MISA_TIMEOUT_MS },
  );
}

/** Trạng thái hiển thị của một liên kết: LINKED có diff được coi là "Lệch". */
export function skuMisaDisplayState(link: SkuMisaLink): SkuMisaState | "DIFF" {
  return link.state === "LINKED" && link.diff ? "DIFF" : link.state;
}

/** Hồ sơ kế toán đã lưu; `exists=false` là mặc định (Tính chất = Hàng hóa). */
export interface SkuAccountingProfile extends SkuAccountingInput {
  sku_id: string;
  exists: boolean;
  item_categories: Array<{
    id: string;
    code: string;
    name: string;
    status: string;
  }>;
  default_warehouse: { id: string; code: string; name: string } | null;
  unit_conversions?: Array<
    SkuUnitConversionInput & { unit_name?: string | null; description?: string }
  >;
}

export function getSkuAccountingProfile(
  skuId: string,
): Promise<SkuAccountingProfile> {
  return http.get<SkuAccountingProfile>(
    API_ENDPOINTS.PRODUCT_ACCOUNTING_PROFILE.replace(
      ":id",
      encodeURIComponent(skuId),
    ),
  );
}
