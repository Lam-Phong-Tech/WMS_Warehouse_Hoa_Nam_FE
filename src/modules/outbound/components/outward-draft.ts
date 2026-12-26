import type {
  CustomerOption,
  SalesInvoiceLine,
  SalesLineNote,
} from "@/modules/sales/services/sales-invoice.service";
import {
  newSalesLine,
  NO_PRICE,
  withSalesNotes,
  type SalesLineDraft,
} from "@/modules/sales/components/sales-draft";
import {
  OUTWARD_FORM_FIELDS,
  type OutwardFormField,
  type OutwardFormValues,
  type OutwardLine,
  type OutwardType,
  type OutwardVoucher,
  type OutwardVoucherInput,
} from "@/modules/outbound/services/outward-voucher.service";

export interface OutwardFormState {
  type: OutwardType;
  docDate: string;
  postingDate: string;
  postingTime: string;
  /** Trống = số do hệ thống cấp. */
  issueNo: string;
  source: { id: string; invoice_no: string } | null;
  customer: CustomerOption | null;
  extra: Record<OutwardFormField, string>;
}

/** Lý do xuất điền sẵn theo loại, như MISA. */
export const OUTWARD_REASON: Record<OutwardType, string> = {
  SALE: "Xuất kho bán hàng",
  OTHER: "Xuất kho khác",
};

const FIELDS = Object.keys(OUTWARD_FORM_FIELDS) as OutwardFormField[];

const textValues = (values: OutwardFormValues) =>
  Object.fromEntries(
    FIELDS.map((field) => [
      field,
      values[field] == null ? "" : String(values[field]),
    ]),
  ) as Record<OutwardFormField, string>;

export const emptyOutwardForm = (
  today: string,
  time: string,
): OutwardFormState => ({
  type: "SALE",
  docDate: today,
  postingDate: today,
  postingTime: time,
  issueNo: "",
  source: null,
  customer: null,
  extra: { ...textValues({}), issue_reason: OUTWARD_REASON.SALE },
});

export const formFromOutward = (voucher: OutwardVoucher): OutwardFormState => ({
  type: voucher.type,
  docDate: voucher.doc_date,
  postingDate: voucher.posting_date,
  postingTime: voucher.posting_time ?? "",
  issueNo: voucher.issue_no,
  source: voucher.source_invoice,
  customer:
    voucher.customer.name || voucher.customer.address || voucher.customer.phone
      ? voucher.customer
      : null,
  extra: textValues(voucher.form),
});

export const linesFromOutward = (
  lines: OutwardLine[],
  notes: SalesLineNote[],
): SalesLineDraft[] =>
  withSalesNotes(
    lines.map((line) => ({
      ...newSalesLine(line.warehouse_id),
      productId: line.sku_id,
      skuCode: line.sku_code,
      skuName: line.sku_name,
      unit: line.unit ?? "",
      qty: String(line.qty),
      isGift: line.is_promotion,
      accounts: {
        ...(line.cost_account ? { cost_account: line.cost_account } : {}),
        ...(line.stock_account ? { stock_account: line.stock_account } : {}),
      },
    })),
    notes,
  );

/** Dòng chỉ xem của bảng hàng dùng chung với chứng từ bán hàng. */
export const viewLine = (line: OutwardLine): SalesInvoiceLine => ({
  ...line,
  ...NO_PRICE,
  is_gift: line.is_promotion,
});

const orNull = (value: string | null | undefined) => value?.trim() || null;

export function buildOutwardInput(
  form: OutwardFormState,
  goods: SalesLineDraft[],
  notes: SalesLineNote[],
  action: "draft" | "send",
): OutwardVoucherInput {
  const customer = form.customer;
  const listed = customer !== null && customer.source !== "WALK_IN";
  return {
    action,
    type: form.type,
    warehouse_id: goods[0]?.warehouseId ?? "",
    source_invoice_id: form.type === "SALE" ? (form.source?.id ?? null) : null,
    issue_no: orNull(form.issueNo),
    doc_date: form.docDate,
    posting_date: orNull(form.postingDate),
    posting_time: orNull(form.postingTime),
    customer: {
      ...(listed
        ? { source: customer.source, ref: customer.ref }
        : { source: "WALK_IN" as const, name: orNull(customer?.name) }),
      address: orNull(customer?.address),
      phone: orNull(customer?.phone),
    },
    form: Object.fromEntries(
      FIELDS.filter((field) => form.extra[field].trim()).map((field) => [
        field,
        field === "issue_attachments"
          ? Number(form.extra[field])
          : form.extra[field].trim(),
      ]),
    ),
    line_notes: notes,
    lines: goods.map((line) => ({
      sku_id: line.productId,
      warehouse_id: line.warehouseId,
      qty: Number(line.qty),
      is_promotion: line.isGift,
      cost_account: line.accounts.cost_account ?? null,
      stock_account: line.accounts.stock_account ?? null,
    })),
  };
}
