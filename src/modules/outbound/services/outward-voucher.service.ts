import { http } from "@/shared/api/http";
import { API_ENDPOINTS } from "@/shared/api/endpoints";
import type {
  CustomerOption,
  SalesAction,
  SalesEvent,
  SalesInvoiceStatus,
  SalesIssueState,
  SalesLineNote,
  SalesMisaAccounts,
  SalesMisaState,
  SalesWarehouseRef,
} from "@/modules/sales/services/sales-invoice.service";

/**
 * Phiếu xuất kho lập riêng theo MISA, gửi bằng đề nghị "Xuất kho" — BE
 * docs/Sales_Invoice_Backend_Flow.md §11. Không có giá ở bất kỳ chỗ nào.
 */

/** 1. Bán hàng / Khác. */
export type OutwardType = "SALE" | "OTHER";

/** Tên ô → độ dài tối đa (trùng OutwardVoucherService::FORM_FIELDS của BE). */
export const OUTWARD_FORM_FIELDS = {
  recipient_name: 200,
  issue_reason: 500,
  issue_attachments: 5,
  employee_code: 50,
  employee_name: 255,
  reference: 255,
} as const;
export type OutwardFormField = keyof typeof OUTWARD_FORM_FIELDS;
export type OutwardFormValues = Partial<
  Record<OutwardFormField, string | number | null>
>;

export interface OutwardLine {
  line_no: number;
  sku_id: string;
  sku_code: string;
  sku_name: string;
  unit: string | null;
  warehouse_id: string;
  warehouse_code: string | null;
  qty: number;
  issued_qty: number | null;
  is_promotion: boolean;
  cost_account: string | null;
  stock_account: string | null;
}

export interface OutwardVoucher {
  id: string;
  issue_no: string;
  type: OutwardType;
  status: SalesInvoiceStatus;
  doc_date: string;
  posting_date: string;
  posting_time: string | null;
  warehouse: SalesWarehouseRef;
  /** Chứng từ bán hàng đã lấy dữ liệu. */
  source_invoice: { id: string; invoice_no: string } | null;
  customer: CustomerOption;
  form: OutwardFormValues;
  line_notes: SalesLineNote[];
  lines: OutwardLine[];
  misa: SalesMisaState;
  issue: SalesIssueState | null;
  actions: SalesAction[];
  events: SalesEvent[];
  created_by_name: string | null;
  cancel_reason: string | null;
  created_at: string;
  version: number;
}

/** Kết quả gửi: phiếu đầu tiên, kèm mọi phiếu đã lập (hàng ở hai kho thì tách hai). */
export interface SentOutwardVoucher extends OutwardVoucher {
  documents?: Array<
    Pick<OutwardVoucher, "id" | "issue_no" | "warehouse" | "misa" | "issue">
  >;
}

export interface OutwardDraft {
  id: string;
  issue_no: string;
  type: OutwardType;
  doc_date: string;
  recipient_name: string;
  warehouse_code: string;
  warehouse_name: string;
  total_qty: number;
  misa_error: string | null;
  version: number;
  created_at: string;
}

export interface OutwardSourceOption {
  id: string;
  invoice_no: string;
  doc_date: string;
  customer_code: string | null;
  customer_name: string;
  warehouse_code: string;
  /** Đã có phiếu xuất này rồi nên không chọn được nữa. */
  outward_no: string | null;
}

export interface OutwardSource {
  id: string;
  invoice_no: string;
  warehouse_id: string;
  customer: CustomerOption;
  form: OutwardFormValues;
  line_notes: SalesLineNote[];
  lines: OutwardLine[];
}

export interface OutwardOptions extends SalesMisaAccounts {
  /** Số phiếu xuất dự kiến của kho. */
  issue_no: string;
}

export interface OutwardVoucherInput {
  action: "draft" | "send";
  type: OutwardType;
  warehouse_id: string;
  source_invoice_id: string | null;
  issue_no: string | null;
  doc_date: string;
  posting_date: string | null;
  posting_time: string | null;
  customer: {
    source: CustomerOption["source"];
    ref?: string | null;
    name?: string | null;
    address: string | null;
    phone: string | null;
  };
  form: OutwardFormValues;
  line_notes: SalesLineNote[];
  lines: Array<{
    sku_id: string;
    warehouse_id: string;
    qty: number;
    is_promotion: boolean;
    cost_account: string | null;
    stock_account: string | null;
  }>;
}

const detail = (path: string, id: string) =>
  path.replace(":id", encodeURIComponent(id));
const ifMatch = (version: number) => ({
  headers: { "If-Match": String(version) },
});

export const listOutwardDrafts = (params: {
  keyword?: string;
  page: number;
  per_page: number;
}) =>
  http.getPage<OutwardDraft[]>(API_ENDPOINTS.OUTWARD_VOUCHER_DRAFTS, {
    params,
  });

export const getOutwardVoucher = (id: string) =>
  http.get<OutwardVoucher>(detail(API_ENDPOINTS.OUTWARD_VOUCHER, id));

export const getOutwardOptions = (warehouseId: string) =>
  http.get<OutwardOptions>(API_ENDPOINTS.OUTWARD_VOUCHER_OPTIONS, {
    params: { warehouse_id: warehouseId },
  });

export const searchOutwardCustomers = (warehouseId: string, keyword: string) =>
  http.get<{ items: CustomerOption[] }>(
    API_ENDPOINTS.OUTWARD_VOUCHER_CUSTOMERS,
    { params: { warehouse_id: warehouseId, keyword: keyword || undefined } },
  );

export const searchOutwardSources = (keyword: string) =>
  http.get<{ items: OutwardSourceOption[] }>(
    API_ENDPOINTS.OUTWARD_VOUCHER_SOURCES,
    { params: { keyword: keyword || undefined } },
  );

export const getOutwardSource = (id: string) =>
  http.get<OutwardSource>(detail(API_ENDPOINTS.OUTWARD_VOUCHER_SOURCE, id));

/** Gửi kèm khóa chống lặp: mất mạng rồi bấm lại thì máy chủ trả đúng phiếu đã lập. */
export const saveOutwardVoucher = (
  input: OutwardVoucherInput,
  current?: { id: string; version: number },
  idempotencyKey?: string,
) =>
  current
    ? http.put<SentOutwardVoucher>(
        detail(API_ENDPOINTS.OUTWARD_VOUCHER, current.id),
        input,
        ifMatch(current.version),
      )
    : http.post<SentOutwardVoucher>(
        API_ENDPOINTS.OUTWARD_VOUCHERS,
        input,
        idempotencyKey
          ? { headers: { "Idempotency-Key": idempotencyKey } }
          : undefined,
      );

export const deleteOutwardVoucher = (id: string, version: number) =>
  http.delete<unknown>(
    detail(API_ENDPOINTS.OUTWARD_VOUCHER, id),
    ifMatch(version),
  );

export const cancelOutwardVoucher = (
  id: string,
  version: number,
  reason: string,
) =>
  http.post<OutwardVoucher>(
    detail(API_ENDPOINTS.OUTWARD_VOUCHER_CANCEL, id),
    { reason },
    ifMatch(version),
  );

export const resendOutwardVoucher = (id: string) =>
  http.post<OutwardVoucher>(
    detail(API_ENDPOINTS.OUTWARD_VOUCHER_MISA_RESEND, id),
    {},
  );

export const resolveOutwardDifference = (id: string) =>
  http.post<OutwardVoucher>(
    detail(API_ENDPOINTS.OUTWARD_VOUCHER_MISA_DIFF_RESOLVED, id),
    {},
  );
