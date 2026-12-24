import { describe, expect, it } from "vitest";
import { buildDashboardThresholds } from "./dashboard-threshold-model";

describe("dashboard threshold rows", () => {
  it("giữ mỗi kho một dòng, cảnh báo lên trước, phân biệt 0 với chưa đặt", () => {
    const base = { sku_name: "A", sku_type: "PRODUCT", max_stock: null };
    const result = buildDashboardThresholds({
      configured_sku_count: 1,
      unconfigured_sku_count: 4,
      rows: [
        {
          ...base,
          sku_code: "SP-A",
          warehouse_id: "hcm",
          warehouse_name: "Kho HCM",
          available_qty: 100,
          min_stock: 0,
          state: "OK",
        },
        {
          ...base,
          sku_code: "SP-A",
          warehouse_id: "hn",
          warehouse_name: "Kho Hà Nội",
          available_qty: 2,
          min_stock: 5,
          state: "LOW",
        },
      ],
    });
    expect(result).toMatchObject({
      configured: 1,
      unconfigured: 4,
      below: 1,
      above: 0,
    });
    expect(
      result.rows.map((row) => [row.key, row.state, row.min, row.max]),
    ).toEqual([
      ["SP-A|hn", "low", 5, null],
      ["SP-A|hcm", "ok", 0, null],
    ]);
  });
});
