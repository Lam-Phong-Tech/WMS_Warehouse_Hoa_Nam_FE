/**
 * Phép tính thuần cho biểu đồ và kỳ báo cáo. Không phụ thuộc React để mọi con
 * số vẽ ra đều kiểm được bằng test.
 */
import dayjs, { type Dayjs } from "dayjs";
import { API_DATE, dateSpan } from "@/modules/reports/operations/report-format";

export type Period = { from: string; to: string };

/** Kỳ liền trước có cùng số ngày, dùng để so sánh. */
export function previousPeriod({ from, to }: Period): Period {
  const start = dayjs(from);
  const days = Math.max(1, dayjs(to).diff(start, "day") + 1);
  return {
    from: start.subtract(days, "day").format(API_DATE),
    to: start.subtract(1, "day").format(API_DATE),
  };
}

export type BucketUnit = "day" | "week" | "month";
export type Bucket = { key: string; label: string; from: string; to: string };

/**
 * Chia kỳ thành các cột biểu đồ: theo ngày tới 31 ngày, theo tuần tới 6 tháng,
 * dài hơn thì theo tháng. Cột cuối bị cắt đúng ngày cuối kỳ.
 */
export function bucketsOf(period: Period): {
  unit: BucketUnit;
  buckets: Bucket[];
} {
  const days = dateSpan(period.from, period.to);
  const unit: BucketUnit =
    days.length <= 31 ? "day" : days.length <= 184 ? "week" : "month";
  if (unit === "day") {
    return {
      unit,
      buckets: days.map((day) => ({
        key: day,
        label: dayjs(day).format("DD/MM"),
        from: day,
        to: day,
      })),
    };
  }
  const buckets: Bucket[] = [];
  const end = dayjs(period.to);
  let cursor: Dayjs = dayjs(period.from);
  while (!cursor.isAfter(end, "day")) {
    const natural =
      unit === "week" ? cursor.add(6, "day") : cursor.endOf("month");
    const last = natural.isAfter(end, "day") ? end : natural;
    buckets.push({
      key: cursor.format(API_DATE),
      label: cursor.format(unit === "week" ? "DD/MM" : "MM/YYYY"),
      from: cursor.format(API_DATE),
      to: last.format(API_DATE),
    });
    cursor = last.add(1, "day").startOf("day");
  }
  return { unit, buckets };
}

/** Cộng một dãy dòng có ngày vào đúng cột; dòng ngoài kỳ bị bỏ qua. */
export function sumByBucket<T>(
  rows: readonly T[],
  buckets: readonly Bucket[],
  dayOf: (row: T) => string,
  valueOf: (row: T) => number,
): number[] {
  const totals = buckets.map(() => 0);
  for (const row of rows) {
    const index = bucketIndex(buckets, dayOf(row));
    if (index >= 0) totals[index] += valueOf(row);
  }
  return totals;
}

export function bucketIndex(buckets: readonly Bucket[], day: string): number {
  if (day === "") return -1;
  return buckets.findIndex((bucket) => day >= bucket.from && day <= bucket.to);
}

/** Bước trục tròn số: 1, 2, 2,5 hoặc 5 nhân lũy thừa của 10. */
export function niceStep(span: number, parts = 4): number {
  if (!Number.isFinite(span) || span <= 0) return 1;
  const rough = span / parts;
  const power = 10 ** Math.floor(Math.log10(rough));
  const ratio = rough / power;
  const factor =
    ratio <= 1 ? 1 : ratio <= 2 ? 2 : ratio <= 2.5 ? 2.5 : ratio <= 5 ? 5 : 10;
  // Báo cáo đếm sản phẩm và phiếu nên trục không bao giờ chia nhỏ hơn 1.
  return Math.max(
    1,
    factor * power >= 10 ? factor * power : Math.ceil(factor * power),
  );
}

export type Axis = { min: number; max: number; ticks: number[] };

/** Trục bắt đầu từ 0 cho cột và thanh. */
export function axisFromZero(values: readonly number[], parts = 4): Axis {
  const top = Math.max(0, ...values);
  const step = niceStep(top, parts);
  const max = Math.max(step, Math.ceil(top / step) * step);
  return { min: 0, max, ticks: ticksOf(0, max, step) };
}

/** Trục ôm khoảng dữ liệu cho đường tồn kho, nơi thay đổi nhỏ hơn mức nền. */
export function axisAround(values: readonly number[], parts = 3): Axis {
  if (values.length === 0) return { min: 0, max: 1, ticks: [0, 1] };
  const low = Math.min(...values);
  const high = Math.max(...values);
  const step = niceStep(Math.max(high - low, 1), parts);
  const min = Math.floor(low / step) * step;
  let max = Math.ceil(high / step) * step;
  if (max === min) max = min + step;
  return { min, max, ticks: ticksOf(min, max, step) };
}

function ticksOf(min: number, max: number, step: number): number[] {
  const ticks: number[] = [];
  for (let value = min; value <= max + step / 1000; value += step) {
    ticks.push(Math.round(value * 1000) / 1000);
  }
  return ticks;
}

/** Hai mốc tô đậm ô bảng, tròn số theo giá trị lớn nhất. */
export function heatSteps(values: readonly number[]): [number, number] {
  const top = Math.max(0, ...values);
  const step = niceStep(top, 3);
  if (step <= 1) return [2, 3];
  return [step, step * 2 >= top && step > 1 ? step * 1.5 : step * 2].map(
    (value) => Math.round(value),
  ) as [number, number];
}

export function heatLevel(
  value: number,
  [middle, high]: readonly [number, number],
): 0 | 1 | 2 | 3 {
  if (value <= 0) return 0;
  if (value >= high) return 3;
  return value >= middle ? 2 : 1;
}

/** Mỗi bao nhiêu cột mới in một nhãn, để nhãn không đè lên nhau. */
export function labelEvery(count: number, room = 9): number {
  return Math.max(1, Math.ceil(count / room));
}

export function runningTotal(values: readonly number[]): number[] {
  let total = 0;
  return values.map((value) => (total += value));
}

export function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

/** Gom theo khóa, giữ thứ tự gặp lần đầu. */
export function groupBy<T>(
  rows: readonly T[],
  keyOf: (row: T) => string,
): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const key = keyOf(row);
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  return groups;
}
