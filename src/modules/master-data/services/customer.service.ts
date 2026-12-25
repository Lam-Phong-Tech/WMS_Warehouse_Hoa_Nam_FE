/** Danh mục Khách hàng (AGY-01) và liên kết khách hàng MISA AMIS: `/customers`. */
import type { AxiosRequestConfig } from "axios";
import { http } from "@/shared/api/http";
import { API_ENDPOINTS } from "@/shared/api/endpoints";
import { requiredApiNumber } from "@/shared/api/api-read-values";
import type { RecipientType } from "@/shared/constants/recipient-types";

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
  recipient_type: RecipientType | null;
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
  recipient_type: RecipientType;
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
export interface Customer extends Omit<CustomerInput, "recipient_type"> {
  id: string;
  version: number;
  recipient_type: RecipientType | null;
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
  recipient_type?: string;
  misa?: "LINKED" | "UNLINKED" | "";
  status?: CustomerStatus | "";
  page: number;
  per_page: number;
}
export interface CustomerPage {
  rows: CustomerRow[];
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

/** Đồng bộ kéo cả danh mục của mọi kết nối nên chờ lâu hơn lệnh thường. */
const MISA_TIMEOUT_MS = 120_000;

const customerPath = (id: string) =>
  `${API_ENDPOINTS.CUSTOMERS}/${encodeURIComponent(id)}`;

export async function listCustomers(
  params: CustomerListParams,
  signal?: AbortSignal,
): Promise<CustomerPage> {
  const { data, meta } = await http.getPage<CustomerRow[]>(
    API_ENDPOINTS.CUSTOMERS,
    {
      params: {
        ...params,
        keyword: params.keyword?.trim() || undefined,
        recipient_type: params.recipient_type || undefined,
        misa: params.misa || undefined,
        status: params.status || undefined,
      },
      signal,
    },
  );
  const total = Number(meta.total ?? data.length);
  const perPage = Number(meta.per_page ?? params.per_page);
  return {
    rows: data,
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

export const createPartnerGroup = (payload: {
  group_code: string;
  group_name: string;
  parent_id: string | null;
  description: string | null;
}) => http.post<PartnerGroup>(API_ENDPOINTS.PARTNER_GROUPS, payload);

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
