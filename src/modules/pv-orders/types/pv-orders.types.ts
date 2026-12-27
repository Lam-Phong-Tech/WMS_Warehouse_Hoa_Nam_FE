/** Đơn hàng Zalo mini app PV — khớp BE routes/pv_orders.php + public_api.php. */

export type PvOrderStatus =
  | "NEW"
  | "CONFIRMED"
  | "PREPARING"
  | "SHIPPING"
  | "READY"
  | "DONE"
  | "CANCELLED";

export type PvFulfillmentMethod = "DELIVERY" | "PICKUP";

export type PvCancelReason =
  | "CUSTOMER_REQUEST"
  | "OUT_OF_STOCK"
  | "CANNOT_CONTACT"
  | "WRONG_INFO"
  | "DUPLICATE"
  | "OTHER";

export type PvQuoteStatus = "RECEIVED" | "CONTACTED" | "CONVERTED" | "CLOSED";

export interface PvPageMeta {
  current_page?: number;
  per_page?: number;
  last_page?: number;
  total?: number;
  /** Chỉ có ở danh sách khách hàng: các tỉnh/thành đang có khách. */
  provinces?: { code: string; name: string }[];
}

export interface PvPageResult<T> {
  data: T[];
  meta: PvPageMeta;
}

export interface PvOrderRow {
  id: string;
  code: string;
  status: PvOrderStatus;
  fulfillment_method: PvFulfillmentMethod;
  customer_id: string;
  customer_name: string | null;
  phone: string | null;
  zalo_name: string | null;
  province_name: string | null;
  item_count: number;
  quantity_total: number;
  first_item_name: string | null;
  subtotal: number;
  shipping_fee: number;
  total: number;
  has_unpriced_items: boolean;
  requested_date: string | null;
  time_slot: string | null;
  warehouse: { id: string; name: string | null };
  pickup_point: { id: string; code: string; name: string } | null;
  next_status: PvOrderStatus | null;
  cancellable: boolean;
  version: number;
  created_at: string | null;
  updated_at: string | null;
}

export interface PvOrderItem {
  id: string;
  line_no: number;
  product_id: string;
  sku_code: string;
  product_name: string;
  unit_price: number | null;
  quantity: number;
  line_total: number | null;
  /** Lúc đặt chưa có giá App PV và đơn còn mở: nhân viên nhập/sửa được giá. */
  price_quotable: boolean;
}

export interface PvOrderEvent {
  id: string;
  type: "CREATED" | "STATUS" | "NOTE" | "PRICE" | "CANCELLED";
  from_status: PvOrderStatus | null;
  to_status: PvOrderStatus | null;
  note: string | null;
  actor_name: string | null;
  created_at: string | null;
}

export interface PvOrderDetail extends PvOrderRow {
  address: string | null;
  district_name: string | null;
  province_code: string | null;
  customer_note: string | null;
  cancel_reason: PvCancelReason | null;
  source: string;
  confirmed_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  pii_masked: boolean;
  pickup_point_detail: {
    id: string;
    name: string;
    address: string;
    phone: string | null;
    open_time: string;
    close_time: string;
  } | null;
  customer: { id: string; orders_count: number; total_value: number } | null;
  items: PvOrderItem[];
  events: PvOrderEvent[];
}

export interface PvOrderFilters {
  q?: string;
  status?: PvOrderStatus | "";
  fulfillment_method?: PvFulfillmentMethod | "";
  warehouse_id?: string;
  pickup_point_id?: string;
  customer_id?: string;
  created_from?: string;
  created_to?: string;
  requested_date?: string;
  page?: number;
  per_page?: number;
}

export interface PvCustomer {
  id: string;
  full_name: string | null;
  phone: string | null;
  zalo_name: string | null;
  zalo_user_id: string | null;
  province_code: string | null;
  province_name: string | null;
  orders_count: number;
  total_value: number;
  last_order_at: string | null;
  created_at: string | null;
  pii_masked: boolean;
}

export interface PvCustomerDetail extends PvCustomer {
  orders: PvOrderRow[];
}

export interface PvQuoteRequest {
  id: string;
  code: string;
  status: PvQuoteStatus;
  full_name: string | null;
  phone: string | null;
  province_code: string | null;
  note: string | null;
  source: string | null;
  item_count: number;
  items: {
    line_no: number;
    product_id: string;
    sku_code: string | null;
    product_name: string | null;
    quantity: number | null;
  }[];
  assignee_id: string | null;
  assignee_name: string | null;
  internal_note: string | null;
  converted_order_id: string | null;
  handled_at: string | null;
  version: number;
  pii_masked: boolean;
  created_at: string | null;
}

export interface PvQuoteSummary {
  by_status: Record<PvQuoteStatus, number>;
  total: number;
}

export interface PvPickupPoint {
  id: string;
  code: string;
  name: string;
  address: string;
  phone: string | null;
  warehouse: { id: string; name: string | null };
  agency_id: string | null;
  open_days: string;
  open_time: string;
  close_time: string;
  ready_after: "SAME_DAY_4H" | "NEXT_DAY" | "TWO_DAYS";
  maps_url: string | null;
  is_visible: boolean;
  sort_order: number;
  open_orders: number;
  version: number;
  updated_at: string | null;
}

export interface PvPickupPointPayload {
  code?: string;
  name?: string;
  address?: string;
  phone?: string | null;
  warehouse_id?: string;
  open_days?: string;
  open_time?: string;
  close_time?: string;
  ready_after?: PvPickupPoint["ready_after"];
  maps_url?: string | null;
  is_visible?: boolean;
  sort_order?: number;
}

export interface PvTimeSlot {
  code: string;
  label: string;
}

export interface PvFulfillmentSettings {
  delivery_enabled: boolean;
  pickup_enabled: boolean;
  shipping_fee: number;
  free_shipping_from: number;
  earliest_days: number;
  max_advance_days: number;
  cutoff_time: string | null;
  time_slots: PvTimeSlot[];
  default_delivery_warehouse_id: string | null;
  province_warehouses: Record<string, string>;
  checkout_note: string | null;
}

export interface PvFulfillmentSettingsEnvelope {
  settings: PvFulfillmentSettings;
  version: number;
  updated_at: string | null;
}
