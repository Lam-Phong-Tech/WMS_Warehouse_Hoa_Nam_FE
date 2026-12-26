import { useMemo, useState } from "react";
import dayjs from "dayjs";
import { formatDate } from "@/shared/utils/format-date";
import {
  API_DATE,
  presetRange,
  type PeriodPreset,
} from "@/modules/reports/operations/report-format";
import { bucketsOf, previousPeriod, type Period } from "./report-scale";

/** Kỳ đang xem, kỳ liền trước và các cột biểu đồ tương ứng. */
export function useReportPeriod(initial: PeriodPreset = "last-7") {
  const [period, setPeriod] = useState<Period>(() => {
    const [from, to] = presetRange(initial);
    return { from: from.format(API_DATE), to: to.format(API_DATE) };
  });
  return useMemo(() => {
    const previous = previousPeriod(period);
    const { unit, buckets } = bucketsOf(period);
    return {
      period,
      setPeriod,
      previous,
      unit,
      buckets,
      labels: buckets.map((bucket) => bucket.label),
      tipTitles: buckets.map((bucket) =>
        bucket.from === bucket.to
          ? formatDate(bucket.from)
          : `${dayjs(bucket.from).format("DD/MM")} – ${dayjs(bucket.to).format("DD/MM/YYYY")}`,
      ),
      periodText: periodText(period),
      previousText: periodText(previous),
    };
  }, [period]);
}

export type ReportPeriod = ReturnType<typeof useReportPeriod>;

/** "20/12 – 26/12/2026", hoặc một ngày khi kỳ chỉ có một ngày. */
export function periodText({ from, to }: Period): string {
  const start = dayjs(from);
  const end = dayjs(to);
  if (from === to) return end.format("DD/MM/YYYY");
  return `${start.format(start.year() === end.year() ? "DD/MM" : "DD/MM/YYYY")} – ${end.format("DD/MM/YYYY")}`;
}

/**
 * Đang đổi kỳ: đã chọn kỳ mới nhưng số trên màn vẫn là của kỳ cũ.
 *
 * Cập nhật ngầm (realtime, đối chiếu định kỳ) giữ nguyên `periodKey` nên không
 * làm mờ màn hình; chỉ lần đổi kỳ của người dùng mới báo bận.
 */
export function usePeriodBusy(periodKey: string, fetching: boolean): boolean {
  const [settled, setSettled] = useState(periodKey);
  // Ghi nhận ngay trong lúc vẽ để không có khung hình thừa còn mờ.
  if (!fetching && settled !== periodKey) setSettled(periodKey);
  return settled !== periodKey;
}
