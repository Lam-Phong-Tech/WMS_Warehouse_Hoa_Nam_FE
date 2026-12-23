import { API_ENDPOINTS } from "@/shared/api/endpoints";
import { http } from "@/shared/api/http";
import { MISA_TIMEOUT_MS } from "@/modules/master-data/services/warehouse.service";

/** Kho WMS ↔ kho MISA AMIS (BE: WarehouseMisaController). MISA chỉ cho lấy và tạo mới kho. */

export type WarehouseMisaState = "LINKED" | "PENDING" | "MISSING" | "FAILED";

export interface WarehouseMisaConnection {
  key: string;
  name: string;
  can_edit: boolean;
  last_success_at: string | null;
  last_failed: boolean;
  stocks: Array<{ code: string; name: string }>;
}

export interface WarehouseMisaLink {
  warehouse_id: string;
  connection: string;
  stock_code: string | null;
  stock_name: string | null;
  state: WarehouseMisaState;
  last_error: string | null;
}

export interface WarehouseMisaStatus {
  write_enabled: boolean;
  connections: WarehouseMisaConnection[];
  links: WarehouseMisaLink[];
}

export interface WarehouseMisaSyncResult extends WarehouseMisaStatus {
  results: Array<{
    connection: string;
    name: string;
    error: { code: string; message: string } | null;
    unlinked_stocks?: number;
  }>;
}

/** Kết quả tạo trên MISA kèm theo khi tạo kho. */
export interface WarehouseMisaCreateResult {
  state: WarehouseMisaState;
  message: string | null;
}

const misaUrl = (id: string) => `${API_ENDPOINTS.WAREHOUSES}/${id}/misa`;

export function fetchWarehouseMisa(): Promise<WarehouseMisaStatus> {
  return http.get<WarehouseMisaStatus>(`${API_ENDPOINTS.WAREHOUSES}/misa`);
}

export function syncWarehouseMisa(): Promise<WarehouseMisaSyncResult> {
  return http.post<WarehouseMisaSyncResult>(
    `${API_ENDPOINTS.WAREHOUSES}/misa/sync`,
    {},
    { timeout: MISA_TIMEOUT_MS },
  );
}

/** `connection` null = bỏ liên kết. */
export function linkWarehouseMisa(
  id: string,
  connection: string | null,
  stockCode: string | null,
): Promise<WarehouseMisaStatus> {
  return http.put<WarehouseMisaStatus>(misaUrl(id), {
    connection,
    stock_code: stockCode,
  });
}

export function pushWarehouseMisa(
  id: string,
  connection: string,
): Promise<WarehouseMisaStatus & { state: WarehouseMisaState }> {
  return http.post<WarehouseMisaStatus & { state: WarehouseMisaState }>(
    misaUrl(id),
    { connection },
    { timeout: MISA_TIMEOUT_MS },
  );
}
