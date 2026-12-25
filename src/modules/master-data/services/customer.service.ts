/** Danh mục Khách hàng (AGY-01) và liên kết khách hàng MISA AMIS: `/customers`. */
import type { AxiosRequestConfig } from "axios";
import { http } from "@/shared/api/http";
import { API_ENDPOINTS } from "@/shared/api/endpoints";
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
  code: string;
  name: string;
  kind: CustomerKind;
  is_vendor: boolean;
  tax_code: string | null;
  contact_name: string | null;
  phone: string | null;
  landline: string | null;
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
/** Các trường nhập được; cùng tên với API nên lỗi 422 gắn thẳng vào ô. */
export interface CustomerInput {
  code: string;
  name: string;
  kind: CustomerKind;
  is_vendor: boolean;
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
/** Đối tượng trên MISA; `customer` là khách WMS đang dùng đối tượng này. */
export interface MisaPartner {
  amis_id: string;
  code: string;
  name: string;
  inactive: boolean;
  kind: CustomerKind;
  is_vendor: boolean;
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
  customer_id: string | null;
  invalid: string[];
  error: string | null;
}

/** Đồng bộ kéo cả danh mục của mọi kết nối nên chờ lâu hơn lệnh thường. */
const MISA_TIMEOUT_MS = 120_000;

const customerPath = (id: string) =>
  `${API_ENDPOINTS.CUSTOMERS}/${encodeURIComponent(id)}`;

export async function listCustomers(
  params: CustomerListParams,
  signal?: AbortSignal,
): Promise<Page<CustomerRow>> {
  const { data, meta } = await http.getPage<CustomerRow[]>(
    API_ENDPOINTS.CUSTOMERS,
    {
      params: {
        ...params,
        keyword: params.keyword?.trim() || undefined,
        misa: params.misa || undefined,
        status: params.status || undefined,
      },
      signal,
    },
  );
  return toPage(data, meta, params);
}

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

export const getCustomer = (id: string, config?: AxiosRequestConfig) =>
  http.get<Customer>(customerPath(id), config);

export const getCustomerFormOptions = () =>
  http.get<CustomerFormOptions>(API_ENDPOINTS.CUSTOMERS_FORM_OPTIONS);

export const createCustomer = (payload: CustomerPayload) =>
  http.post<Customer>(API_ENDPOINTS.CUSTOMERS, payload);

/** Khách chưa sửa lần nào có version 0, nên 0 vẫn là phiên bản hợp lệ. */
export const updateCustomer = (
  id: string,
  version: number | undefined,
  payload: CustomerPayload,
) =>
  http.patch<Customer>(customerPath(id), payload, {
    headers: { "If-Match": `"${requiredApiNumber(version, "version")}"` },
  });

export const createPaymentTerm = (payload: {
  term_code: string;
  term_name: string;
  due_days: number;
}) => http.post<PaymentTerm>(API_ENDPOINTS.PAYMENT_TERMS, payload);

export const getCustomerMisaStatus = () =>
  http.get<{ connections: CustomerMisaConnection[] }>(
    API_ENDPOINTS.CUSTOMERS_MISA,
  );

export const syncCustomersFromMisa = () =>
  http.post<CustomerMisaSyncResult[]>(
    API_ENDPOINTS.CUSTOMERS_MISA_SYNC,
    undefined,
    { timeout: MISA_TIMEOUT_MS },
  );

export const searchMisaPartners = (
  params: { connection: string; q?: string; limit?: number },
  signal?: AbortSignal,
) =>
  http.get<MisaPartner[]>(API_ENDPOINTS.CUSTOMERS_MISA_PARTNERS, {
    params: { ...params, q: params.q?.trim() || undefined },
    signal,
  });

const unlinkedQuery = (filters: UnlinkedFilters) => ({
  q: filters.q?.trim() || undefined,
  group: filters.group || undefined,
  connection: filters.connection || undefined,
  status: filters.status || undefined,
});

export async function listUnlinkedPartners(
  params: UnlinkedFilters & { page: number; per_page: number },
  signal?: AbortSignal,
): Promise<Page<UnlinkedPartner>> {
  const { data, meta } = await http.getPage<UnlinkedPartner[]>(
    API_ENDPOINTS.CUSTOMERS_MISA_UNLINKED,
    {
      params: {
        ...unlinkedQuery(params),
        page: params.page,
        per_page: params.per_page,
      },
      signal,
    },
  );
  return toPage(data, meta, params);
}

/** Mọi khách khớp bộ lọc mà thêm được, cho "Chọn tất cả các trang". */
export const listUnlinkedPicks = (filters: UnlinkedFilters) =>
  http.get<UnlinkedPick[]>(API_ENDPOINTS.CUSTOMERS_MISA_UNLINKED, {
    params: { ...unlinkedQuery(filters), compact: 1 },
  });

/** BE nhận tối đa 50 mã mỗi lần. */
export const MISA_IMPORT_LIMIT = 50;

export const importMisaPartners = (codes: string[]) =>
  http.post<{ results: MisaImportItem[] }>(
    API_ENDPOINTS.CUSTOMERS_MISA_BULK_CREATE,
    { codes },
    { timeout: MISA_TIMEOUT_MS },
  );

/** Chỉ đổi liên kết MISA của khách, các ô khác giữ nguyên. */
export const saveCustomerLinks = (
  customer: Pick<Customer, "id" | "version">,
  misa_links: CustomerPayload["misa_links"],
) =>
  http.patch<Customer>(
    customerPath(customer.id),
    { misa_links },
    {
      headers: {
        "If-Match": `"${requiredApiNumber(customer.version, "version")}"`,
      },
    },
  );
