import { describe, expect, it } from "vitest";
import type { DashboardThresholdRow } from "@/modules/dashboard/overview/dashboard-threshold-model";
import type { DashboardOverview } from "@/modules/dashboard/types";
import { bucketsOf } from "@/modules/reports/kit/report-scale";
import {
  buildFlow,
  buildOverdue,
  buildStructure,
  buildWarehouseThresholds,
  flowToday,
} from "./overview-screen-model";

const point = (
  date: string,
  receipt: [number, number],
  issue: number,
  component: number,
) => ({
  date,
  receipt_product: receipt[0],
  receipt_component: receipt[1],
  issue_product: issue,
  issue_component: component,
});

const overview = (extra: Partial<DashboardOverview>) =>
  ({
    flow_daily: [],
    stock_trend: [],
    warranty: { by_status: {}, overdue_count: 0, overdue_sample: [] },
    ...extra,
  }) as unknown as DashboardOverview;

const period = { from: "2026-12-20", to: "2026-12-22" };

describe("số liệu màn Tổng quan", () => {
  it("biểu đồ và thẻ số cộng cùng một tập ngày, bỏ ngày ngoài kỳ", () => {
    const data = overview({
      flow_daily: [
        point("2026-12-19", [999, 0], 999, 999),
        point("2026-12-20", [3, 2], 1, 4),
        point("2026-12-22", [10, 0], 6, 0),
      ],
      stock_trend: [
        { date: "2026-12-20", closing_qty: 100 },
        { date: "2026-12-21", closing_qty: 100 },
        { date: "2026-12-22", closing_qty: 104 },
      ],
    });
    const flow = buildFlow(data, bucketsOf(period).buckets);
    expect(flow.inbound).toEqual([5, 0, 10]);
    expect(flow.outbound).toEqual([1, 0, 6]);
    expect(flow.closing).toEqual([100, 100, 104]);
    expect(flow.totals).toEqual({ inbound: 15, outbound: 7, components: 4 });
  });

  it("cột gộp nhiều ngày lấy tồn của ngày cuối cột, không cộng dồn", () => {
    const long = { from: "2026-10-01", to: "2026-12-26" };
    const { buckets, unit } = bucketsOf(long);
    expect(unit).toBe("week");
    const trend: { date: string; closing_qty: number }[] = [];
    for (
      let time = Date.parse(long.from), value = 1;
      time <= Date.parse(long.to);
      time += 86_400_000, value += 1
    )
      trend.push({
        date: new Date(time).toISOString().slice(0, 10),
        closing_qty: value,
      });
    const { closing } = buildFlow(overview({ stock_trend: trend }), buckets);
    expect(closing).toHaveLength(buckets.length);
    expect(closing.at(-1)).toBe(trend.length);
    expect(closing[0]).toBeLessThanOrEqual(7);
  });

  it("thiếu tồn cuối của một cột thì không vẽ thành 0", () => {
    const data = overview({
      stock_trend: [{ date: "2026-12-20", closing_qty: 100 }],
    });
    expect(buildFlow(data, bucketsOf(period).buckets).closing).toEqual([]);
  });

  it("số của hôm nay chỉ có khi kỳ chứa hôm nay", () => {
    const data = overview({ flow_daily: [point("2026-12-22", [4, 1], 2, 9)] });
    expect(flowToday(data, "2026-12-22")).toEqual({ inbound: 5, outbound: 2 });
    expect(flowToday(data, "2026-12-26")).toBeNull();
  });

  it("chia hồ sơ quá hạn đủ mọi mức và báo khi máy chủ chỉ gửi một phần", () => {
    const sample = [1, 7, 8, 30, 31, 90].map((days_overdue) => ({
      warranty_case_code: "BH",
      customer_name: null,
      status: "PROCESSING",
      estimated_completion_date: "2026-11-01",
      days_overdue,
    }));
    const whole = buildOverdue(
      overview({
        warranty: { by_status: {}, overdue_count: 6, overdue_sample: sample },
      }),
    );
    expect(whole).toMatchObject({
      partial: false,
      over30: 2,
      over7: 2,
      within7: 2,
    });
    const part = buildOverdue(
      overview({
        warranty: { by_status: {}, overdue_count: 137, overdue_sample: sample },
      }),
    );
    expect(part).toMatchObject({ partial: true, total: 137, counted: 6 });
  });

  it("tồn theo trạng thái cộng lại đúng tổng", () => {
    const structure = buildStructure(
      overview({
        stock_structure: {
          PRODUCT: {
            AVAILABLE: 5,
            NON_SELLABLE: 1,
            DEFECTIVE: 2,
            QUARANTINE: 0,
          },
          COMPONENT: {
            AVAILABLE: 7,
            NON_SELLABLE: 0,
            DEFECTIVE: 0,
            QUARANTINE: 3,
          },
        },
      }),
    );
    expect(structure.byStatus).toEqual([12, 1, 2, 3]);
    expect(structure.total).toBe(18);
  });

  it("định mức theo kho cộng lại bằng số dòng nguồn", () => {
    const row = (warehouse: string, state: DashboardThresholdRow["state"]) =>
      ({ warehouse, state }) as DashboardThresholdRow;
    const rows = [
      row("Kho A", "low"),
      row("Kho A", "ok"),
      row("Kho A", "high"),
      row("Kho B", "low"),
    ];
    const result = buildWarehouseThresholds(rows);
    expect(result).toEqual([
      { warehouse: "Kho A", total: 3, low: 1, ok: 1, high: 1 },
      { warehouse: "Kho B", total: 1, low: 1, ok: 0, high: 0 },
    ]);
  });
});
