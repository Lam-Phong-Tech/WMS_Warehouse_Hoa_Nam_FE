/**
 * Hồ sơ khách hàng, nhà cung cấp và liên kết MISA AMIS. Hai danh mục có API cùng hình dạng nên
 * dùng chung kiểu dữ liệu và bộ hàm gọi; `customer.service` và `supplier-profile.service` chỉ
 * khai đường dẫn của mình. Tên kiểu giữ chữ Customer vì danh mục Khách hàng có trước.
 */
import type { AxiosRequestConfig } from "axios";
import { http } from "@/shared/api/http";
import { requiredApiNumber } from "@/shared/api/api-read-values";

export type CustomerStatus = "ACTIVE" | "INACTIVE";
export type CustomerKind = "ORGANIZATION" | "INDIVIDUAL";

export interface PartnerGroup {
  id: string;
  group_code: string;
  group_name: string;
}
export interface PaymentTerm {
  id: string;
  term_code: string;
  term_name: string;
  due_days: number;
}
/** Khách WMS ↔ đối tượng MISA theo từng kết nối (HN, HCM). */
export interface CustomerMisaLink {
  connection: string;
  state: "LINKED" | "MISSING";
  amis_id: string;
  amis_code: string | null;
  amis_name: string | null;
  amis_inactive: boolean;
}
export interface CustomerRow {
  id: string;
  /** Rỗng khi chưa có mã (nhà cung cấp tạo nhanh từ phiếu nhập). */
  code: string;
  name: string;
  kind: CustomerKind;
  is_vendor?: boolean;
  is_customer?: boolean;
  tax_code: string | null;
  contact_name: string | null;
  phone: string | null;
  landline: string | null;
  address: string | null;
  group: { group_code: string; group_name: string } | null;
  status: CustomerStatus;
  version: number;
  misa: CustomerMisaLink[];
}
export interface CustomerBankAccount {
  account_no: string | null;
  bank_name: string | null;
  branch: string | null;
  province: string | null;
}
/**
 * Các trường nhập được; cùng tên với API nên lỗi 422 gắn thẳng vào ô. API chỉ trả cờ của vai còn
 * lại: khách hàng có `is_vendor`, nhà cung cấp có `is_customer`.
 */
export interface CustomerInput {
  code: string;
  name: string;
  kind: CustomerKind;
  is_vendor?: boolean;
  is_customer?: boolean;
  is_internal: boolean;
  tax_code: string | null;
  budget_code: string | null;
  website: string | null;
  address: string | null;
  phone: string | null;
  landline: string | null;
  group_id: string | null;
  sales_user_id: string | null;
  salutation: string | null;
  contact_name: string | null;
  email: string | null;
  legal_representative: string | null;
  invoice_contact_name: string | null;
  invoice_email: string | null;
  invoice_phone: string | null;
  id_number: string | null;
  id_issued_on: string | null;
  id_issued_place: string | null;
  passport_no: string | null;
  payment_term_id: string | null;
  credit_days: number | null;
  credit_limit: number | null;
  receivable_account: string | null;
  payable_account: string | null;
  bank_accounts: CustomerBankAccount[];
  country: string | null;
  province_code: number | null;
  province_name: string | null;
  ward_code: number | null;
  ward_name: string | null;
  delivery_same_as_address: boolean;
  delivery_addresses: string[];
  note: string | null;
  market: string | null;
  region: string | null;
  status: CustomerStatus;
}
export interface CustomerPayload extends CustomerInput {
  misa_links: Array<{ connection: string; amis_id: string }>;
}
export interface Customer extends CustomerInput {
  id: string;
  version: number;
  /** Mã đã nằm trên phiếu nên không đổi được nữa. */
  code_locked: boolean;
  group: PartnerGroup | null;
  payment_term: PaymentTerm | null;
  sales_user: CustomerSalesUser | null;
  misa: CustomerMisaLink[];
}
export interface CustomerSalesUser {
  id: string;
  username: string;
  name: string;
}
export interface CustomerFormOptions {
  next_code: string;
  groups: PartnerGroup[];
  payment_terms: PaymentTerm[];
  sales_users: CustomerSalesUser[];
  receivable_accounts: Array<{ number: string; name: string }>;
  payable_accounts: Array<{ number: string; name: string }>;
}
export interface CustomerListParams {
  keyword?: string;
  misa?: "LINKED" | "UNLINKED" | "";
  status?: CustomerStatus | "";
  page: number;
  per_page: number;
}
export interface Page<T> {
  rows: T[];
  page: number;
  perPage: number;
  total: number;
  lastPage: number;
}
export interface CustomerMisaConnection {
  key: string;
  name: string;
  last_success_at: string | null;
  last_failed: boolean;
}
export interface CustomerMisaSyncResult {
  connection: string;
  error: { message: string } | null;
  linked?: number;
  restored?: number;
  missing?: number;
  unlinked_partners?: number;
  groups_created?: number;
}
/** Đối tượng trên MISA; `customer` là khách hàng hoặc nhà cung cấp WMS đang dùng đối tượng này. */
export interface MisaPartner {
  amis_id: string;
  code: string;
  name: string;
  inactive: boolean;
  kind: CustomerKind;
  is_vendor?: boolean;
  is_customer?: boolean;
  tax_code: string | null;
  address: string | null;
  landline: string | null;
  phone: string | null;
  contact_name: string | null;
  credit_days: number | null;
  credit_limit: number | null;
  delivery_address: string | null;
  group: PartnerGroup | null;
  customer: { id: string; code: string; name: string; linked: boolean } | null;
}

export interface MisaPartnerSource {
  connection: string;
  amis_id: string;
  code: string;
  name: string;
}
/** Khách MISA chưa liên kết, gộp theo mã; `invalid` là các ô sai định dạng, thêm hàng loạt thì để trống. */
export interface UnlinkedPartner extends MisaPartner {
  sources: MisaPartnerSource[];
  invalid: string[];
}
export interface UnlinkedFilters {
  q?: string;
  /** id nhóm, hoặc NONE: khách không có nhóm. */
  group?: string;
  connection?: string;
  status?: CustomerStatus | "";
}
/** Phần của một khách đủ để chọn và xác nhận thêm hàng loạt. */
export type UnlinkedPick = Pick<
  UnlinkedPartner,
  "code" | "name" | "inactive" | "invalid"
>;
export interface MisaImportItem {
  code: string;
  name: string | null;
  /** id vừa tạo, theo vai của danh mục. */
  customer_id?: string | null;
  supplier_id?: string | null;
  invalid: string[];
  error: string | null;
}

/** Đồng bộ kéo cả danh mục của mọi kết nối nên chờ lâu hơn lệnh thường. */
const MISA_TIMEOUT_MS = 120_000;
/** BE nhận tối đa 50 mã mỗi lần thêm hàng loạt. */
export const MISA_IMPORT_LIMIT = 50;

function toPage<T>(
  rows: T[],
  meta: { total?: unknown; per_page?: unknown; page?: unknown },
  params: { page: number; per_page: number },
): Page<T> {
  const total = Number(meta.total ?? rows.length);
  const perPage = Number(meta.per_page ?? params.per_page);
  return {
    rows,
    page: Number(meta.page ?? params.page),
    perPage,
    total,
    lastPage: Math.max(1, Math.ceil(total / perPage)),
  };
}

const unlinkedQuery = (filters: UnlinkedFilters) => ({
  q: filters.q?.trim() || undefined,
  group: filters.group || undefined,
  connection: filters.connection || undefined,
  status: filters.status || undefined,
});

const withCode = <T extends { code: string }>(row: T): T => ({
  ...row,
  code: (row.code as string | null) ?? "",
});

export interface PartnerEndpoints {
  root: string;
  formOptions: string;
  misa: string;
  misaSync: string;
  misaPartners: string;
  misaUnlinked: string;
  misaBulkCreate: string;
}

/** @param role Tên trường chứa đối tác WMS trong dữ liệu MISA của API. */
export function createPartnerApi(
  role: "customer" | "supplier",
  endpoints: PartnerEndpoints,
) {
  const path = (id: string) => `${endpoints.root}/${encodeURIComponent(id)}`;
  // Đối tác chưa sửa lần nào có version 0, nên 0 vẫn là phiên bản hợp lệ.
  const ifMatch = (version: number | undefined) => ({
    headers: { "If-Match": `"${requiredApiNumber(version, "version")}"` },
  });
  const withMatch = <T extends MisaPartner>(row: T): T => ({
    ...row,
    customer:
      (row as unknown as Record<string, MisaPartner["customer"]>)[role] ?? null,
  });
  return {
    list: async (
      params: CustomerListParams,
      signal?: AbortSignal,
    ): Promise<Page<CustomerRow>> => {
      const { data, meta } = await http.getPage<CustomerRow[]>(endpoints.root, {
        params: {
          ...params,
          keyword: params.keyword?.trim() || undefined,
          misa: params.misa || undefined,
          status: params.status || undefined,
        },
        signal,
      });
      return toPage(data.map(withCode), meta, params);
    },
    get: async (id: string, config?: AxiosRequestConfig) =>
      withCode(await http.get<Customer>(path(id), config)),
    formOptions: () => http.get<CustomerFormOptions>(endpoints.formOptions),
    create: (payload: CustomerPayload) =>
      http.post<Customer>(endpoints.root, payload),
    update: (
      id: string,
      version: number | undefined,
      payload: CustomerPayload,
    ) => http.patch<Customer>(path(id), payload, ifMatch(version)),
    /** Chỉ đổi liên kết MISA, các ô khác giữ nguyên. */
    saveLinks: (
      customer: Pick<Customer, "id" | "version">,
      misa_links: CustomerPayload["misa_links"],
    ) =>
      http.patch<Customer>(
        path(customer.id),
        { misa_links },
        ifMatch(customer.version),
      ),
    misaStatus: () =>
      http.get<{ connections: CustomerMisaConnection[] }>(endpoints.misa),
    misaSync: () =>
      http.post<CustomerMisaSyncResult[]>(endpoints.misaSync, undefined, {
        timeout: MISA_TIMEOUT_MS,
      }),
    misaPartners: async (
      params: { connection: string; q?: string; limit?: number },
      signal?: AbortSignal,
    ): Promise<MisaPartner[]> =>
      (
        await http.get<MisaPartner[]>(endpoints.misaPartners, {
          params: { ...params, q: params.q?.trim() || undefined },
          signal,
        })
      ).map(withMatch),
    unlinked: async (
      params: UnlinkedFilters & { page: number; per_page: number },
      signal?: AbortSignal,
    ): Promise<Page<UnlinkedPartner>> => {
      const { data, meta } = await http.getPage<UnlinkedPartner[]>(
        endpoints.misaUnlinked,
        {
          params: {
            ...unlinkedQuery(params),
            page: params.page,
            per_page: params.per_page,
          },
          signal,
        },
      );
      return toPage(data.map(withMatch), meta, params);
    },
    /** Mọi đối tác khớp bộ lọc mà thêm được, cho "Chọn tất cả các trang". */
    unlinkedPicks: (filters: UnlinkedFilters) =>
      http.get<UnlinkedPick[]>(endpoints.misaUnlinked, {
        params: { ...unlinkedQuery(filters), compact: 1 },
      }),
    misaImport: (codes: string[]) =>
      http.post<{ results: MisaImportItem[] }>(
        endpoints.misaBulkCreate,
        { codes },
        { timeout: MISA_TIMEOUT_MS },
      ),
  };
}
export type PartnerApi = ReturnType<typeof createPartnerApi>;
