import { API_ENDPOINTS } from "@/shared/api/endpoints";
import { http } from "@/shared/api/http";

/** Khớp giới hạn của API kiểm tra mã. */
export const INTAKE_MAX_ROWS = 200;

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

export function searchIntakeCustomers(
  keyword: string,
  signal?: AbortSignal,
): Promise<IntakeCustomer[]> {
  return http.get<IntakeCustomer[]>(API_ENDPOINTS.WARRANTY_INTAKE_CUSTOMERS, {
    params: { keyword: keyword || undefined },
    signal,
  });
}
