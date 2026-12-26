import type { InboundSkuOption } from "@/modules/inbound/services/inboundSkuLookupService";
import {
  SALES_FORM_FIELDS,
  SALES_LINE_ACCOUNTS,
  type CustomerOption,
  type DiscountKind,
  type SalesFormField,
  type SalesFormValues,
  type SalesInvoice,
  type SalesInvoiceInput,
  type SalesInvoiceLine,
  type SalesInvoiceTotals,
  type SalesLineAccount,
  type SalesLineNote,
  type WarehouseSalesInvoice,
} from "@/modules/sales/services/sales-invoice.service";

/** Thuế suất: "" = theo mã hàng, "none" = không ghi thuế, còn lại là số (−1 = không chịu thuế). */
export type VatChoice = "" | "none" | "-1" | "0" | "5" | "8" | "10";
export const VAT_CHOICES = ["10", "8", "5", "0", "-1", "none"] as const;

/** Một dòng của bảng hàng đang soạn. Số giữ dạng chuỗi thuần ("1250000.5"), trống là chưa nhập. */
export interface SalesLineDraft {
  key: string;
  productId: string;
  skuCode: string;
  skuName: string;
  unit: string;
  /** Chữ đang gõ ở ô Mã hàng khi chưa chọn được mã. */
  skuText: string;
  warehouseId: string;
  qty: string;
  /** Trống = giá bán của mã hàng (máy chủ tự lấy). */
  price: string;
  boxQty: string;
  ckBhRate: string;
  discountRate: string;
  discountAmount: string;
  vat: VatChoice;
  /** Đối tượng ghi công nợ; trống = theo khách hàng của chứng từ. */
  objectCode: string;
  objectName: string;
  accounts: Partial<Record<SalesLineAccount, string>>;
  /** Hàng tặng người lập tự thêm (khác quà do khuyến mại tự sinh). */
  isGift: boolean;
  isNote?: boolean;
  noteText?: string;
}

export interface SalesFormState {
  docDate: string;
  postingDate: string;
  postingTime: string;
  /** Trống = số do hệ thống cấp. */
  invoiceNo: string;
  issueNo: string;
  customer: CustomerOption | null;
  payNow: boolean;
  payMethod: "CASH" | "BANK";
  withOutward: boolean;
  withInvoice: boolean;
  discountKind: DiscountKind;
  discountValue: string;
  ckTtRate: string;
  freightBoxes: string;
  freightPerBox: string;
  previousDebt: string;
  otherRefNo: string;
  note: string;
  extra: Record<SalesFormField, string>;
}

export type GiftChoices = Record<number, string>;

export function newSalesLine(warehouseId = ""): SalesLineDraft {
  return {
    key: crypto.randomUUID(),
    productId: "",
    skuCode: "",
    skuName: "",
    unit: "",
    skuText: "",
    warehouseId,
    qty: "1",
    price: "",
    boxQty: "",
    ckBhRate: "",
    discountRate: "",
    discountAmount: "",
    vat: "",
    objectCode: "",
    objectName: "",
    accounts: {},
    isGift: false,
  };
}

export const newSalesNote = (text = ""): SalesLineDraft => ({
  ...newSalesLine(),
  isNote: true,
  noteText: text,
});

export const isBlankSalesLine = (line: SalesLineDraft) =>
  !line.isNote && !line.productId && !line.skuText.trim();

/** Đổi mã hàng: giá, thuế và tài khoản quay về mặc định của mã mới. */
export function applySalesSku(
  line: SalesLineDraft,
  sku: InboundSkuOption,
): SalesLineDraft {
  return {
    ...line,
    productId: sku.skuId,
    skuCode: sku.skuCode,
    skuName: sku.skuName,
    unit: sku.unit,
    skuText: "",
    price: "",
    vat: "",
    accounts: {},
  };
}

const FORM_FIELDS = Object.keys(SALES_FORM_FIELDS) as SalesFormField[];

const EMPTY_EXTRA = Object.fromEntries(
  FORM_FIELDS.map((field) => [field, ""]),
) as Record<SalesFormField, string>;

export function emptySalesForm(
  today: string,
  time: string,
  texts: { memo: string; reason: string },
): SalesFormState {
  return {
    docDate: today,
    postingDate: today,
    postingTime: time,
    invoiceNo: "",
    issueNo: "",
    customer: null,
    payNow: false,
    payMethod: "CASH",
    withOutward: true,
    withInvoice: true,
    discountKind: "SLIP",
    discountValue: "",
    ckTtRate: "",
    freightBoxes: "",
    freightPerBox: "",
    previousDebt: "",
    otherRefNo: "",
    note: "",
    extra: {
      ...EMPTY_EXTRA,
      journal_memo: texts.memo,
      issue_reason: texts.reason,
      invoice_pay_method: "TM/CK",
    },
  };
}

const str = (value: number | string | null | undefined) =>
  value === null || value === undefined || Number(value) === 0
    ? ""
    : String(value);

export function formFromInvoice(invoice: SalesInvoice): SalesFormState {
  return {
    docDate: invoice.invoice_date,
    postingDate: invoice.posting_date,
    postingTime: invoice.posting_time ?? "",
    invoiceNo: invoice.invoice_no,
    issueNo: invoice.issue_no ?? "",
    customer: invoice.customer,
    payNow: invoice.pay_now,
    payMethod: invoice.pay_method ?? "CASH",
    withOutward: invoice.with_outward,
    withInvoice: invoice.with_invoice,
    discountKind: invoice.discount_kind,
    discountValue: str(invoice.discount_value),
    ckTtRate: str(invoice.ck_tt_rate),
    freightBoxes: str(invoice.freight_boxes),
    freightPerBox: str(invoice.freight_per_box),
    previousDebt: str(invoice.previous_debt),
    otherRefNo: invoice.other_ref_no ?? "",
    note: invoice.note ?? "",
    extra: Object.fromEntries(
      FORM_FIELDS.map((field) => [
        field,
        invoice.form[field] == null ? "" : String(invoice.form[field]),
      ]),
    ) as Record<SalesFormField, string>,
  };
}

/** Quà do chương trình khuyến mại tự sinh, không phải dòng người lập nhập. */
export const isAutoGift = (line: SalesInvoiceLine) =>
  line.is_gift && line.reward_id != null;

function lineFromInvoice(line: SalesInvoiceLine): SalesLineDraft {
  return {
    ...newSalesLine(line.warehouse_id),
    productId: line.sku_id,
    skuCode: line.sku_code,
    skuName: line.sku_name,
    unit: line.unit ?? "",
    qty: String(line.qty),
    price: String(line.unit_price),
    boxQty: str(line.box_qty),
    ckBhRate: str(line.ck_bh_rate),
    discountRate: str(line.discount_rate),
    discountAmount: line.discount_rate == null ? str(line.discount_amount) : "",
    vat: (line.vat_rate == null
      ? "none"
      : String(Number(line.vat_rate))) as VatChoice,
    objectCode: line.object_code ?? "",
    objectName: line.object_name ?? "",
    accounts: Object.fromEntries(
      SALES_LINE_ACCOUNTS.filter((field) => line[field]).map((field) => [
        field,
        String(line[field]),
      ]),
    ),
    isGift: line.is_gift,
  };
}

/** Ghép dòng ghi chú vào giữa dòng hàng: `position` = số dòng hàng đứng trước nó. */
export function withSalesNotes(
  goods: SalesLineDraft[],
  notes: SalesLineNote[],
): SalesLineDraft[] {
  const sorted = [...notes].sort((a, b) => a.position - b.position);
  const out: SalesLineDraft[] = [];
  let next = 0;
  goods.forEach((line, index) => {
    while (next < sorted.length && sorted[next].position <= index) {
      out.push(newSalesNote(sorted[next].text));
      next += 1;
    }
    out.push(line);
  });
  return [...out, ...sorted.slice(next).map((note) => newSalesNote(note.text))];
}

export function linesFromInvoice(invoice: SalesInvoice): SalesLineDraft[] {
  return withSalesNotes(
    invoice.lines.filter((line) => !isAutoGift(line)).map(lineFromInvoice),
    invoice.line_notes,
  );
}

/** Dòng hàng gửi đi (bỏ dòng trống mặc định) và ghi chú kèm vị trí. */
export function splitSalesLines(lines: SalesLineDraft[]) {
  const goods: SalesLineDraft[] = [];
  const notes: SalesLineNote[] = [];
  for (const line of lines) {
    if (line.isNote) {
      const text = line.noteText?.trim() ?? "";
      if (text) notes.push({ position: goods.length, text });
    } else if (!isBlankSalesLine(line)) {
      goods.push(line);
    }
  }
  return { goods, notes };
}

const num = (value: string) => {
  const parsed = Number(value);
  return value.trim() === "" || !Number.isFinite(parsed) ? null : parsed;
};
const orNull = (value: string) => value.trim() || null;

export function buildSalesInput(
  form: SalesFormState,
  goods: SalesLineDraft[],
  notes: SalesLineNote[],
  gifts: { choices: GiftChoices; skips: number[] },
  action?: "draft" | "send",
): SalesInvoiceInput {
  const byItem =
    form.discountKind === "ITEM" || form.discountKind === "ITEM_PERCENT";
  const byInvoice =
    form.discountKind === "PERCENT" ||
    form.discountKind === "AMOUNT" ||
    form.discountKind === "ITEM_PERCENT";
  const customer = form.customer;
  const extra: SalesFormValues = {};
  for (const field of FORM_FIELDS) {
    const value = form.extra[field].trim();
    if (value)
      extra[field] =
        field === "due_days" || field === "issue_attachments"
          ? Number(value)
          : value;
  }
  return {
    ...(action ? { action } : {}),
    warehouse_id: goods[0]?.warehouseId ?? "",
    invoice_no: orNull(form.invoiceNo),
    issue_no: orNull(form.issueNo),
    invoice_date: form.docDate,
    posting_date: orNull(form.postingDate),
    posting_time: orNull(form.postingTime),
    with_outward: form.withOutward,
    with_invoice: form.withInvoice,
    customer:
      customer && customer.source !== "WALK_IN"
        ? { source: customer.source, ref: customer.ref }
        : {
            source: "WALK_IN",
            name: orNull(customer?.name ?? ""),
            address: orNull(customer?.address ?? ""),
            phone: orNull(customer?.phone ?? ""),
            tax_code: orNull(customer?.tax_code ?? ""),
          },
    pay_now: form.payNow,
    pay_method: form.payNow ? form.payMethod : null,
    discount_kind: form.discountKind,
    discount_value: byInvoice ? (num(form.discountValue) ?? 0) : 0,
    ck_tt_rate: num(form.ckTtRate) ?? 0,
    freight_boxes: num(form.freightBoxes) ?? 0,
    freight_per_box: num(form.freightPerBox) ?? 0,
    previous_debt: num(form.previousDebt) ?? 0,
    note: orNull(form.note),
    other_ref_no: orNull(form.otherRefNo),
    form: extra,
    line_notes: notes,
    gift_skips: gifts.skips,
    gift_choices: Object.entries(gifts.choices).map(([rewardId, skuId]) => ({
      reward_id: Number(rewardId),
      sku_id: skuId,
    })),
    lines: goods.map((line) => ({
      sku_id: line.productId,
      warehouse_id: line.warehouseId || undefined,
      qty: num(line.qty) ?? 0,
      ...(line.isGift
        ? { is_gift: true }
        : {
            unit_price: num(line.price),
            box_qty: num(line.boxQty),
            ck_bh_rate:
              form.discountKind === "SLIP" ? num(line.ckBhRate) : null,
            discount_rate: byItem ? num(line.discountRate) : null,
            discount_amount:
              byItem && !line.discountRate.trim()
                ? num(line.discountAmount)
                : null,
          }),
      ...(line.vat === ""
        ? {}
        : { vat_rate: line.vat === "none" ? null : Number(line.vat) }),
      ...Object.fromEntries(
        SALES_LINE_ACCOUNTS.filter((field) => line.accounts[field]).map(
          (field) => [field, line.accounts[field]],
        ),
      ),
      object_code: orNull(line.objectCode),
      object_name: orNull(line.objectName),
    })),
  };
}

/** Phần tiền của dòng không có giá (người kho xem, phiếu xuất kho). */
export const NO_PRICE = {
  box_qty: null,
  unit_price: 0,
  promo_per_unit: 0,
  ck_bh_rate: 0,
  ck_bh_per_unit: 0,
  net_unit_price: 0,
  gross_amount: 0,
  amount: 0,
  discount_rate: null,
  discount_amount: 0,
  invoice_discount_amount: 0,
  vat_rate: null,
  vat_amount: 0,
  promotion_id: null,
  reward_id: null,
} as const;

const ZERO_TOTALS: SalesInvoiceTotals = {
  gross_amount: 0,
  goods_amount: 0,
  promo_line_amount: 0,
  ck_bh_amount: 0,
  line_discount_amount: 0,
  invoice_discount_amount: 0,
  vat_amount: 0,
  ck_tt_amount: 0,
  freight_amount: 0,
  promo_order_amount: 0,
  promo_pay_now_amount: 0,
  total_payment: 0,
  previous_debt: 0,
  amount_due: 0,
  goods_amount_in_words: "",
  total_payment_in_words: "",
  amount_due_in_words: "",
};

/**
 * Đưa bản không giá của kho về cùng dạng với chứng từ để dùng chung form chỉ xem. Các số tiền
 * ở đây chỉ là số 0 lấp chỗ: form ở chế độ kho không vẽ cột hay ô tiền nào.
 */
export function invoiceFromWarehouseView(
  view: WarehouseSalesInvoice,
): SalesInvoice {
  return {
    ...view,
    customer: { source: "WALK_IN", ref: null, ...view.customer },
    with_invoice: false,
    pay_now: false,
    pay_method: null,
    discount_kind: "NONE",
    discount_value: 0,
    ck_bh_rate: 0,
    ck_tt_rate: 0,
    freight_boxes: 0,
    freight_per_box: 0,
    previous_debt: 0,
    note: null,
    gift_skips: [],
    lines: view.lines.map((line) => ({
      ...line,
      ...NO_PRICE,
      warehouse_id: line.warehouse_id ?? view.warehouse.id,
    })),
    promotions: [],
    other_gifts: [],
    totals: ZERO_TOTALS,
    misa: {
      status: null,
      error: null,
      refno: null,
      sent_at: null,
      created_at: null,
      pending_sync: false,
    },
    actions: [],
    events: [],
    version: 0,
  };
}

/** Lỗi của một dòng theo cột, để báo ngay dưới ô sai. */
export type SalesLineErrors = Partial<
  Record<"sku" | "warehouse" | "qty" | "price" | "object" | "note", string>
>;

/** Kiểm tra trước khi gọi máy chủ; khóa là `key` của dòng. Nháp chỉ cần đúng mã và kho. */
export function validateSalesLines(
  lines: SalesLineDraft[],
  copy: (vi: string, en: string) => string,
): Record<string, SalesLineErrors> {
  const errors: Record<string, SalesLineErrors> = {};
  for (const line of lines) {
    if (line.isNote || isBlankSalesLine(line)) continue;
    const found: SalesLineErrors = {};
    if (!line.productId)
      found.sku = copy(
        "Mã hàng không có trong danh mục.",
        "Item code is not in the catalogue.",
      );
    if (!line.warehouseId)
      found.warehouse = copy("Chọn kho.", "Choose a warehouse.");
    const qty = Number(line.qty);
    if (!Number.isInteger(qty) || qty < 1)
      found.qty = copy(
        "Nhập số nguyên lớn hơn 0.",
        "Enter a whole number greater than 0.",
      );
    if (Object.keys(found).length) errors[line.key] = found;
  }
  return errors;
}

const SERVER_FIELD: Record<string, keyof SalesLineErrors> = {
  sku_id: "sku",
  warehouse_id: "warehouse",
  qty: "qty",
  unit_price: "price",
  object_code: "object",
};

/**
 * Tách lỗi máy chủ (`lines.0.qty`, `gifts.12.sku_id`, `customer.ref`…) về đúng dòng và ô.
 * Phần không gắn được vào đâu trả về ở `rest` để hiện thành thông báo chung.
 */
export function splitSalesServerErrors(
  errors: Record<string, string>,
  goods: SalesLineDraft[],
) {
  const lines: Record<string, SalesLineErrors> = {};
  const fields: Record<string, string> = {};
  const rest: string[] = [];
  for (const [path, message] of Object.entries(errors)) {
    const [scope, id, field] = path.split(".");
    if ((scope === "lines" || scope === "gifts") && field) {
      const key =
        scope === "gifts" ? `gift-${id}` : (goods[Number(id)]?.key ?? "");
      const column = SERVER_FIELD[field];
      if (key && column) {
        lines[key] = { ...lines[key], [column]: message };
        continue;
      }
      rest.push(message);
    } else {
      const name = scope === "form" ? id : scope;
      if (SERVER_FORM_FIELDS.has(name)) fields[name] = message;
      else rest.push(message);
    }
  }
  return { lines, fields, rest };
}

const SERVER_FORM_FIELDS = new Set<string>([
  "customer",
  "invoice_no",
  "issue_no",
  "invoice_date",
  "posting_date",
  "discount_value",
  "ck_tt_rate",
  "other_ref_no",
  "source_invoice_id",
  "doc_date",
  ...FORM_FIELDS,
]);
