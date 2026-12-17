import { http } from "@/shared/api/http";
import { API_ENDPOINTS } from "@/shared/api/endpoints";

/**
 * Toa hàng — BE docs/Sales_Invoice_Backend_Flow.md. BE tính toàn bộ tiền
 * (giá, KM, CK BH, CK TT, cước, tổng) theo Integration Plan §3.2; FE chỉ hiển thị.
 */

export type SalesInvoiceStatus = "DRAFT" | "CONFIRMED" | "CANCELLED";
export type CustomerSource = "MISA" | "AGENCY" | "WALK_IN";

export interface SalesInvoiceCustomer {
  source: CustomerSource;
  ref: string | null;
  connection?: string | null;
  code: string | null;
  name: string;
  address?: string | null;
  tax_code?: string | null;
  phone?: string | null;
}

export interface SalesInvoiceLine {
  line_no: number;
  sku_id: string;
  sku_code: string;
  sku_name: string;
  unit: string | null;
  box_qty: number | null;
  qty: number;
  unit_price: number;
  promo_per_unit: number;
  ck_bh_rate: number;
  ck_bh_per_unit: number;
  net_unit_price: number;
  amount: number;
  is_gift: boolean;
  promotion_id: string | null;
  reward_id: number | null;
}

export interface SalesInvoiceTotals {
  goods_amount: number;
  promo_line_amount: number;
  ck_bh_amount: number;
  ck_tt_amount: number;
  freight_amount: number;
  promo_order_amount: number;
  promo_pay_now_amount: number;
  previous_debt: number;
  total_payment: number;
  goods_amount_in_words: string;
  total_payment_in_words: string;
}

export interface AppliedPromotion {
  promotion_id: string;
  code: string;
  name: string;
  summary: string | null;
  times: number;
  line_amount: number;
  order_amount: number;
  pay_now_amount: number;
  value: number;
}

export interface PendingGiftChoice {
  promotion_id: string;
  reward_id: number;
  qty: number;
  options: Array<{
    id: string;
    code: string;
    name: string;
    unit?: string | null;
  }>;
}

export interface OtherGift {
  promotion_id: string;
  reward_id: number;
  name: string;
  unit: string | null;
  qty: number;
  estimated_value: number;
}

export interface CalculationWarning {
  code: string;
  message: string;
  line_no?: number;
}

export interface SalesInvoiceCalculation {
  lines: SalesInvoiceLine[];
  totals: SalesInvoiceTotals;
  promotions: {
    applied: AppliedPromotion[];
    not_met: Array<{
      code: string;
      name: string;
      reason: string;
      missing_qty?: number;
    }>;
  };
  other_gifts: OtherGift[];
  pending_gift_choices: PendingGiftChoice[];
  warnings: CalculationWarning[];
}

export interface SalesInvoice {
  id: string;
  invoice_no: string;
  status: SalesInvoiceStatus;
  invoice_date: string;
  warehouse: { id: string; code: string; name: string };
  customer: SalesInvoiceCustomer;
  ck_bh_rate: number;
  pay_now: boolean;
  ck_tt_rate: number;
  freight_boxes: number;
  freight_per_box: number;
  previous_debt: number;
  note: string | null;
  lines: SalesInvoiceLine[];
  promotions: AppliedPromotion[];
  other_gifts: OtherGift[];
  totals: SalesInvoiceTotals;
  cancel_reason: string | null;
  version: number;
  calculation?: {
    pending_gift_choices: PendingGiftChoice[];
    warnings: CalculationWarning[];
  };
}

export interface SalesInvoiceListItem {
  id: string;
  invoice_no: string;
  invoice_date: string;
  status: SalesInvoiceStatus;
  customer_code: string | null;
  customer_name: string;
  goods_amount: number;
  total_payment: number;
  version: number;
  warehouse: { id: string; code: string; name: string };
}

export interface SalesInvoiceInput {
  warehouse_id: string;
  invoice_date: string;
  customer?: {
    source: CustomerSource;
    ref?: string | null;
    name?: string | null;
  };
  ck_bh_rate: number;
  pay_now: boolean;
  ck_tt_rate: number;
  freight_boxes: number;
  freight_per_box: number;
  previous_debt: number;
  note?: string | null;
  lines: Array<{
    sku_id: string;
    qty: number;
    unit_price?: number | null;
    box_qty?: number | null;
    ck_bh_rate?: number | null;
  }>;
  gift_choices: Array<{ reward_id: number; sku_id: string }>;
}

export interface CustomerOption extends SalesInvoiceCustomer {
  address?: string | null;
}

const detail = (path: string, id: string) =>
  path.replace(":id", encodeURIComponent(id));

export async function listSalesInvoices(params: {
  keyword?: string;
  status?: SalesInvoiceStatus | "";
  warehouse_id?: string;
  page: number;
  per_page: number;
}) {
  const clean = Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== "" && value != null),
  );
  return http.getPage<SalesInvoiceListItem[]>(API_ENDPOINTS.SALES_INVOICES, {
    params: clean,
  });
}

export function getSalesInvoice(id: string) {
  return http.get<SalesInvoice>(detail(API_ENDPOINTS.SALES_INVOICE_DETAIL, id));
}

export function calculateSalesInvoice(input: SalesInvoiceInput) {
  return http.post<SalesInvoiceCalculation>(
    API_ENDPOINTS.SALES_INVOICES_CALCULATE,
    input,
  );
}

export function searchInvoiceCustomers(warehouseId: string, keyword: string) {
  return http.get<{ connection: string | null; items: CustomerOption[] }>(
    API_ENDPOINTS.SALES_INVOICES_CUSTOMERS,
    { params: { warehouse_id: warehouseId, keyword: keyword || undefined } },
  );
}

export function saveSalesInvoice(
  input: SalesInvoiceInput,
  current?: { id: string; version: number },
) {
  return current
    ? http.put<SalesInvoice>(
        detail(API_ENDPOINTS.SALES_INVOICE_DETAIL, current.id),
        input,
        { headers: { "If-Match": String(current.version) } },
      )
    : http.post<SalesInvoice>(API_ENDPOINTS.SALES_INVOICES, input);
}

export function confirmSalesInvoice(id: string, version: number) {
  return http.post<SalesInvoice>(
    detail(API_ENDPOINTS.SALES_INVOICE_CONFIRM, id),
    {},
    { headers: { "If-Match": String(version) } },
  );
}

export function cancelSalesInvoice(
  id: string,
  version: number,
  reason: string,
) {
  return http.post<SalesInvoice>(
    detail(API_ENDPOINTS.SALES_INVOICE_CANCEL, id),
    { reason },
    { headers: { "If-Match": String(version) } },
  );
}
