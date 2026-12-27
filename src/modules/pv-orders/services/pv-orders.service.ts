import { http } from "@/shared/api/http";
import type {
  PvCancelReason,
  PvCustomer,
  PvCustomerDetail,
  PvFulfillmentSettings,
  PvFulfillmentSettingsEnvelope,
  PvOrderDetail,
  PvOrderFilters,
  PvOrderRow,
  PvOrderStatus,
  PvPageResult,
  PvPickupPoint,
  PvPickupPointPayload,
  PvQuoteRequest,
  PvQuoteStatus,
  PvQuoteSummary,
} from "@/modules/pv-orders/types/pv-orders.types";

/**
 * Quản trị đơn hàng Zalo mini app PV — BE `routes/pv_orders.php`.
 * Ghi có optimistic lock: PATCH/PUT/transition/cancel bắt buộc `If-Match` =
 * version của bản ghi đang mở (thiếu 428, lệch 412 STALE_VERSION).
 */
export const PV_ORDER_ENDPOINTS = {
  ORDERS: "/pv-admin/orders",
  ORDER: (id: string) => `/pv-admin/orders/${encodeURIComponent(id)}`,
  ORDER_TRANSITIONS: (id: string) =>
    `/pv-admin/orders/${encodeURIComponent(id)}/transitions`,
  ORDER_CANCEL: (id: string) =>
    `/pv-admin/orders/${encodeURIComponent(id)}/cancel`,
  ORDER_NOTES: (id: string) =>
    `/pv-admin/orders/${encodeURIComponent(id)}/notes`,
  ORDER_PRICES: (id: string) =>
    `/pv-admin/orders/${encodeURIComponent(id)}/prices`,
  CUSTOMERS: "/pv-admin/customers",
  CUSTOMER: (id: string) => `/pv-admin/customers/${encodeURIComponent(id)}`,
  QUOTES: "/pv-admin/quote-requests",
  QUOTES_SUMMARY: "/pv-admin/quote-requests/summary",
  QUOTE: (id: string) => `/pv-admin/quote-requests/${encodeURIComponent(id)}`,
  PICKUP_POINTS: "/pv-admin/pickup-points",
  PICKUP_POINT: (id: string) =>
    `/pv-admin/pickup-points/${encodeURIComponent(id)}`,
  SETTINGS: "/pv-admin/fulfillment-settings",
} as const;

function ifMatch(version: number) {
  return { headers: { "If-Match": String(version) } };
}

/** BE trả 422 cho filter rỗng — bỏ hết giá trị trống trước khi gửi. */
function clean(params: object): Record<string, string | number> {
  return Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== undefined && value !== null && value !== "",
    ),
  ) as Record<string, string | number>;
}

async function page<T>(url: string, params: object): Promise<PvPageResult<T>> {
  const result = await http.getPage<T[]>(url, { params: clean(params) });
  return { data: result.data ?? [], meta: result.meta ?? {} };
}

export function listPvOrders(filters: PvOrderFilters) {
  return page<PvOrderRow>(PV_ORDER_ENDPOINTS.ORDERS, filters);
}

export function getPvOrder(id: string) {
  return http.get<PvOrderDetail>(PV_ORDER_ENDPOINTS.ORDER(id));
}

export function transitionPvOrder(
  id: string,
  version: number,
  toStatus: PvOrderStatus,
  note?: string,
) {
  return http.post<PvOrderDetail>(
    PV_ORDER_ENDPOINTS.ORDER_TRANSITIONS(id),
    clean({ to_status: toStatus, note }),
    ifMatch(version),
  );
}

export function cancelPvOrder(
  id: string,
  version: number,
  reason: PvCancelReason,
  note?: string,
) {
  return http.post<PvOrderDetail>(
    PV_ORDER_ENDPOINTS.ORDER_CANCEL(id),
    clean({ reason, note }),
    ifMatch(version),
  );
}

export function addPvOrderNote(id: string, note: string) {
  return http.post<PvOrderDetail>(PV_ORDER_ENDPOINTS.ORDER_NOTES(id), {
    note,
  });
}

/** Lưu giá đã báo khách; BE tính lại tạm tính, phí giao và tổng tiền. */
export function quotePvOrderPrices(
  id: string,
  version: number,
  items: { id: string; unit_price: number }[],
) {
  return http.patch<PvOrderDetail>(
    PV_ORDER_ENDPOINTS.ORDER_PRICES(id),
    { items },
    ifMatch(version),
  );
}

export function listPvCustomers(params: {
  q?: string;
  province_code?: string;
  page?: number;
  per_page?: number;
}) {
  return page<PvCustomer>(PV_ORDER_ENDPOINTS.CUSTOMERS, params);
}

export function getPvCustomer(id: string) {
  return http.get<PvCustomerDetail>(PV_ORDER_ENDPOINTS.CUSTOMER(id));
}

export function listPvQuoteRequests(params: {
  q?: string;
  status?: PvQuoteStatus | "";
  page?: number;
  per_page?: number;
}) {
  return page<PvQuoteRequest>(PV_ORDER_ENDPOINTS.QUOTES, params);
}

export function getPvQuoteRequest(id: string) {
  return http.get<PvQuoteRequest>(PV_ORDER_ENDPOINTS.QUOTE(id));
}

export function getPvQuoteSummary() {
  return http.get<PvQuoteSummary>(PV_ORDER_ENDPOINTS.QUOTES_SUMMARY);
}

export function updatePvQuoteRequest(
  id: string,
  version: number,
  payload: {
    status?: PvQuoteStatus;
    internal_note?: string | null;
    assign_to_me?: boolean;
  },
) {
  return http.patch<PvQuoteRequest>(
    PV_ORDER_ENDPOINTS.QUOTE(id),
    payload,
    ifMatch(version),
  );
}

export function listPvPickupPoints() {
  return http.get<PvPickupPoint[]>(PV_ORDER_ENDPOINTS.PICKUP_POINTS);
}

export function createPvPickupPoint(payload: PvPickupPointPayload) {
  return http.post<PvPickupPoint>(PV_ORDER_ENDPOINTS.PICKUP_POINTS, payload);
}

export function updatePvPickupPoint(
  id: string,
  version: number,
  payload: PvPickupPointPayload,
) {
  return http.patch<PvPickupPoint>(
    PV_ORDER_ENDPOINTS.PICKUP_POINT(id),
    payload,
    ifMatch(version),
  );
}

export function getPvFulfillmentSettings() {
  return http.get<PvFulfillmentSettingsEnvelope>(PV_ORDER_ENDPOINTS.SETTINGS);
}

export function savePvFulfillmentSettings(
  version: number,
  settings: Partial<PvFulfillmentSettings>,
) {
  return http.put<PvFulfillmentSettingsEnvelope>(
    PV_ORDER_ENDPOINTS.SETTINGS,
    settings,
    ifMatch(version),
  );
}
