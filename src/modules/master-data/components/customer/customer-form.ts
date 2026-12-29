/** Trạng thái, kiểm tra và đóng gói dữ liệu của form Khách hàng, Nhà cung cấp (CustomerFormDialog). */
import { agencyPlaceLabel } from "@/shared/constants/agency-place-labels";
import type { NumberRule } from "@/shared/validation/number-rules";
import type { CustomerCopy } from "@/modules/master-data/pages/customer-copy";
import type {
  Customer,
  CustomerFormOptions,
  CustomerKind,
  CustomerMisaLink,
  CustomerPayload,
  CustomerStatus,
  MisaPartner,
  UnlinkedPartner,
} from "@/modules/master-data/services/customer.service";
import type { PartnerRole } from "./partner-party";

export const CREDIT_DAYS_RULE = {
  min: 0,
  max: 9999,
  integer: true,
} satisfies NumberRule;

export const CUSTOMER_KINDS = ["ORGANIZATION", "INDIVIDUAL"] as const;
export const VIETNAM = "Việt Nam";
export const COUNTRIES = [
  VIETNAM,
  "Trung Quốc",
  "Nhật Bản",
  "Hàn Quốc",
  "Đài Loan",
  "Thái Lan",
] as const;
export const SALUTATIONS = ["Ông", "Bà", "Anh", "Chị"] as const;
export const MARKETS = ["Miền Bắc", "Miền Trung", "Miền Nam"] as const;

export interface BankRow {
  account_no: string;
  bank_name: string;
  branch: string;
  province: string;
}
export const EMPTY_BANK: BankRow = {
  account_no: "",
  bank_name: "",
  branch: "",
  province: "",
};

/** Các ô chữ; cùng tên với API để lỗi 422 gắn thẳng vào ô. */
export type TextField =
  | "code"
  | "name"
  | "tax_code"
  | "budget_code"
  | "website"
  | "address"
  | "phone"
  | "landline"
  | "contact_name"
  | "email"
  | "legal_representative"
  | "invoice_contact_name"
  | "invoice_email"
  | "invoice_phone"
  | "id_number"
  | "id_issued_on"
  | "id_issued_place"
  | "passport_no"
  | "credit_days"
  | "credit_limit"
  | "note";

/** Ô chọn: chuỗi rỗng là chưa chọn. */
export type ChoiceField =
  | "group_id"
  | "sales_user_id"
  | "salutation"
  | "payment_term_id"
  | "receivable_account"
  | "payable_account"
  | "country"
  | "market"
  | "region";

export interface CustomerForm extends Record<TextField | ChoiceField, string> {
  kind: CustomerKind;
  /** Vai của danh mục đang mở luôn bật, vai còn lại theo ô tích ở đầu form. */
  is_vendor: boolean;
  is_customer: boolean;
  is_internal: boolean;
  province_code: number | null;
  province_name: string;
  ward_code: number | null;
  ward_name: string;
  delivery_same_as_address: boolean;
  delivery_addresses: string[];
  bank_accounts: BankRow[];
  status: CustomerStatus;
  misa: CustomerMisaLink[];
}

export type TabKey =
  | "contact"
  | "payment"
  | "bank"
  | "address"
  | "note"
  | "extra";

/** Ô nằm trong tab nào, để mở đúng tab có lỗi. Ô không có ở đây nằm ở phần trên. */
export const FIELD_TAB: Partial<Record<string, TabKey>> = {
  contact_name: "contact",
  email: "contact",
  phone: "contact",
  legal_representative: "contact",
  invoice_contact_name: "contact",
  invoice_email: "contact",
  invoice_phone: "contact",
  passport_no: "contact",
  payment_term_id: "payment",
  credit_days: "payment",
  credit_limit: "payment",
  receivable_account: "payment",
  payable_account: "payment",
  bank_accounts: "bank",
  country: "address",
  province_code: "address",
  ward_code: "address",
  delivery_addresses: "address",
  note: "note",
  market: "extra",
  region: "extra",
  status: "extra",
};
export function tabOfField(field: string, kind: CustomerKind): TabKey | null {
  // Số cố định của tổ chức nằm ở phần trên, của cá nhân nằm trong tab liên hệ.
  if (field === "landline") return kind === "INDIVIDUAL" ? "contact" : null;
  // Xưng hô của tổ chức là của người liên hệ, của cá nhân là của chính khách.
  if (field === "salutation") return kind === "INDIVIDUAL" ? null : "contact";
  return FIELD_TAB[field] ?? null;
}

export function blankForm(
  options: CustomerFormOptions,
  kind: CustomerKind = "ORGANIZATION",
  role: PartnerRole = "customer",
): CustomerForm {
  return {
    kind,
    is_vendor: role === "supplier",
    is_customer: role === "customer",
    is_internal: false,
    code: options.next_code,
    name: "",
    tax_code: "",
    budget_code: "",
    website: "",
    address: "",
    phone: "",
    landline: "",
    contact_name: "",
    email: "",
    legal_representative: "",
    invoice_contact_name: "",
    invoice_email: "",
    invoice_phone: "",
    id_number: "",
    id_issued_on: "",
    id_issued_place: "",
    passport_no: "",
    group_id: "",
    sales_user_id: "",
    salutation: "",
    payment_term_id: "",
    credit_days: "",
    credit_limit: "",
    receivable_account: options.receivable_accounts[0]?.number ?? "",
    payable_account: options.payable_accounts[0]?.number ?? "",
    country: VIETNAM,
    province_code: null,
    province_name: "",
    ward_code: null,
    ward_name: "",
    delivery_same_as_address: false,
    delivery_addresses: [],
    bank_accounts: [{ ...EMPTY_BANK }],
    note: "",
    market: "",
    region: "",
    status: "ACTIVE",
    misa: [],
  };
}

const text = (value: string | null | undefined) => value ?? "";
const digits = (value: number | null) => (value === null ? "" : String(value));

/** `2024-05-31` → `31/05/2024`. */
export const toDisplayDate = (iso: string | null) =>
  iso ? iso.slice(0, 10).split("-").reverse().join("/") : "";

/** `31/05/2024` → `2024-05-31`; null khi không phải ngày có thật hoặc sau hôm nay. */
export function toIsoDate(
  value: string,
  today: string = new Date().toLocaleDateString("sv-SE"),
): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  if (!match) return null;
  const [day, month, year] = [match[1], match[2], match[3]].map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    year < 1900 ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  )
    return null;
  const iso = `${match[3]}-${match[2]}-${match[1]}`;
  return iso <= today ? iso : null;
}

/** Tự thêm dấu / khi gõ ngày. */
export function typeDate(value: string): string {
  const raw = value.replace(/\D/g, "").slice(0, 8);
  return [raw.slice(0, 2), raw.slice(2, 4), raw.slice(4)]
    .filter(Boolean)
    .join("/");
}

export function formFromCustomer(
  customer: Customer,
  options: CustomerFormOptions,
): CustomerForm {
  return {
    ...blankForm(options, customer.kind),
    is_vendor: customer.is_vendor ?? true,
    is_customer: customer.is_customer ?? true,
    is_internal: customer.is_internal,
    code: customer.code,
    name: customer.name,
    tax_code: text(customer.tax_code),
    budget_code: text(customer.budget_code),
    website: text(customer.website),
    address: text(customer.address),
    phone: text(customer.phone),
    landline: text(customer.landline),
    contact_name: text(customer.contact_name),
    email: text(customer.email),
    legal_representative: text(customer.legal_representative),
    invoice_contact_name: text(customer.invoice_contact_name),
    invoice_email: text(customer.invoice_email),
    invoice_phone: text(customer.invoice_phone),
    id_number: text(customer.id_number),
    id_issued_on: toDisplayDate(customer.id_issued_on),
    id_issued_place: text(customer.id_issued_place),
    passport_no: text(customer.passport_no),
    group_id: text(customer.group_id),
    sales_user_id: text(customer.sales_user_id),
    salutation: text(customer.salutation),
    payment_term_id: text(customer.payment_term_id),
    credit_days: digits(customer.credit_days),
    credit_limit: digits(customer.credit_limit),
    receivable_account:
      customer.receivable_account ??
      options.receivable_accounts[0]?.number ??
      "",
    payable_account:
      customer.payable_account ?? options.payable_accounts[0]?.number ?? "",
    country: customer.country ?? VIETNAM,
    province_code: customer.province_code,
    province_name: text(customer.province_name),
    ward_code: customer.ward_code,
    ward_name: text(customer.ward_name),
    delivery_same_as_address: customer.delivery_same_as_address,
    delivery_addresses: customer.delivery_addresses,
    bank_accounts: customer.bank_accounts.length
      ? customer.bank_accounts.map((row) => ({
          account_no: text(row.account_no),
          bank_name: text(row.bank_name),
          branch: text(row.branch),
          province: text(row.province),
        }))
      : [{ ...EMPTY_BANK }],
    note: text(customer.note),
    // Dữ liệu cũ có thể là mã (MIEN_BAC): hiện tên, và chỉ ghi lại khi người dùng đổi.
    market: agencyPlaceLabel(customer.market),
    region: agencyPlaceLabel(customer.region),
    status: customer.status,
    misa: customer.misa,
  };
}

const TAX = /^(\d{10}(-?\d{3})?|\d{12})$/;
const MOBILE = /^0\d{9}$/;
const PHONE = /^0\d{8,10}$/;
const EMAIL = /^[^\s@;]+@[^\s@;]+\.[^\s@;]+$/;

/** Lỗi theo tên ô; chỉ kiểm các ô đang hiện của loại hình đang chọn. */
export function validateForm(
  form: CustomerForm,
  copy: CustomerCopy,
): Record<string, string> {
  const errors: Record<string, string> = {};
  const check = (field: TextField, valid: RegExp, message: string) => {
    const value = form[field].trim();
    if (value && !valid.test(value)) errors[field] = message;
  };
  if (!form.code.trim()) errors.code = copy.errCode;
  if (!form.name.trim()) errors.name = copy.errName;
  check("tax_code", TAX, copy.errTax);
  check("phone", MOBILE, copy.errMobile);
  check("landline", PHONE, copy.errPhone);
  check("email", EMAIL, copy.errEmail);
  if (form.kind === "ORGANIZATION") {
    check("invoice_phone", PHONE, copy.errPhone);
    const emails = form.invoice_email.split(";").map((item) => item.trim());
    if (emails.some((item) => item && !EMAIL.test(item)))
      errors.invoice_email = copy.errEmails;
  } else {
    check("id_number", /^\d{12}$/, copy.errIdNumber);
    if (form.id_issued_on && !toIsoDate(form.id_issued_on))
      errors.id_issued_on = copy.errDate;
  }
  return errors;
}

/** Ô không thuộc loại hình đang chọn gửi lên là trống: lưu đúng những gì đang thấy trên form. */
export function formToPayload(
  form: CustomerForm,
  original: Customer | null,
): CustomerPayload {
  const value = (field: TextField | ChoiceField) => form[field].trim() || null;
  const organization = form.kind === "ORGANIZATION";
  const org = (field: TextField) => (organization ? value(field) : null);
  const person = (field: TextField) => (organization ? null : value(field));
  const number = (field: "credit_days" | "credit_limit") =>
    form[field] === "" ? null : Number(form[field]);
  const place = (field: "market" | "region") =>
    original && agencyPlaceLabel(original[field]) === form[field]
      ? original[field]
      : value(field);
  const domestic = form.country === VIETNAM;
  return {
    code: form.code.trim(),
    name: form.name.trim(),
    kind: form.kind,
    is_vendor: form.is_vendor,
    is_customer: form.is_customer,
    is_internal: form.is_internal,
    tax_code: value("tax_code"),
    budget_code: org("budget_code"),
    website: org("website"),
    address: value("address"),
    phone: value("phone"),
    landline: value("landline"),
    group_id: value("group_id"),
    sales_user_id: value("sales_user_id"),
    salutation: value("salutation"),
    contact_name: org("contact_name"),
    email: value("email"),
    legal_representative: value("legal_representative"),
    invoice_contact_name: org("invoice_contact_name"),
    invoice_email: org("invoice_email"),
    invoice_phone: org("invoice_phone"),
    id_number: person("id_number"),
    id_issued_on: organization ? null : toIsoDate(form.id_issued_on),
    id_issued_place: person("id_issued_place"),
    passport_no: person("passport_no"),
    payment_term_id: value("payment_term_id"),
    credit_days: number("credit_days"),
    credit_limit: number("credit_limit"),
    receivable_account: form.is_customer ? value("receivable_account") : null,
    payable_account: form.is_vendor ? value("payable_account") : null,
    bank_accounts: form.bank_accounts
      .map((row) => ({
        account_no: row.account_no.trim() || null,
        bank_name: row.bank_name.trim() || null,
        branch: row.branch.trim() || null,
        province: row.province.trim() || null,
      }))
      .filter((row) => Object.values(row).some(Boolean)),
    country: value("country"),
    province_code: domestic ? form.province_code : null,
    province_name: domestic ? form.province_name || null : null,
    ward_code: domestic ? form.ward_code : null,
    ward_name: domestic ? form.ward_name || null : null,
    delivery_same_as_address: form.delivery_same_as_address,
    delivery_addresses: form.delivery_addresses
      .map((item) => item.trim())
      .filter(Boolean),
    note: value("note"),
    market: place("market"),
    region: place("region"),
    status: form.status,
    misa_links: form.misa.map(({ connection, amis_id }) => ({
      connection,
      amis_id,
    })),
  };
}

/**
 * Lấy một đối tượng MISA vào form. Thêm mới: điền theo MISA. Đang sửa: chỉ bổ sung ô còn
 * trống, không ghi đè. Mã theo MISA để hai bên trùng nhau, trừ khi mã đã nằm trên
 * phiếu (BE cho lệch). CCCD và tài khoản ngân hàng không lấy về.
 */
export function applyPartner(
  form: CustomerForm,
  connection: string,
  partner: MisaPartner,
  { editing, codeLocked }: { editing: boolean; codeLocked: boolean },
): CustomerForm {
  const fill = (field: TextField, value: string | number | null) =>
    value === null || value === "" || (editing && form[field])
      ? form[field]
      : String(value);
  const kind = editing ? form.kind : partner.kind;
  const address = fill("address", partner.address);
  const delivery = partner.delivery_address?.trim();
  return {
    ...form,
    kind,
    is_vendor: form.is_vendor || partner.is_vendor === true,
    is_customer: form.is_customer || partner.is_customer === true,
    code: codeLocked ? form.code : partner.code,
    name: fill("name", partner.name),
    tax_code: fill("tax_code", partner.tax_code),
    address,
    landline: fill("landline", partner.landline),
    phone: fill("phone", partner.phone),
    contact_name:
      kind === "ORGANIZATION"
        ? fill("contact_name", partner.contact_name)
        : form.contact_name,
    credit_days: fill("credit_days", partner.credit_days || null),
    credit_limit: fill("credit_limit", partner.credit_limit || null),
    group_id: form.group_id || partner.group?.id || "",
    delivery_addresses:
      delivery && delivery !== address && !form.delivery_addresses.length
        ? [delivery]
        : form.delivery_addresses,
    misa: [
      ...form.misa.filter((link) => link.connection !== connection),
      {
        connection,
        state: "LINKED",
        amis_id: partner.amis_id,
        amis_code: partner.code,
        amis_name: partner.name,
        amis_inactive: partner.inactive,
      },
    ],
  };
}

/** Form thêm mới từ một dòng "Chưa đồng bộ": điền theo MISA và nối mọi kết nối có mã này. */
export function formFromPartner(
  options: CustomerFormOptions,
  partner: UnlinkedPartner,
  role: PartnerRole = "customer",
): CustomerForm {
  const [first, ...others] = partner.sources;
  const form = applyPartner(
    blankForm(options, partner.kind, role),
    first.connection,
    partner,
    {
      editing: false,
      codeLocked: false,
    },
  );
  return {
    ...form,
    status: partner.inactive ? "INACTIVE" : "ACTIVE",
    misa: [
      ...form.misa,
      ...others.map((source) => ({
        connection: source.connection,
        state: "LINKED" as const,
        amis_id: source.amis_id,
        amis_code: source.code,
        amis_name: source.name,
        amis_inactive: partner.inactive,
      })),
    ],
  };
}
