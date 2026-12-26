import {
  buildTopSkus,
  countSkusInStock,
} from "@/modules/dashboard/overview/overview-data";
import type { DashboardThresholdRow } from "@/modules/dashboard/overview/dashboard-threshold-model";
import type {
  DashboardOverview,
  InventoryStockStatus,
} from "@/modules/dashboard/types";
import {
  bucketIndex,
  groupBy,
  sum,
  sumByBucket,
  type Bucket,
} from "@/modules/reports/kit/report-scale";

export const STOCK_STATUSES: InventoryStockStatus[] = [
  "AVAILABLE",
  "NON_SELLABLE",
  "DEFECTIVE",
  "QUARANTINE",
];

/** Luồng nhập, xuất và tồn cuối theo từng cột của kỳ đang xem. */
export function buildFlow(
  overview: DashboardOverview | undefined,
  buckets: Bucket[],
) {
  const days = overview?.flow_daily ?? [];
  const dayOf = (row: { date: string }) => row.date;
  const received = (row: (typeof days)[number]) =>
    row.receipt_product + row.receipt_component;
  const inbound = sumByBucket(days, buckets, dayOf, received);
  const outbound = sumByBucket(
    days,
    buckets,
    dayOf,
    (row) => row.issue_product,
  );
  const components = sumByBucket(
    days,
    buckets,
    dayOf,
    (row) => row.issue_component,
  );
  // Tồn cuối của một cột là tồn của ngày muộn nhất trong cột, không phải tổng.
  const closing: (number | undefined)[] = buckets.map(() => undefined);
  for (const point of [...(overview?.stock_trend ?? [])].sort((a, b) =>
    a.date.localeCompare(b.date),
  )) {
    const index = bucketIndex(buckets, point.date);
    if (index >= 0) closing[index] = point.closing_qty;
  }
  return {
    inbound,
    outbound,
    closing: closing.some((value) => value === undefined)
      ? []
      : (closing as number[]),
    totals: {
      inbound: sum(inbound),
      outbound: sum(outbound),
      components: sum(components),
    },
  };
}

/** Phát sinh của riêng hôm nay; null khi kỳ đang xem không chứa hôm nay. */
export function flowToday(
  overview: DashboardOverview | undefined,
  today: string,
) {
  const row = overview?.flow_daily.find((point) => point.date === today);
  return row
    ? {
        inbound: row.receipt_product + row.receipt_component,
        outbound: row.issue_product,
      }
    : null;
}

export function buildStructure(overview: DashboardOverview | undefined) {
  const of = (kind: "PRODUCT" | "COMPONENT") =>
    STOCK_STATUSES.map(
      (status) => overview?.stock_structure?.[kind]?.[status] ?? 0,
    );
  const products = of("PRODUCT");
  const components = of("COMPONENT");
  const byStatus = STOCK_STATUSES.map(
    (_, index) => products[index] + components[index],
  );
  return { products, components, byStatus, total: sum(byStatus) };
}

/**
 * Hồ sơ quá hạn chia theo số ngày trễ.
 *
 * Máy chủ chỉ gửi tối đa 50 hồ sơ trễ lâu nhất; khi tổng nhiều hơn thì
 * `partial` bật để màn hình nói rõ ba thanh chỉ đếm phần đã nhận.
 */
export function buildOverdue(overview: DashboardOverview | undefined) {
  const sample = overview?.warranty.overdue_sample ?? [];
  const total = overview?.warranty.overdue_count ?? 0;
  const count = (test: (days: number) => boolean) =>
    sample.filter((row) => test(row.days_overdue)).length;
  return {
    total,
    counted: sample.length,
    partial: sample.length < total,
    over30: count((days) => days > 30),
    over7: count((days) => days > 7 && days <= 30),
    within7: count((days) => days <= 7),
  };
}

/** Định mức theo kho: mỗi dòng nguồn là một SKU tại một kho. */
export function buildWarehouseThresholds(rows: DashboardThresholdRow[]) {
  return [...groupBy(rows, (row) => row.warehouse)]
    .map(([warehouse, items]) => ({
      warehouse,
      total: items.length,
      low: items.filter((row) => row.state === "low").length,
      ok: items.filter((row) => row.state === "ok").length,
      high: items.filter((row) => row.state === "high").length,
    }))
    .sort(
      (a, b) =>
        b.total - a.total || a.warehouse.localeCompare(b.warehouse, "vi"),
    );
}

export { buildTopSkus, countSkusInStock };
