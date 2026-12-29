/** Danh mục Khách hàng (AGY-01) và liên kết khách hàng MISA AMIS: `/customers`. */
import { http } from "@/shared/api/http";
import { API_ENDPOINTS } from "@/shared/api/endpoints";
import { createPartnerApi, type PaymentTerm } from "./partner-profile.service";

export type * from "./partner-profile.service";

export const {
  list: listCustomers,
  get: getCustomer,
  formOptions: getCustomerFormOptions,
  create: createCustomer,
  update: updateCustomer,
  saveLinks: saveCustomerLinks,
  misaStatus: getCustomerMisaStatus,
  misaSync: syncCustomersFromMisa,
  misaPartners: searchMisaPartners,
  unlinked: listUnlinkedPartners,
  unlinkedPicks: listUnlinkedPicks,
  misaImport: importMisaPartners,
} = createPartnerApi("customer", {
  root: API_ENDPOINTS.CUSTOMERS,
  formOptions: API_ENDPOINTS.CUSTOMERS_FORM_OPTIONS,
  misa: API_ENDPOINTS.CUSTOMERS_MISA,
  misaSync: API_ENDPOINTS.CUSTOMERS_MISA_SYNC,
  misaPartners: API_ENDPOINTS.CUSTOMERS_MISA_PARTNERS,
  misaUnlinked: API_ENDPOINTS.CUSTOMERS_MISA_UNLINKED,
  misaBulkCreate: API_ENDPOINTS.CUSTOMERS_MISA_BULK_CREATE,
});

/** Điều khoản thanh toán dùng chung cho khách hàng và nhà cung cấp. */
export const createPaymentTerm = (payload: {
  term_code: string;
  term_name: string;
  due_days: number;
}) => http.post<PaymentTerm>(API_ENDPOINTS.PAYMENT_TERMS, payload);
