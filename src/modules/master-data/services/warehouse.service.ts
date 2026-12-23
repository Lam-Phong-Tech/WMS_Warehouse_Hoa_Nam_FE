import { API_ENDPOINTS } from "@/shared/api/endpoints";
import { http } from "@/shared/api/http";
import { WmsContractError } from "@/shared/api/wms-contract";

/** Gọi MISA qua WMS chậm hơn API thường: kéo danh mục rồi mới gửi. */
export const MISA_TIMEOUT_MS = 120_000;

type RawRecord = Record<string, unknown>;

export const CANONICAL_WAREHOUSE_CODE = "KHO-TONG-HN";

function rowsOf<T>(value: T[] | { data?: T[] }): T[] {
  return Array.isArray(value)
    ? value
    : Array.isArray(value.data)
      ? value.data
      : [];
}

function clean(params: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== "" && value !== undefined,
    ),
  );
}

function warehouseCode(row: RawRecord) {
  return String(row.code ?? row.warehouse_code ?? "")
    .trim()
    .toUpperCase();
}

function warehouseStatus(row: RawRecord) {
  return String(row.status ?? "")
    .trim()
    .toUpperCase();
}

/**
 * Hai kho HN/HCM (B2): có thể có nhiều kho ACTIVE. Bộ chọn "kho đang hoạt động"
 * chỉ fail-closed khi API trả về không có kho ACTIVE nào (dữ liệu lệch hợp đồng),
 * và luôn lọc lại theo status phòng BE bỏ qua tham số lọc.
 */
export function assertActiveWarehouses(rows: RawRecord[]): RawRecord[] {
  const matches = rows.filter((row) => warehouseStatus(row) === "ACTIVE");

  if (matches.length === 0) {
    throw new WmsContractError(
      "WMS_FE_ACTIVE_WAREHOUSE_MISSING",
      "Expected at least one ACTIVE warehouse, received 0",
    );
  }

  return matches;
}

/**
 * Xếp kho để form lập phiếu chọn sẵn đúng kho: chỉ giữ kho người dùng được GHI
 * (`writableIds` null = mọi kho), kho mặc định đứng đầu, kho HN (mã canonical)
 * đứng trước các kho còn lại để giữ hành vi cũ khi chưa cấu hình kho mặc định.
 */
export function orderWritableWarehouses(
  rows: RawRecord[],
  writableIds: readonly string[] | null | undefined,
  defaultId: string | null | undefined,
): RawRecord[] {
  const idOf = (row: RawRecord) =>
    String(row.id ?? row.warehouse_id ?? "").toLowerCase();
  const allowed =
    writableIds === null || writableIds === undefined
      ? rows
      : rows.filter((row) =>
          writableIds.map((id) => id.toLowerCase()).includes(idOf(row)),
        );
  const preferred = String(defaultId ?? "").toLowerCase();
  const rank = (row: RawRecord) =>
    preferred !== "" && idOf(row) === preferred
      ? 0
      : warehouseCode(row) === CANONICAL_WAREHOUSE_CODE
        ? 1
        : 2;

  return [...allowed].sort((a, b) => rank(a) - rank(b));
}

export async function fetchWarehouses(
  params: Record<string, unknown> = {},
): Promise<RawRecord[]> {
  const result = await http.getPage<RawRecord[] | { data?: RawRecord[] }>(
    API_ENDPOINTS.WAREHOUSES,
    { params: clean(params) },
  );
  const rows = rowsOf(result.data as RawRecord[] | { data?: RawRecord[] });

  if (
    String(params.status ?? "")
      .trim()
      .toUpperCase() === "ACTIVE"
  ) {
    return assertActiveWarehouses(rows);
  }

  return rows;
}

export async function fetchWarehouse(id: string | number): Promise<RawRecord> {
  return http.get<RawRecord>(`${API_ENDPOINTS.WAREHOUSES}/${id}`);
}

export async function updateWarehouse(
  id: string | number,
  payload: RawRecord,
): Promise<RawRecord> {
  return http.patch<RawRecord>(`${API_ENDPOINTS.WAREHOUSES}/${id}`, payload);
}

export async function createWarehouse(payload: RawRecord): Promise<RawRecord> {
  return http.post<RawRecord>(
    API_ENDPOINTS.WAREHOUSES,
    payload,
    payload.misa_connection ? { timeout: MISA_TIMEOUT_MS } : undefined,
  );
}
