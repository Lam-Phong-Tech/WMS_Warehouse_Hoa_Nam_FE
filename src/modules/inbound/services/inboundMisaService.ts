import { API_ENDPOINTS } from "@/shared/api/endpoints";
import { http } from "@/shared/api/http";
import { normalizeError } from "@/shared/api/api-error";
import type { InboundMisaMissing } from "@/modules/inbound/types";
import type { InboundMisaAccountingPayload } from "@/modules/inbound/utils/misaAccounting";

/**
 * Lưu phiếu phải chờ MISA nhận đề nghị (lấy token, gửi, đọc trạng thái) nên lâu hơn hạn chờ
 * chung 10 giây. Trình duyệt bỏ cuộc sớm thì người dùng thấy lỗi trong khi phiếu đã tạo.
 */
export const MISA_REQUEST_TIMEOUT_MS = 90_000;

export interface InboundMisaSummary {
  /** Các kho đang gửi phiếu nhập sang MISA. */
  warehouseIds: string[];
  /** Phiếu cập nhật MISA lỗi; null với người không có quyền giá. */
  errorCount: number | null;
}

export interface InboundMisaVendor {
  amisId: string;
  code: string;
  name: string;
  address: string;
  taxCode: string;
  phone: string;
  isCustomer: boolean;
}

/** Tài khoản hạch toán được trên MISA (không gồm tài khoản tổng hợp). */
export interface InboundMisaAccount {
  number: string;
  name: string;
  /** Thuộc nhóm hàng tồn kho / mua hàng: hiện sẵn ở ô TK Nợ. */
  debit: boolean;
}

export interface InboundMisaAccounts {
  debitDefault: string;
  creditDefault: string;
  /** Rỗng: kho không nối MISA hoặc chưa đọc được danh mục tài khoản. */
  accounts: InboundMisaAccount[];
}

export interface InboundMisaSelectedSupplier {
  id: string;
  code: string;
  label: string;
  address: string;
}

export interface InboundMisaConnectionSettings {
  key: string;
  name: string;
  configured: boolean;
  can_edit: boolean;
  last_synced_at: string | null;
  version: number;
  enabled: boolean;
  debit_account: string;
  credit_account: string;
  vat_account: string;
  default_vat_rate: number | null;
  branch_id: string | null;
  purchase_purpose_id: string | null;
  branches: { id: string; name: string }[];
  accounts?: InboundMisaAccount[];
  /** Lỗi của lần đọc danh mục tài khoản gần nhất. */
  accounts_error?: string | null;
  stocks: { code: string; name: string }[];
  warehouses: {
    id: string;
    code: string;
    name: string;
    stock_code: string | null;
  }[];
}

export interface InboundMisaSettings {
  write_enabled: boolean;
  purchase_purposes: { id: string; name: string }[];
  vat_rates: number[];
  connections: InboundMisaConnectionSettings[];
}

export type InboundMisaSettingsPayload = Pick<
  InboundMisaConnectionSettings,
  | "version"
  | "enabled"
  | "debit_account"
  | "credit_account"
  | "vat_account"
  | "default_vat_rate"
  | "branch_id"
  | "purchase_purpose_id"
> & {
  warehouse_stocks: { warehouse_id: string; stock_code: string | null }[];
};

function path(template: string, name: string, value: string) {
  return template.replace(`:${name}`, encodeURIComponent(value));
}

function headers(ifMatch: number) {
  return {
    headers: { "If-Match": String(ifMatch) },
    timeout: MISA_REQUEST_TIMEOUT_MS,
  };
}

export async function fetchInboundMisaSummary(): Promise<InboundMisaSummary> {
  const row = await http.get<{
    warehouses?: { warehouse_id: string }[];
    error_count?: number | null;
  }>(API_ENDPOINTS.INBOUND_MISA_SUMMARY);
  return {
    warehouseIds: (row.warehouses ?? []).map((item) =>
      String(item.warehouse_id),
    ),
    errorCount: row.error_count ?? null,
  };
}

export function submitInboundMisa(id: string, ifMatch: number) {
  return http.post<{ id: string }>(
    path(API_ENDPOINTS.INBOUND_MISA_SUBMIT, "id", id),
    {},
    headers(ifMatch),
  );
}

export function saveInboundMisaAccounting(
  id: string,
  payload: InboundMisaAccountingPayload,
  ifMatch: number,
) {
  return http.put<{ id: string }>(
    path(API_ENDPOINTS.INBOUND_MISA_ACCOUNTING, "id", id),
    payload,
    headers(ifMatch),
  );
}

export function resolveInboundMisaDiff(id: string) {
  return http.post<{ id: string }>(
    path(API_ENDPOINTS.INBOUND_MISA_DIFF_RESOLVED, "id", id),
    {},
  );
}

export async function searchInboundMisaVendors(
  warehouseId: string,
  keyword: string,
  signal?: AbortSignal,
): Promise<InboundMisaVendor[]> {
  const rows = await http.get<
    {
      amis_id: string;
      code: string;
      name: string;
      address: string | null;
      tax_code: string | null;
      phone: string | null;
      is_customer: boolean;
    }[]
  >(API_ENDPOINTS.INBOUND_MISA_VENDORS, {
    params: { warehouse_id: warehouseId, q: keyword || undefined },
    signal,
  });
  return (Array.isArray(rows) ? rows : []).map((row) => ({
    amisId: row.amis_id,
    code: row.code,
    name: row.name,
    address: row.address ?? "",
    taxCode: row.tax_code ?? "",
    phone: row.phone ?? "",
    isCustomer: Boolean(row.is_customer),
  }));
}

export async function fetchInboundMisaAccounts(
  warehouseId: string,
  signal?: AbortSignal,
): Promise<InboundMisaAccounts> {
  const row = await http.get<{
    debit_default: string;
    credit_default: string;
    accounts?: InboundMisaAccount[];
  }>(API_ENDPOINTS.INBOUND_MISA_ACCOUNTS, {
    params: { warehouse_id: warehouseId },
    signal,
  });
  return {
    debitDefault: row.debit_default,
    creditDefault: row.credit_default,
    accounts: row.accounts ?? [],
  };
}

/** Nhà cung cấp WMS ứng với nhà cung cấp MISA (BE tạo và liên kết nếu chưa có). */
export async function selectInboundMisaVendor(
  warehouseId: string,
  vendor: InboundMisaVendor,
): Promise<InboundMisaSelectedSupplier> {
  const row = await http.post<{ id: string; address: string | null }>(
    API_ENDPOINTS.INBOUND_MISA_VENDOR_SELECT,
    { warehouse_id: warehouseId, amis_id: vendor.amisId },
  );
  return {
    id: String(row.id),
    code: vendor.code,
    label: `${vendor.code} · ${vendor.name}`,
    address: row.address ?? "",
  };
}

export function fetchInboundMisaSettings() {
  return http.get<InboundMisaSettings>(API_ENDPOINTS.INBOUND_MISA_SETTINGS);
}

export function saveInboundMisaSettings(
  connection: string,
  payload: InboundMisaSettingsPayload,
) {
  return http.put<InboundMisaConnectionSettings>(
    path(API_ENDPOINTS.INBOUND_MISA_SETTING, "connection", connection),
    payload,
  );
}

export function syncInboundMisaCatalogs(connection: string) {
  return http.post<InboundMisaConnectionSettings>(
    path(API_ENDPOINTS.INBOUND_MISA_SETTING_SYNC, "connection", connection),
    {},
    // Kéo toàn bộ danh mục đối tượng của MISA.
    { timeout: 300_000 },
  );
}

export interface InboundMisaFailure {
  kind: "missing" | "rejected" | "unreachable" | "unknown" | "other";
  /** Câu tiếng Việt của BE. */
  message: string;
  /** Nguyên văn thông báo của MISA. */
  misaMessage?: string;
  missing: InboundMisaMissing[];
}

/** Lỗi do bước gửi MISA; null = lỗi khác, xử lý như lỗi lưu phiếu thông thường. */
export function inboundMisaFailure(error: unknown): InboundMisaFailure | null {
  const { code, message, status } = normalizeError(error);
  if (status === undefined) {
    // Không nhận được trả lời: chưa biết phiếu đã tạo hay chưa.
    const transport = (error as { code?: string } | null)?.code;
    return transport === "ECONNABORTED" || transport === "ERR_NETWORK"
      ? { kind: "unknown", message, missing: [] }
      : null;
  }
  if (!code?.startsWith("INBOUND_MISA_")) return null;
  const details =
    (
      error as {
        response?: { data?: { error?: { details?: Record<string, unknown> } } };
      }
    ).response?.data?.error?.details ?? {};
  const missing = Array.isArray(details.missing)
    ? (details.missing as InboundMisaMissing[]).filter((row) => row?.message)
    : [];
  return {
    kind:
      code === "INBOUND_MISA_MISSING_DATA"
        ? "missing"
        : code === "INBOUND_MISA_REJECTED"
          ? "rejected"
          : code === "INBOUND_MISA_UNREACHABLE"
            ? "unreachable"
            : "other",
    message,
    misaMessage:
      typeof details.misa_message === "string"
        ? details.misa_message
        : undefined,
    missing,
  };
}
