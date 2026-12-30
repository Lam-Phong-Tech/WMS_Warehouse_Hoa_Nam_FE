import { API_ENDPOINTS } from "@/shared/api/endpoints";
import { http } from "@/shared/api/http";

/** Khớp giới hạn của API kiểm tra mã. */
export const INTAKE_MAX_ROWS = 200;

/** Mã phiếu bảo hành hợp lệ, khớp máy chủ. */
export const INTAKE_NUMBER_PATTERN = /^HSBH[0-9]{5,9}$/;
export const INTAKE_NUMBER_MAX_LENGTH = 13;

export interface IntakeNumbers {
  /** Mã tự nhập đã thuộc hồ sơ khác. */
  from_used: boolean;
  /** Các mã chưa dùng, tăng dần; không giữ chỗ. */
  codes: string[];
}

export interface IntakeIssue {
  document_id: string;
  document_no: string;
  issued_at: string | null;
  warehouse_code: string | null;
  warehouse_name: string | null;
  /** null = kho xuất trực tiếp, không qua chứng từ bán hàng. */
  sales: { id: string; no: string; date: string | null } | null;
  /** null khi người dùng không được xem thông tin khách. */
  customer: { code: string | null; name: string | null } | null;
}

/** Máy có nhận bảo hành được không, và lần xuất kho gần nhất của máy. */
export interface IntakeCheck {
  code: string;
  status: "OK" | "NOT_FOUND" | "NOT_ELIGIBLE" | "ACTIVE_CASE";
  item: {
    item_id: string;
    item_code: string | null;
    item_status: string | null;
    sku_code: string | null;
    sku_name: string | null;
    image_url: string | null;
  } | null;
  issue: IntakeIssue | null;
}

export interface IntakeCustomer {
  id: string;
  code: string;
  name: string;
  phone: string | null;
  address: string | null;
  /** Địa chỉ đúng dạng của ô địa chỉ (UiAddressField). */
  address_value: string | null;
}

/** Trả đúng thứ tự mã đã gửi. */
export function checkIntakeCodes(codes: string[]): Promise<IntakeCheck[]> {
  return http.post<IntakeCheck[]>(API_ENDPOINTS.WARRANTY_INTAKE_CHECK, {
    codes,
  });
}

/** Mã phiếu dự kiến; có `from` thì tính từ mã người dùng tự nhập. */
export function getIntakeNumbers(
  count: number,
  from?: string,
): Promise<IntakeNumbers> {
  return http.get<IntakeNumbers>(API_ENDPOINTS.WARRANTY_INTAKE_NUMBERS, {
    params: { count, from: from || undefined },
  });
}

export function searchIntakeCustomers(
  keyword: string,
  signal?: AbortSignal,
): Promise<IntakeCustomer[]> {
  return http.get<IntakeCustomer[]>(API_ENDPOINTS.WARRANTY_INTAKE_CUSTOMERS, {
    params: { keyword: keyword || undefined },
    signal,
  });
}
