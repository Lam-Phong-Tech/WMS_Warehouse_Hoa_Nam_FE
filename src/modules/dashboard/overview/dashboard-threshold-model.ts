import { listOf, n, text } from "@/modules/reports/operations/report-format";

/** Một dòng là một SKU tại một kho, so tồn của kho đó với mức đang áp dụng. */
export type DashboardThresholdRow = {
  key: string;
  sku: string;
  name: string;
  kind: string;
  warehouse: string;
  available: number;
  /** null = chưa đặt; 0 là ngưỡng hợp lệ. */
  min: number | null;
  max: number | null;
  state: "low" | "high" | "ok";
};

const limit = (value: unknown) => (value == null ? null : n(value));

/** `thresholds` của /reports/inventory-reconciliation?view=dashboard-thresholds. */
export function buildDashboardThresholds(payload: unknown) {
  const source = (payload ?? {}) as Record<string, unknown>;
  const rows = listOf(source.rows)
    .map((row): DashboardThresholdRow => {
      const sku = text(row.sku_code, "");
      const warehouseCode = text(row.warehouse_code, "");
      return {
        key: `${sku}|${text(row.warehouse_id, "") || warehouseCode}`,
        sku,
        name: text(row.sku_name, ""),
        kind: text(row.sku_type, ""),
        warehouse: text(row.warehouse_name, "") || warehouseCode,
        available: n(row.available_qty),
        min: limit(row.min_stock),
        max: limit(row.max_stock),
        state:
          row.state === "LOW" ? "low" : row.state === "HIGH" ? "high" : "ok",
      };
    })
    .sort(
      (a, b) =>
        (a.state === "ok" ? 1 : 0) - (b.state === "ok" ? 1 : 0) ||
        a.sku.localeCompare(b.sku) ||
        a.warehouse.localeCompare(b.warehouse),
    );
  return {
    rows,
    configured: n(source.configured_sku_count),
    unconfigured: n(source.unconfigured_sku_count),
    below: rows.filter((row) => row.state === "low").length,
    above: rows.filter((row) => row.state === "high").length,
  };
}
