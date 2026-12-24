import {
  nullableApiNumber,
  requiredApiIdentity,
  requiredApiState,
} from "@/shared/api/api-read-values";
import { API_ENDPOINTS } from "@/shared/api/endpoints";
import { http } from "@/shared/api/http";
import { readAllApiPages } from "@/shared/api/read-all-pages";
import type { MasterStatus } from "@/modules/master-data/types/mvp-master.types";

/**
 * REQ-SRS-029 / SRS §8.3 SCR-MST-01: năm bảng catalog master nuôi form tạo SKU
 * (brand / category / model / power source / package variant). Cùng contract
 * GET|POST /{resource} + PATCH /{resource}/{id}, chỉ khác cặp cột code/name nên
 * gom về một service thay vì năm bản sao.
 */
export type CatalogMasterKind =
  | "BRAND"
  | "CATEGORY"
  | "MODEL"
  | "POWER_SOURCE"
  | "PACKAGE"
  | "UNIT"
  | "ITEM_CATEGORY";

/** LINKED: đã có trên MISA · PENDING: đã gửi, chờ MISA tạo · MISSING: MISA đã xoá. */
export type MisaLinkState = "LINKED" | "PENDING" | "MISSING";

export interface MisaLink {
  connection: string;
  state: MisaLinkState;
  /** Lúc gửi sang MISA, chỉ có khi đang chờ. */
  pushed_at?: string | null;
}

export interface CatalogMasterRecord {
  id: string;
  code: string;
  name: string;
  description: string | null;
  sort_order: number;
  status: MasterStatus;
  /** null khi bảng master chưa có cột version — khi đó bỏ qua If-Match. */
  version: number | null;
  /** Chỉ product_models tham chiếu brand. */
  brand_id: string | null;
  /** Chỉ Nhóm VTHH có nhóm cha. */
  parent_id?: string | null;
  /** Đơn vị tính và Nhóm VTHH: liên kết theo từng kết nối MISA (HN, HCM). */
  misa?: MisaLink[];
}

export interface CatalogMasterPayload {
  code: string;
  name: string;
  description?: string | null;
  sort_order?: number;
  status: MasterStatus;
  brand_id?: string | null;
  parent_id?: string | null;
}

export interface CatalogMasterListParams {
  keyword?: string;
  status?: MasterStatus | "";
  page?: number;
  per_page?: number;
}

export interface CatalogMasterPage {
  data: CatalogMasterRecord[];
  meta: Record<string, unknown>;
}

interface CatalogMasterDefinition {
  endpoint: string;
  detailEndpoint: string;
  codeField: string;
  nameField: string;
  /** BR-MST: chỉ product_models nhận brand_id (và brand phải ACTIVE). */
  supportsBrand: boolean;
}

const CATALOG_MASTER_DEFINITIONS: Record<
  CatalogMasterKind,
  CatalogMasterDefinition
> = {
  BRAND: {
    endpoint: API_ENDPOINTS.BRANDS,
    detailEndpoint: API_ENDPOINTS.BRAND,
    codeField: "brand_code",
    nameField: "brand_name",
    supportsBrand: false,
  },
  CATEGORY: {
    endpoint: API_ENDPOINTS.PRODUCT_CATEGORIES,
    detailEndpoint: API_ENDPOINTS.PRODUCT_CATEGORY,
    codeField: "category_code",
    nameField: "category_name",
    supportsBrand: false,
  },
  MODEL: {
    endpoint: API_ENDPOINTS.PRODUCT_MODELS,
    detailEndpoint: API_ENDPOINTS.PRODUCT_MODEL,
    codeField: "model_code",
    nameField: "model_name",
    supportsBrand: true,
  },
  POWER_SOURCE: {
    endpoint: API_ENDPOINTS.POWER_SOURCES,
    detailEndpoint: API_ENDPOINTS.POWER_SOURCE,
    codeField: "power_source_code",
    nameField: "power_source_name",
    supportsBrand: false,
  },
  PACKAGE: {
    endpoint: API_ENDPOINTS.PACKAGE_VARIANTS,
    detailEndpoint: API_ENDPOINTS.PACKAGE_VARIANT,
    codeField: "package_code",
    nameField: "package_name",
    supportsBrand: false,
  },
  // Đơn vị tính không có mã (MISA cũng vậy): tên vừa là mã vừa là tên.
  UNIT: {
    endpoint: API_ENDPOINTS.UNITS,
    detailEndpoint: API_ENDPOINTS.UNIT,
    codeField: "unit_name",
    nameField: "unit_name",
    supportsBrand: false,
  },
  // Nhóm VTHH: thêm ở WMS rồi tạo trên MISA; API không có sửa nên không có PATCH.
  ITEM_CATEGORY: {
    endpoint: API_ENDPOINTS.ITEM_CATEGORIES,
    detailEndpoint: API_ENDPOINTS.ITEM_CATEGORIES,
    codeField: "category_code",
    nameField: "category_name",
    supportsBrand: false,
  },
};

/** Danh mục đồng bộ với MISA (có cột MISA, nút Đồng bộ). */
export function catalogMasterHasMisa(kind: CatalogMasterKind): boolean {
  return kind === "UNIT" || kind === "ITEM_CATEGORY";
}

/** Danh mục chỉ thêm mới được ở WMS; sửa trên MISA rồi đồng bộ về. */
export function catalogMasterIsCreateOnly(kind: CatalogMasterKind): boolean {
  return kind === "ITEM_CATEGORY";
}

export function catalogMasterSupportsBrand(kind: CatalogMasterKind): boolean {
  return CATALOG_MASTER_DEFINITIONS[kind].supportsBrand;
}

type RawRecord = Record<string, unknown>;

function text(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}

function cleanParams(params: CatalogMasterListParams) {
  return Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== undefined && value !== null && value !== "",
    ),
  );
}

function toMisaLinks(value: unknown): MisaLink[] {
  return (Array.isArray(value) ? (value as RawRecord[]) : []).map((link) => ({
    connection: text(link.connection),
    state: requiredApiState(text(link.state), [
      "LINKED",
      "PENDING",
      "MISSING",
    ] as const),
    ...(link.pushed_at ? { pushed_at: text(link.pushed_at) } : {}),
  }));
}

function toRecord(
  kind: CatalogMasterKind,
  row: RawRecord,
): CatalogMasterRecord {
  const definition = CATALOG_MASTER_DEFINITIONS[kind];
  const rawVersion = nullableApiNumber(row.version);
  const status = text(row.status).toUpperCase();
  return {
    id: requiredApiIdentity(row.id),
    code: text(row[definition.codeField]),
    name: text(row[definition.nameField]),
    description: row.description === null ? null : text(row.description),
    sort_order: Number.isFinite(Number(row.sort_order))
      ? Number(row.sort_order)
      : 0,
    status: requiredApiState(status, ["ACTIVE", "INACTIVE"] as const),
    version: rawVersion,
    brand_id: definition.supportsBrand ? text(row.brand_id) || null : null,
    ...(kind === "ITEM_CATEGORY"
      ? { parent_id: text(row.parent_id) || null }
      : {}),
    ...(catalogMasterHasMisa(kind) ? { misa: toMisaLinks(row.misa) } : {}),
  };
}

function toBody(
  kind: CatalogMasterKind,
  payload: CatalogMasterPayload,
): RawRecord {
  const definition = CATALOG_MASTER_DEFINITIONS[kind];
  const description = payload.description?.trim();
  if (kind === "ITEM_CATEGORY") {
    return {
      [definition.codeField]: payload.code.trim(),
      [definition.nameField]: payload.name.trim(),
      description: description ? description : null,
      parent_id: payload.parent_id || null,
    };
  }
  const body: RawRecord = {
    [definition.codeField]: payload.code.trim(),
    [definition.nameField]: payload.name.trim(),
    description: description ? description : null,
    status: payload.status,
    sort_order: Number.isFinite(Number(payload.sort_order))
      ? Number(payload.sort_order)
      : 0,
  };
  if (definition.supportsBrand) {
    body.brand_id = payload.brand_id?.trim() || null;
  }
  return body;
}

export async function getCatalogMasters(
  kind: CatalogMasterKind,
  params: CatalogMasterListParams,
): Promise<CatalogMasterPage> {
  const result = await http.getPage<RawRecord[]>(
    CATALOG_MASTER_DEFINITIONS[kind].endpoint,
    { params: cleanParams({ ...params, per_page: params.per_page ?? 10 }) },
  );
  const rows = Array.isArray(result.data) ? result.data : [];
  return { data: rows.map((row) => toRecord(kind, row)), meta: result.meta };
}

export async function createCatalogMaster(
  kind: CatalogMasterKind,
  payload: CatalogMasterPayload,
): Promise<CatalogMasterRecord> {
  const created = await http.post<RawRecord>(
    CATALOG_MASTER_DEFINITIONS[kind].endpoint,
    toBody(kind, payload),
  );
  return toRecord(kind, created ?? {});
}

/**
 * BR-MST-01..07: đổi mã master đã được SKU tham chiếu bị BE chặn bằng 409
 * MASTER_CODE_IMMUTABLE_AFTER_USE; đổi trạng thái sang INACTIVE là cách "xoá"
 * duy nhất. If-Match chỉ gửi khi bản ghi có version để BE so khớp
 * optimistic-locking (412 STALE_VERSION khi bản ghi đã đổi ở phiên khác).
 */
export async function updateCatalogMaster(
  kind: CatalogMasterKind,
  id: string,
  payload: CatalogMasterPayload,
  version: number | null,
): Promise<CatalogMasterRecord> {
  const updated = await http.patch<RawRecord>(
    CATALOG_MASTER_DEFINITIONS[kind].detailEndpoint.replace(":id", id),
    toBody(kind, payload),
    version === null ? undefined : { headers: { "If-Match": String(version) } },
  );
  return toRecord(kind, updated ?? {});
}

/** Model chỉ được gắn brand ACTIVE (BE trả 422 BRAND_NOT_ACTIVE khi vi phạm). */
export async function getActiveBrandOptions(): Promise<CatalogMasterRecord[]> {
  return readAllApiPages<CatalogMasterRecord>(
    (page) =>
      getCatalogMasters("BRAND", {
        status: "ACTIVE",
        per_page: 200,
        page,
      }),
    (brand) => brand.id,
  );
}

/** Nhóm cha chọn được khi thêm Nhóm VTHH. */
export async function getActiveItemCategoryOptions(): Promise<
  CatalogMasterRecord[]
> {
  return readAllApiPages<CatalogMasterRecord>(
    (page) =>
      getCatalogMasters("ITEM_CATEGORY", {
        status: "ACTIVE",
        per_page: 200,
        page,
      }),
    (category) => category.id,
  );
}

export interface UnitMisaStatus {
  /** Máy chủ có cho phép tạo dữ liệu trên MISA hay không. */
  write_enabled: boolean;
  connections: Array<{
    key: string;
    name: string;
    last_success_at: string | null;
    last_failed: boolean;
  }>;
}

export interface UnitMisaSyncResult {
  connection: string;
  error: { code: string; message: string } | null;
  created?: number;
  linked?: number;
  renamed?: number;
  status_changed?: number;
  missing?: number;
}

/** MISA phản hồi chậm hơn API nội bộ, nhất là khi phải xin token mới. */
const MISA_TIMEOUT_MS = 120_000;

export async function getUnitMisaStatus(): Promise<UnitMisaStatus> {
  return http.get<UnitMisaStatus>(API_ENDPOINTS.UNITS_MISA);
}

export async function syncUnitsFromMisa(): Promise<UnitMisaSyncResult[]> {
  return http.post<UnitMisaSyncResult[]>(
    API_ENDPOINTS.UNITS_MISA_SYNC,
    {},
    { timeout: MISA_TIMEOUT_MS },
  );
}

export async function pushUnitToMisa(
  id: string,
  connection: string,
): Promise<CatalogMasterRecord> {
  const row = await http.post<RawRecord>(
    API_ENDPOINTS.UNIT_MISA_PUSH.replace(":id", id),
    { connection },
    { timeout: MISA_TIMEOUT_MS },
  );
  return toRecord("UNIT", row ?? {});
}

export async function pushItemCategoryToMisa(
  id: string,
  connection: string,
): Promise<CatalogMasterRecord> {
  const row = await http.post<RawRecord>(
    API_ENDPOINTS.ITEM_CATEGORY_MISA_PUSH.replace(":id", id),
    { connection },
    { timeout: MISA_TIMEOUT_MS },
  );
  return toRecord("ITEM_CATEGORY", row ?? {});
}

export async function getItemCategoryMisaStatus(): Promise<UnitMisaStatus> {
  return http.get<UnitMisaStatus>(API_ENDPOINTS.ITEM_CATEGORIES_MISA);
}

export async function syncItemCategoriesFromMisa(): Promise<
  UnitMisaSyncResult[]
> {
  return http.post<UnitMisaSyncResult[]>(
    API_ENDPOINTS.ITEM_CATEGORIES_MISA_SYNC,
    {},
    { timeout: MISA_TIMEOUT_MS },
  );
}
