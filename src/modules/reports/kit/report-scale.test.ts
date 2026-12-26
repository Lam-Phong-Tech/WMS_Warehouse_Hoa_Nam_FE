import { describe, expect, it } from "vitest";
import {
  axisAround,
  axisFromZero,
  bucketIndex,
  bucketsOf,
  heatSteps,
  previousPeriod,
  runningTotal,
  sumByBucket,
} from "./report-scale";

const week = { from: "2026-12-20", to: "2026-12-26" };

describe("kỳ báo cáo", () => {
  it("kỳ trước dài bằng kỳ này và kết thúc ngay trước nó", () => {
    expect(previousPeriod(week)).toEqual({
      from: "2026-12-13",
      to: "2026-12-19",
    });
    expect(previousPeriod({ from: "2026-03-01", to: "2026-03-01" })).toEqual({
      from: "2026-02-28",
      to: "2026-02-28",
    });
  });

  it("chia cột theo ngày, tuần rồi tháng khi kỳ dài dần", () => {
    expect(bucketsOf(week)).toMatchObject({ unit: "day" });
    expect(bucketsOf(week).buckets).toHaveLength(7);
    expect(bucketsOf({ from: "2026-10-01", to: "2026-12-26" }).unit).toBe(
      "week",
    );
    expect(bucketsOf({ from: "2026-01-01", to: "2026-12-26" }).unit).toBe(
      "month",
    );
  });

  it.each([
    week,
    { from: "2026-10-01", to: "2026-12-26" },
    { from: "2026-01-15", to: "2026-12-26" },
  ])("các cột phủ kín kỳ, không hở và không chồng ($from – $to)", (period) => {
    const { buckets } = bucketsOf(period);
    expect(buckets[0].from).toBe(period.from);
    expect(buckets.at(-1)?.to).toBe(period.to);
    for (let index = 1; index < buckets.length; index += 1) {
      const gap =
        Date.parse(buckets[index].from) - Date.parse(buckets[index - 1].to);
      expect(gap).toBe(86_400_000);
    }
  });
});

describe("cộng số theo cột", () => {
  const { buckets } = bucketsOf(week);

  it("bỏ qua dòng nằm ngoài kỳ thay vì dồn vào cột đầu hoặc cuối", () => {
    expect(bucketIndex(buckets, "2026-12-19")).toBe(-1);
    expect(bucketIndex(buckets, "2026-12-27")).toBe(-1);
    expect(bucketIndex(buckets, "")).toBe(-1);
    const rows = [
      { day: "2026-12-20", quantity: 5 },
      { day: "2026-12-26", quantity: 7 },
      { day: "2026-12-27", quantity: 100 },
    ];
    expect(
      sumByBucket(
        rows,
        buckets,
        (row) => row.day,
        (row) => row.quantity,
      ),
    ).toEqual([5, 0, 0, 0, 0, 0, 7]);
  });

  it("lũy kế", () => {
    expect(runningTotal([1, 2, 3])).toEqual([1, 3, 6]);
  });
});

describe("trục và bậc màu", () => {
  it("trục từ 0 chứa hết giá trị, kể cả khi mọi số bằng 0", () => {
    const axis = axisFromZero([95, 320]);
    expect(axis.max).toBeGreaterThanOrEqual(320);
    expect(axis.ticks[0]).toBe(0);
    expect(axisFromZero([0, 0]).max).toBeGreaterThan(0);
  });

  it("trục không từ 0 vẫn ôm trọn khoảng giá trị", () => {
    const axis = axisAround([1700, 2031]);
    expect(axis.min).toBeLessThanOrEqual(1700);
    expect(axis.max).toBeGreaterThanOrEqual(2031);
    expect(axisAround([5, 5]).max).toBeGreaterThan(axisAround([5, 5]).min);
  });

  it("bậc màu luôn tăng dần", () => {
    for (const values of [[], [1], [2, 3], [80, 250], [12000, 5]]) {
      const [low, high] = heatSteps(values);
      expect(low).toBeGreaterThan(0);
      expect(high).toBeGreaterThan(low);
    }
  });
});
