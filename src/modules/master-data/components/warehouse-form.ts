import type { MasterStatus } from "@/modules/master-data/types/mvp-master.types";
import {
  getApiErrorMessage,
  isForbiddenErrorCode,
  normalizeError,
} from "@/shared/api/api-error";
import type { TranslateFn } from "@/shared/i18n/useT";
import {
  formatAddress,
  normalizeVietnamese,
  parseAddress,
} from "@/shared/lib/vn-address/vn-address.format";
import { validatePhone } from "@/shared/constants/validation.constants";

export interface WarehouseRecord {
  id: string;
  code: string;
  name: string;
  address: string;
  contact_person: string;
  phone: string;
  doc_prefix: string;
  status: MasterStatus;
}

export interface WarehouseFormValues {
  name: string;
  doc_prefix?: string;
  address?: string;
  contact_person?: string;
  phone?: string;
  status: MasterStatus;
}

/**
 * Các ô nhập có chỗ hiển thị lỗi riêng (`error` + `helperText`) trên form.
 * Lỗi server thuộc field ngoài danh sách này rơi về banner tổng — xem
 * `resolveFormErrors`. Khoá bên trái là tên camelCase mà `extractFieldErrors`
 * trả về, giá trị bên phải là tên field mà `fieldErrors` của form này đang
 * dùng; thiếu bước map lại thì lỗi sẽ không khớp ô nào và biến mất.
 */
export const WAREHOUSE_FORM_FIELDS = {
  name: "name",
  address: "address",
  contactPerson: "contact_person",
  phone: "phone",
  docPrefix: "doc_prefix",
  status: "status",
} as const satisfies Record<string, keyof WarehouseFormValues>;

/** Tiền tố số phiếu theo kho (PN-HN-…, PX-HCM-…) — cùng luật với BE. */
export const DOC_PREFIX_PATTERN = /^[A-Z][A-Z0-9]{0,9}$/;
export const WAREHOUSE_CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{0,49}$/;

export interface NewWarehouseValues {
  code: string;
  name: string;
  doc_prefix: string;
}

export const statusOptions = (
  t: TranslateFn,
): Array<{ value: MasterStatus; label: string }> => [
  { value: "ACTIVE", label: t("masterData.status.operating") },
  { value: "INACTIVE", label: t("masterData.status.notOperating") },
];

export function text(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}

export function toWarehouse(row: Record<string, unknown>): WarehouseRecord {
  const status = text(row.status).toUpperCase();
  return {
    id: text(row.id ?? row.warehouse_id),
    code: text(row.code ?? row.warehouse_code),
    name: text(row.name ?? row.warehouse_name),
    address: text(row.address),
    contact_person: text(row.contact_person),
    phone: text(row.phone),
    doc_prefix: text(row.doc_prefix),
    status: status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
  };
}

export function saveErrorMessage(error: unknown, t: TranslateFn): string {
  const normalized = normalizeError(error);
  if (normalized.code === "WAREHOUSE_DOC_PREFIX_LOCKED") {
    return t("masterData.warehouse.errPrefixLocked");
  }
  if (normalized.code === "STATE_CONFLICT") {
    return t("masterData.warehouse.errOneActive");
  }
  if (normalized.status === 403 || isForbiddenErrorCode(normalized.code)) {
    return t("masterData.warehouse.errOutOfScope");
  }
  return getApiErrorMessage(error, t("masterData.warehouse.errSave"));
}

export function validateForm(
  values: WarehouseFormValues,
  t: TranslateFn,
): Record<string, string> {
  const errors: Record<string, string> = {};
  const name = values.name.trim();
  if (!name) errors.name = t("masterData.warehouse.errName");
  else if (name.length > 200)
    errors.name = t("masterData.warehouse.errNameLength");
  if (!values.status) errors.status = t("masterData.status.chooseStatus");
  if ((values.address ?? "").length > 500) {
    errors.address = t("masterData.warehouse.errAddressLength");
  }
  if ((values.contact_person ?? "").length > 200) {
    errors.contact_person = t("masterData.warehouse.errContactLength");
  }
  const docPrefix = (values.doc_prefix ?? "").trim();
  if (docPrefix && !DOC_PREFIX_PATTERN.test(docPrefix)) {
    errors.doc_prefix = t("masterData.warehouse.errDocPrefix");
  }
  const phone = (values.phone ?? "").trim();
  if (phone) {
    // Luật SĐT dùng chung (10 số, đầu số VN) — thay regex chép tay để mọi màn
    // báo cùng một thông điệp.
    const phoneCheck = validatePhone(phone);
    if (!phoneCheck.isValid) {
      errors.phone =
        phoneCheck.errorMessage ?? t("masterData.warehouse.errPhoneFormat");
    }
  }
  return errors;
}

/**
 * Địa chỉ kho để hiển thị, tìm và sắp xếp (cột `address` lưu JSON). Ô "Địa chỉ cụ
 * thể" có thể đã gõ sẵn cả phường/xã, tỉnh/thành: khi đó không ghép lại lần nữa.
 */
export function warehouseAddressText(raw: string): string {
  const parsed = parseAddress(raw);
  if (parsed && parsed.ward && parsed.province) {
    const detail = parsed.detail.trim().replace(/[\s.,;]+$/, "");
    const area = normalizeVietnamese(`${parsed.ward}, ${parsed.province}`);
    if (normalizeVietnamese(detail).endsWith(area)) return detail;
  }
  return formatAddress(raw);
}
