import type {
  PackingLabelDimension,
  PackingLabelEvent,
} from "@/modules/reports/packing-label/packing-label-api";
import { dayKey } from "@/modules/reports/operations/report-format";
import {
  groupBy,
  sumByBucket,
  type Bucket,
  type Period,
} from "@/modules/reports/kit/report-scale";

export type PrinterRow = {
  id: string;
  /** Rỗng khi không tra được tên máy. */
  name: string;
  code: string;
  printed: number;
  failed: number;
  pending: number;
};

export type ReasonRow = { text: string; count: number };

export type LabelRow = {
  labelId: string;
  label: PackingLabelDimension;
  /** Số lượt in thành công trong kỳ. */
  printed: number;
  latest: PackingLabelEvent | null;
};

export type LabelReportData = {
  /** Lượt in trong kỳ của các nhãn tạo trong kỳ, mới nhất trước. */
  attempts: PackingLabelEvent[];
  labels: LabelRow[];
  /** Lượt in của chính các nhãn này nhưng rơi ngoài kỳ. */
  outside: number;
  totals: {
    labels: number;
    printed: number;
    failed: number;
    pending: number;
    reprinted: number;
    /** Phần in lại nằm trong số lượt thành công. */
    reprintedOk: number;
  };
  printedByBucket: number[];
  failedByBucket: number[];
  printers: PrinterRow[];
  reprintReasons: ReasonRow[];
  failureReasons: ReasonRow[];
};

const is = (result: PackingLabelEvent["result"]) => (row: PackingLabelEvent) =>
  row.result === result;
const printed = is("PRINTED");
const failed = is("PRINT_FAILED");
const pending = is("PENDING_PRINT");
const reprint = (row: PackingLabelEvent) => row.action === "REPRINT";

/** Tên máy in từ máy chủ là "MÃ · Tên"; tách để tên đứng trước. */
export function printerName(label: string): { name: string; code: string } {
  const [code, ...rest] = label.split(" · ");
  const name = rest.join(" · ").trim();
  return name === ""
    ? { name: code.trim(), code: "" }
    : { name, code: code.trim() };
}

/**
 * Lý do lỗi. Lượt in lại mang cả lý do người dùng chọn để in lại, nên lý do đó
 * không được tính là nguyên nhân lỗi.
 */
export const failureOf = (row: PackingLabelEvent): string =>
  row.errorCode ||
  row.reasonNote ||
  (row.action === "PRINT" ? row.reasonCode : "");

function reasons(
  rows: PackingLabelEvent[],
  textOf: (row: PackingLabelEvent) => string,
): ReasonRow[] {
  return [
    ...groupBy(rows, (row) =>
      textOf(row).trim().toLocaleLowerCase("vi"),
    ).values(),
  ]
    .map((group) => ({ text: textOf(group[0]).trim(), count: group.length }))
    .sort((a, b) => b.count - a.count || a.text.localeCompare(b.text, "vi"));
}

export function buildLabelReport({
  events,
  labels,
  period,
  buckets,
  textOf,
}: {
  events: PackingLabelEvent[];
  labels: Map<string, PackingLabelDimension>;
  period: Period;
  buckets: Bucket[];
  /** Đổi mã lỗi của máy in thành câu đọc được. */
  textOf: (value: string) => string;
}): LabelReportData {
  const dayOf = (row: PackingLabelEvent) => dayKey(row.attemptedAt);
  const attempts = events
    .filter((row) => {
      const day = dayOf(row);
      return day !== "" && day >= period.from && day <= period.to;
    })
    .sort(
      (a, b) =>
        Date.parse(b.attemptedAt) - Date.parse(a.attemptedAt) ||
        b.attemptNo - a.attemptNo,
    );
  const ok = attempts.filter(printed);
  const bad = attempts.filter(failed);
  const byLabel = groupBy(attempts, (row) => row.labelId);
  const rows = [...labels]
    .map(([labelId, label]): LabelRow => {
      const own = byLabel.get(labelId) ?? [];
      return {
        labelId,
        label,
        printed: own.filter(printed).length,
        latest: own[0] ?? null,
      };
    })
    .sort((a, b) =>
      (Date.parse(b.latest?.attemptedAt || b.label.createdAt) || 0) ===
      (Date.parse(a.latest?.attemptedAt || a.label.createdAt) || 0)
        ? b.label.labelCode.localeCompare(a.label.labelCode)
        : (Date.parse(b.latest?.attemptedAt || b.label.createdAt) || 0) -
          (Date.parse(a.latest?.attemptedAt || a.label.createdAt) || 0),
    );
  return {
    attempts,
    labels: rows,
    outside: events.length - attempts.length,
    totals: {
      labels: rows.filter((row) => row.printed > 0).length,
      printed: ok.length,
      failed: bad.length,
      pending: attempts.filter(pending).length,
      reprinted: attempts.filter(reprint).length,
      reprintedOk: ok.filter(reprint).length,
    },
    printedByBucket: sumByBucket(ok, buckets, dayOf, () => 1),
    failedByBucket: sumByBucket(bad, buckets, dayOf, () => 1),
    printers: [...groupBy(attempts, (row) => row.printerId)]
      .map(
        ([id, group]): PrinterRow => ({
          id,
          ...printerName(group[0].printerName),
          printed: group.filter(printed).length,
          failed: group.filter(failed).length,
          pending: group.filter(pending).length,
        }),
      )
      .sort(
        (a, b) =>
          b.printed +
            b.failed +
            b.pending -
            (a.printed + a.failed + a.pending) ||
          a.name.localeCompare(b.name, "vi"),
      ),
    reprintReasons: reasons(attempts.filter(reprint), (row) =>
      textOf(row.reasonCode),
    ),
    failureReasons: reasons(bad, (row) => textOf(failureOf(row))),
  };
}

export type LabelFilter = {
  search: string;
  result: string;
  printer: string;
  action: string;
};

export const NO_PRINTER = "none";

const contains = (values: (string | undefined)[], search: string) => {
  const needle = search.trim().toLocaleLowerCase("vi");
  return (
    needle === "" ||
    values.some((value) => value?.toLocaleLowerCase("vi").includes(needle))
  );
};

export function filterAttempts(
  data: LabelReportData,
  { search, result, printer, action }: LabelFilter,
  labels: Map<string, PackingLabelDimension>,
): PackingLabelEvent[] {
  return data.attempts.filter(
    (row) =>
      (result === "" || row.result === result) &&
      (printer === "" || (row.printerId || NO_PRINTER) === printer) &&
      (action === "" || row.action === action) &&
      contains(
        [
          row.labelCode,
          row.outboundNo,
          row.recipient,
          row.printerName,
          row.actorName,
          labels.get(row.labelId)?.skuSummary,
        ],
        search,
      ),
  );
}

/** Nhãn khớp bộ lọc: có ít nhất một lượt in khớp kết quả, máy và loại lượt. */
export function filterLabels(
  data: LabelReportData,
  filter: LabelFilter,
  matched: PackingLabelEvent[],
): LabelRow[] {
  if (filter.result || filter.printer || filter.action) {
    const ids = new Set(matched.map((row) => row.labelId));
    return data.labels.filter((row) => ids.has(row.labelId));
  }
  return data.labels.filter(({ label, latest }) =>
    contains(
      [
        label.labelCode,
        label.outboundNo,
        label.recipient,
        label.skuSummary,
        latest?.printerName,
        latest?.actorName,
      ],
      filter.search,
    ),
  );
}

/** "A x1, B x2" thành mã đầu và số mã còn lại; số lượng 1 không cần hiện. */
export function skuHead(summary: string): { first: string; more: number } {
  const parts = summary
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  return {
    first: (parts[0] ?? "").replace(/ x1$/u, "").replace(/ x(\d+)$/u, " ×$1"),
    more: Math.max(0, parts.length - 1),
  };
}
