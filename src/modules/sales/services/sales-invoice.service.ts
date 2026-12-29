import { http } from "@/shared/api/http";
import { API_ENDPOINTS } from "@/shared/api/endpoints";

/**
 * Chứng từ bán hàng (gộp với toa hàng) — BE docs/Sales_Invoice_Backend_Flow.md. BE tính toàn
 * bộ tiền (giá, khuyến mại, chiết khấu, thuế, cước, tổng); FE chỉ gửi dữ liệu nhập và hiển thị.
 */

export type SalesInvoiceStatus = "DRAFT" | "CONFIRMED" | "CANCELLED";
export type SalesMisaStatus =
  "DRAFT" | "SENT" | "CREATED" | "DIFF" | "ERROR" | "REMOVED";
export type SalesIssueStatus =
  "WAITING" | "SCANNING" | "POSTED" | "SHORT" | "CANCELLED";
export type SalesAction =
  "edit" | "delete" | "resend" | "resolve_diff" | "cancel" | "print";
export type CustomerSource = "MISA" | "AGENCY" | "WALK_IN";
export type DiscountKind =
  "SLIP" | "NONE" | "ITEM" | "PERCENT" | "AMOUNT" | "ITEM_PERCENT";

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

export const SALES_LINE_ACCOUNTS = [
  "receivable_account",
  "revenue_account",
  "vat_account",
  "cost_account",
  "stock_account",
] as const;
export type SalesLineAccount = (typeof SALES_LINE_ACCOUNTS)[number];

export interface SalesInvoiceLine extends Partial<
  Record<SalesLineAccount, string | null>
> {
  line_no: number;
  sku_id: string;
  sku_code: string;
  sku_name: string;
  unit: string | null;
  warehouse_id: string;
  warehouse_code?: string | null;
  warehouse_name?: string | null;
  box_qty: number | null;
  qty: number;
  /** Số thực xuất, chỉ có khi kho đã ghi nhận phiếu xuất. */
  issued_qty?: number | null;
  unit_price: number;
  promo_per_unit: number;
  /** Tiền giảm gốc mỗi chiếc của chương trình, chưa gộp phần %. null: chứng từ lưu trước khi có. */
  promo_cash_per_unit?: number | null;
  /** Các % giảm gốc của chương trình trên dòng. */
  promo_percents?: number[] | null;
  /** Đúng số % chiết khấu gửi MISA: mọi khoản giảm của dòng gộp lại. */
  misa_discount_rate?: number;
  ck_bh_rate: number;
  ck_bh_per_unit: number;
  net_unit_price: number;
  gross_amount: number;
  amount: number;
  discount_rate: number | null;
  discount_amount: number;
  invoice_discount_amount: number;
  vat_rate: number | null;
  vat_amount: number;
  object_code?: string | null;
  object_name?: string | null;
  is_gift: boolean;
  promotion_id: string | null;
  reward_id: number | null;
}

export interface SalesInvoiceTotals {
  gross_amount: number;
  goods_amount: number;
  promo_line_amount: number;
  ck_bh_amount: number;
  line_discount_amount: number;
  invoice_discount_amount: number;
  vat_amount: number;
  ck_tt_amount: number;
  freight_amount: number;
  promo_order_amount: number;
  promo_pay_now_amount: number;
  /** Chưa gồm công nợ cũ. */
  total_payment: number;
  previous_debt: number;
  /** Khách còn phải trả = tổng tiền thanh toán + công nợ cũ. */
  amount_due: number;
  goods_amount_in_words: string;
  total_payment_in_words: string;
  amount_due_in_words: string;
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

export interface GiftOption {
  id: string;
  code: string;
  name: string;
  unit?: string | null;
}

export interface PendingGiftChoice {
  promotion_id: string;
  reward_id: number;
  qty: number;
  warehouse_id: string;
  options: GiftOption[];
}

export interface SkippedGift {
  code: string | null;
  name: string | null;
  summary: string | null;
  promotion_id: string;
  reward_id: number;
  qty: number;
  warehouse_id: string;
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

export interface PromotionNotMet {
  code: string;
  name: string;
  reason: string;
  missing_qty?: number;
}

export interface SalesInvoiceCalculation {
  lines: SalesInvoiceLine[];
  totals: SalesInvoiceTotals;
  promotions: {
    applied: AppliedPromotion[];
    /** Đủ điều kiện nhưng không cộng dồn được với chương trình đang áp dụng. */
    alternatives: AppliedPromotion[];
    not_met: PromotionNotMet[];
  };
  other_gifts: OtherGift[];
  pending_gift_choices: PendingGiftChoice[];
  skipped_gifts: SkippedGift[];
  warnings: CalculationWarning[];
}

export interface SalesMisaState {
  status: SalesMisaStatus | null;
  error: string | null;
  refno: string | null;
  sent_at: string | null;
  created_at: string | null;
  pending_sync: boolean;
}

export interface SalesIssueState {
  id: string;
  doc_no: string;
  status: SalesIssueStatus;
  ordered_qty: number;
  scanned_qty: number;
  shortage_reason: string | null;
  posted_at: string | null;
}

export interface SalesEvent {
  message: string;
  actor_name: string | null;
  occurred_at: string;
}

/** Các ô của form không cần tìm kiếm hay tính toán: tên ô → độ dài tối đa (trùng FORM_FIELDS của BE). */
export const SALES_FORM_FIELDS = {
  contact_name: 255,
  journal_memo: 500,
  employee_code: 50,
  employee_name: 255,
  payment_term: 255,
  due_days: 5,
  due_date: 10,
  reference: 255,
  recipient_name: 200,
  issue_reason: 500,
  issue_attachments: 5,
  invoice_template: 50,
  invoice_series: 50,
  invoice_number: 50,
  invoice_date: 10,
  invoice_budget_code: 50,
  invoice_id_card: 30,
  invoice_passport: 30,
  invoice_phone: 50,
  invoice_email: 255,
  invoice_buyer: 255,
  invoice_birthday: 10,
  invoice_pay_method: 50,
  invoice_bank_account: 100,
  invoice_city: 100,
  invoice_ward: 100,
  ecommerce_platform: 100,
  delivered_date: 10,
  shop_name: 255,
  store_code: 100,
  store_name: 255,
  delivery_place: 500,
  other_terms: 2000,
  lookup_code: 100,
  lookup_url: 500,
  /** Lúc lấy công nợ cũ từ MISA; trống = nhập tay. */
  previous_debt_at: 30,
} as const;
export type SalesFormField = keyof typeof SALES_FORM_FIELDS;
export type SalesFormValues = Partial<
  Record<SalesFormField, string | number | null>
>;

export interface SalesLineNote {
  position: number;
  text: string;
}

export interface SalesWarehouseRef {
  id: string;
  code: string;
  name: string;
}

export interface SalesInvoice {
  id: string;
  invoice_no: string;
  issue_no: string | null;
  status: SalesInvoiceStatus;
  invoice_date: string;
  posting_date: string;
  posting_time: string | null;
  warehouse: SalesWarehouseRef;
  customer: SalesInvoiceCustomer;
  with_outward: boolean;
  with_invoice: boolean;
  pay_now: boolean;
  pay_method: "CASH" | "BANK" | null;
  discount_kind: DiscountKind;
  discount_value: number;
  ck_bh_rate: number;
  ck_tt_rate: number;
  freight_boxes: number;
  freight_per_box: number;
  previous_debt: number;
  note: string | null;
  other_ref_no: string | null;
  form: SalesFormValues;
  line_notes: SalesLineNote[];
  gift_skips: number[];
  lines: SalesInvoiceLine[];
  promotions: AppliedPromotion[];
  other_gifts: OtherGift[];
  totals: SalesInvoiceTotals;
  misa: SalesMisaState;
  issue: SalesIssueState | null;
  actions: SalesAction[];
  events: SalesEvent[];
  created_by_name: string | null;
  cancel_reason: string | null;
  created_at: string;
  version: number;
}

/** Kết quả gửi: chứng từ đầu tiên, kèm mọi chứng từ đã lập (hàng ở hai kho thì tách hai). */
export interface SentSalesInvoice extends SalesInvoice {
  documents?: Array<
    Pick<
      SalesInvoice,
      | "id"
      | "invoice_no"
      | "issue_no"
      | "warehouse"
      | "totals"
      | "misa"
      | "issue"
    >
  >;
}

/** Chứng từ gốc cho người kho: máy chủ không trả bất kỳ số tiền nào. */
export interface WarehouseSalesInvoice extends Pick<
  SalesInvoice,
  | "id"
  | "invoice_no"
  | "issue_no"
  | "status"
  | "invoice_date"
  | "posting_date"
  | "posting_time"
  | "warehouse"
  | "with_outward"
  | "other_ref_no"
  | "form"
  | "line_notes"
  | "issue"
  | "cancel_reason"
  | "created_at"
  | "created_by_name"
> {
  customer: Pick<SalesInvoiceCustomer, "code" | "name" | "address" | "phone">;
  lines: Array<
    Pick<
      SalesInvoiceLine,
      | "line_no"
      | "sku_id"
      | "sku_code"
      | "sku_name"
      | "unit"
      | "qty"
      | "issued_qty"
      | "is_gift"
      | "warehouse_code"
      | "warehouse_name"
    > & { warehouse_id?: string }
  >;
}

export interface SalesInvoiceListItem {
  id: string;
  invoice_no: string;
  issue_no: string | null;
  invoice_date: string;
  posting_date: string;
  status: SalesInvoiceStatus;
  customer_code: string | null;
  customer_name: string;
  goods_amount: number;
  total_payment: number;
  other_ref_no: string | null;
  pay_now: boolean;
  with_outward: boolean;
  with_invoice: boolean;
  version: number;
  warehouse: SalesWarehouseRef;
  misa: SalesMisaState;
  issue: SalesIssueState | null;
  actions: SalesAction[];
}

export interface SalesInvoiceLineInput extends Partial<
  Record<SalesLineAccount, string | null>
> {
  sku_id: string;
  warehouse_id?: string;
  qty: number;
  unit_price?: number | null;
  box_qty?: number | null;
  ck_bh_rate?: number | null;
  is_gift?: boolean;
  discount_rate?: number | null;
  discount_amount?: number | null;
  /** Bỏ trống thì lấy theo mã hàng; null là không ghi thuế. */
  vat_rate?: number | null;
  object_code?: string | null;
  object_name?: string | null;
}

export interface SalesInvoiceInput {
  action?: "draft" | "send";
  warehouse_id: string;
  invoice_no?: string | null;
  issue_no?: string | null;
  invoice_date: string;
  posting_date?: string | null;
  posting_time?: string | null;
  with_outward?: boolean;
  with_invoice?: boolean;
  customer?: {
    source: CustomerSource;
    ref?: string | null;
    name?: string | null;
    address?: string | null;
    phone?: string | null;
    tax_code?: string | null;
  };
  pay_now: boolean;
  pay_method?: "CASH" | "BANK" | null;
  discount_kind: DiscountKind;
  discount_value: number;
  ck_tt_rate: number;
  freight_boxes: number;
  freight_per_box: number;
  previous_debt: number;
  note?: string | null;
  other_ref_no?: string | null;
  form?: SalesFormValues;
  line_notes?: SalesLineNote[];
  gift_skips?: number[];
  gift_choices: Array<{ reward_id: number; sku_id: string }>;
  lines: SalesInvoiceLineInput[];
}

export type CustomerOption = SalesInvoiceCustomer;

export interface MisaAccountRow {
  number: string;
  name: string;
}

export interface SalesMisaAccounts {
  misa_enabled: boolean;
  defaults: Partial<Record<SalesLineAccount | "discount_account", string>>;
  accounts: MisaAccountRow[];
}

const detail = (path: string, id: string) =>
  path.replace(":id", encodeURIComponent(id));

const ifMatch = (version: number) => ({
  headers: { "If-Match": String(version) },
});

export async function listSalesInvoices(params: {
  keyword?: string;
  status?: SalesInvoiceStatus | "";
  misa_status?: SalesMisaStatus | "";
  warehouse_id?: string;
  date_from?: string;
  date_to?: string;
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

/** Chứng từ gốc của phiếu xuất, chỉ xem và không có giá. */
export function getSalesInvoiceForWarehouse(outboundDocumentId: string) {
  return http.get<WarehouseSalesInvoice>(
    detail(API_ENDPOINTS.OUTBOUND_DOCUMENT_SALES_INVOICE, outboundDocumentId),
  );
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

export interface CustomerDebt {
  /** Vì sao không có số từ MISA: kho chưa nối, hoặc khách chưa liên kết. */
  reason: "NO_CONNECTION" | "NOT_LINKED" | null;
  misa_debt: number | null;
  /** Chứng từ bán chịu đã gửi mà MISA chưa ghi sổ. */
  pending_amount: number;
  pending_count: number;
  total: number | null;
  as_of: string | null;
  /** Số cũ quá 10 phút hoặc chưa lấy lần nào. */
  stale: boolean;
  error: string | null;
}

/** MISA trả trọn danh sách công nợ nên lần lấy mới có thể lâu. */
const DEBT_TIMEOUT_MS = 120_000;

export function getCustomerDebt(input: {
  warehouse_id: string;
  customer: { source: string; ref: string };
  except_id: string | null;
  /** none = số đã lưu; stale = hỏi MISA nếu số đã cũ; force = hỏi ngay. */
  refresh: "none" | "stale" | "force";
}) {
  return http.post<CustomerDebt>(
    API_ENDPOINTS.SALES_INVOICES_CUSTOMER_DEBT,
    input,
    input.refresh === "none" ? undefined : { timeout: DEBT_TIMEOUT_MS },
  );
}

export function getNextSalesNumbers(warehouseId: string) {
  return http.get<{ invoice_no: string; issue_no: string }>(
    API_ENDPOINTS.SALES_INVOICES_NEXT_NUMBER,
    { params: { warehouse_id: warehouseId } },
  );
}

export function getSalesMisaAccounts(warehouseId: string) {
  return http.get<SalesMisaAccounts>(API_ENDPOINTS.SALES_MISA_ACCOUNTS, {
    params: { warehouse_id: warehouseId },
  });
}

export const SALES_MISA_ACCOUNT_FIELDS = [
  "receivable_account",
  "revenue_account",
  "vat_account",
  "discount_account",
  "cost_account",
  "stock_account",
] as const;
export type SalesMisaAccountField = (typeof SALES_MISA_ACCOUNT_FIELDS)[number];

/** Cấu hình gửi chứng từ bán hàng của một dữ liệu kế toán MISA. */
export type SalesMisaConnection = Record<SalesMisaAccountField, string> & {
  key: string;
  name: string;
  configured: boolean;
  can_edit: boolean;
  version: number;
  enabled: boolean;
  branch_id: string | null;
  branches: Array<{ id: string; name: string }>;
  accounts: Array<{ number: string; name: string }>;
};

export interface SalesMisaSettings {
  write_enabled: boolean;
  connections: SalesMisaConnection[];
}

export function getSalesMisaSettings() {
  return http.get<SalesMisaSettings>(API_ENDPOINTS.SALES_MISA_SETTINGS);
}

export function saveSalesMisaSettings(
  connection: string,
  payload: Pick<
    SalesMisaConnection,
    "version" | "enabled" | "branch_id" | SalesMisaAccountField
  >,
) {
  return http.put<SalesMisaConnection>(
    `${API_ENDPOINTS.SALES_MISA_SETTINGS}/${connection}`,
    payload,
  );
}

/**
 * Lưu nháp hoặc gửi MISA. Gửi MISA kèm khóa chống lặp: mất mạng rồi bấm lại thì máy chủ trả
 * lại đúng chứng từ đã lập, không lập thêm.
 */
export function saveSalesInvoice(
  input: SalesInvoiceInput,
  current?: { id: string; version: number },
  idempotencyKey?: string,
) {
  return current
    ? http.put<SentSalesInvoice>(
        detail(API_ENDPOINTS.SALES_INVOICE_DETAIL, current.id),
        input,
        ifMatch(current.version),
      )
    : http.post<SentSalesInvoice>(
        API_ENDPOINTS.SALES_INVOICES,
        input,
        idempotencyKey
          ? { headers: { "Idempotency-Key": idempotencyKey } }
          : undefined,
      );
}

export function deleteSalesInvoice(id: string, version: number) {
  return http.delete<unknown>(
    detail(API_ENDPOINTS.SALES_INVOICE_DETAIL, id),
    ifMatch(version),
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
    ifMatch(version),
  );
}

export function resendSalesInvoice(id: string) {
  return http.post<SalesInvoice>(
    detail(API_ENDPOINTS.SALES_INVOICE_MISA_RESEND, id),
    {},
  );
}

export function resolveSalesDifference(id: string) {
  return http.post<SalesInvoice>(
    detail(API_ENDPOINTS.SALES_INVOICE_MISA_DIFF_RESOLVED, id),
    {},
  );
}
