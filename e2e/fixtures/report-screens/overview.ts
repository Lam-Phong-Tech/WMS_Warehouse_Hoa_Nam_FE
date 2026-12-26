import { API_ENDPOINTS } from "@/shared/api/endpoints";
import { iso, type MockApi } from "./sample";

const DAYS = ["20/12", "21/12", "22/12", "23/12", "24/12", "25/12", "26/12"];
const IN = [0, 0, 0, 1, 0, 40, 0];
const OUT = [0, 0, 0, 0, 0, 11, 0];
const CLOSING = [13245, 13245, 13245, 13246, 13246, 13275, 13275];

const overdue = (count: number, days: number) =>
  Array.from({ length: count }, (_, index) => ({
    warranty_case_code: `BH-2026-${days}${index}`,
    customer_name: "Đại lý Bình Minh",
    status: "PROCESSING",
    estimated_completion_date: "2026-11-01",
    days_overdue: days,
  }));

const threshold = (warehouse: string, low: number, high: number) =>
  Array.from({ length: 1116 }, (_, index) => ({
    sku_code: `SKU-${index}`,
    sku_name: `Mã hàng ${index}`,
    sku_type: "PRODUCT",
    warehouse_id: warehouse,
    warehouse_name: warehouse,
    available_qty: 1,
    min_stock: 2,
    max_stock: 9,
    state: index < low ? "LOW" : index < low + high ? "HIGH" : "OK",
  }));

const TOP: [string, number][] = [
  ["DCJZ1240", 4],
  ["DCPL2045", 3],
  ["DCSM03-100", 2],
  ["DCPB358", 1],
  ["DCZC13", 1],
];

/** Số trên ảnh màn thật mà mẫu Tổng quan C dùng. */
export const overviewApi: MockApi = {
  get: {
    [API_ENDPOINTS.REPORTS_DASHBOARD_OVERVIEW]: () => ({
      data_scope: "GLOBAL",
      scope_warehouse_ids: null,
      kpi: {
        on_hand: { product: 3483, component: 6727, total: 10210 },
        receipt_today: { product: 0, component: 0, total: 0 },
        issue_today: { product: 0, component: 0, total: 0 },
      },
      flow_daily: DAYS.map((day, index) => ({
        date: iso(day),
        receipt_product: IN[index],
        receipt_component: 0,
        issue_product: OUT[index],
        issue_component: 0,
      })),
      stock_trend: DAYS.map((day, index) => ({
        date: iso(day),
        closing_qty: CLOSING[index],
      })),
      stock_structure: {
        PRODUCT: {
          AVAILABLE: 3483,
          NON_SELLABLE: 1120,
          DEFECTIVE: 390,
          QUARANTINE: 290,
        },
        COMPONENT: {
          AVAILABLE: 6727,
          NON_SELLABLE: 720,
          DEFECTIVE: 375,
          QUARANTINE: 170,
        },
      },
      warranty: {
        by_status: {},
        overdue_count: 50,
        overdue_sample: [
          ...overdue(17, 44),
          ...overdue(21, 15),
          ...overdue(12, 4),
        ],
      },
      issues: {
        inventory_mismatch: 7,
        import_error: 0,
        warranty_overdue: 50,
        print_failed: 0,
      },
    }),
    [API_ENDPOINTS.INVENTORY_RECONCILIATION]: () => ({
      rows: [],
      thresholds: {
        configured_sku_count: 1116,
        unconfigured_sku_count: 66,
        rows: [
          ...threshold("Kho chính", 540, 55),
          ...threshold("Kho bảo hành", 810, 8),
          ...threshold("Kho linh kiện", 931, 6),
        ],
      },
    }),
  },
  empty: {
    [API_ENDPOINTS.REPORTS_DASHBOARD_OVERVIEW]: {
      data_scope: "GLOBAL",
      scope_warehouse_ids: null,
      kpi: {
        on_hand: { product: 0, component: 0, total: 0 },
        receipt_today: { product: 0, component: 0, total: 0 },
        issue_today: { product: 0, component: 0, total: 0 },
      },
      flow_daily: DAYS.map((day) => ({
        date: iso(day),
        receipt_product: 0,
        receipt_component: 0,
        issue_product: 0,
        issue_component: 0,
      })),
      stock_trend: DAYS.map((day) => ({ date: iso(day), closing_qty: 0 })),
      stock_structure: { PRODUCT: {}, COMPONENT: {} },
      warranty: { by_status: {}, overdue_count: 0, overdue_sample: [] },
      issues: {
        inventory_mismatch: 0,
        import_error: 0,
        warranty_overdue: 0,
        print_failed: 0,
      },
    },
  },
};

/** Tổng quan đọc bản rút gọn `view=dashboard` của báo cáo nhập xuất tồn. */
export const overviewStock = () => ({
  lines: [
    ...TOP.map(([code, quantity]) => ({
      product_code: code,
      product_name: code,
      issue_net: quantity,
      opening: 9,
      closing: 9,
    })),
    ...Array.from({ length: 820 }, (_, index) => ({
      product_code: `SKU-${index}`,
      issue_net: 0,
      opening: 1,
      closing: 1,
    })),
  ],
});
