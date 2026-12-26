/**
 * Phép tính của màn Báo cáo nhập dữ liệu. Hai nguồn có lịch sử ở máy chủ (danh
 * mục SKU và toa yêu cầu xuất) được đưa về cùng một dạng `ImportRun`; thẻ, biểu
 * đồ, bảng tình trạng và nhật ký đều cộng từ danh sách này.
 */
import {
  dayKey,
  listOf,
  text,
  type Raw,
} from "@/modules/reports/operations/report-format";
import {
  bucketIndex,
  sum,
  type Bucket,
  type Period,
} from "@/modules/reports/kit/report-scale";
import type { Tone } from "@/modules/reports/kit/report-values";
import {
  buildImportBatches,
  buildMatchBatches,
  isDuplicateCode,
  type ImportMatchBatch,
} from "@/modules/reports/import-match/import-match-model";

/** Nguồn đọc được từng lần nhập từ máy chủ. */
export type HistorySource = "sku" | "request";
/** Nguồn máy chủ chưa lưu lịch sử. */
export const SOURCES_WITHOUT_HISTORY = [
  "receiptLines",
  "serialIn",
  "serialOut",
  "pv",
] as const;

export type Outcome = "ok" | "duplicate" | "failed" | "blocked" | "pending";

export type ImportRun = {
  key: string;
  source: HistorySource;
  at: string;
  day: string;
  file: string;
  /** Mã đối soát của toa; danh mục SKU không có. */
  code: string;
  mode: string;
  total: number;
  valid: number;
  duplicate: number;
  failed: number;
  /** Dòng máy chủ chưa kết luận, ví dụ toa còn đang kiểm. */
  unchecked: number;
  actor: string;
  outcome: Outcome;
  batch: ImportMatchBatch;
};

const BLOCKED = new Set(["FAILED", "REJECTED", "INVALID"]);
const PENDING = new Set(["PROCESSING", "PENDING", "UPLOADED"]);

/** Có dòng lỗi thì nói số dòng; không có mà vẫn bị từ chối là không ghi được. */
export function outcomeOf(batch: {
  status: string;
  failed: number;
  duplicate: number;
}): Outcome {
  const status = batch.status.toUpperCase();
  if (batch.failed > 0) return "failed";
  if (batch.duplicate > 0) return "duplicate";
  if (BLOCKED.has(status)) return "blocked";
  return PENDING.has(status) ? "pending" : "ok";
}

export const OUTCOME_TONE: Record<Outcome, Tone> = {
  ok: "ok",
  duplicate: "warn",
  failed: "bad",
  blocked: "bad",
  pending: "idle",
};

export const hasIssue = (run: ImportRun) =>
  run.outcome !== "ok" && run.outcome !== "pending";

function toRun(
  source: HistorySource,
  batch: ImportMatchBatch,
  file: string,
): ImportRun {
  const known = batch.success + batch.duplicate + batch.failed;
  const total = Math.max(batch.total, known);
  return {
    key: `${source}:${batch.id}`,
    source,
    at: batch.at,
    day: dayKey(batch.at),
    file,
    code: source === "request" ? batch.batchNo : "",
    mode: batch.importDetails?.mode ?? "",
    total,
    valid: batch.success,
    duplicate: batch.duplicate,
    failed: batch.failed,
    unchecked: total - known,
    actor: batch.actor,
    outcome: outcomeOf(batch),
    batch,
  };
}

export function buildImportRuns({
  period,
  skuReports,
  requests,
  actorName,
}: {
  period: Period;
  /** Bỏ trống khi người dùng không được xem hoặc nguồn không tải được. */
  skuReports?: Raw[];
  requests?: Raw;
  actorName: (id: string) => string;
}): ImportRun[] {
  // `buildMatchBatches` không giữ tên tệp nên lấy lại từ dữ liệu gốc.
  const fileOf = new Map(
    listOf(requests?.batches).map((batch) => [
      text(batch.import_no, ""),
      text(batch.source_file_name, ""),
    ]),
  );
  const runs = [
    ...buildImportBatches(skuReports ?? [], actorName).map((batch) =>
      toRun("sku", batch, batch.sourceFile),
    ),
    ...buildMatchBatches(requests).map((batch) =>
      toRun("request", batch, fileOf.get(batch.batchNo) ?? ""),
    ),
  ];
  // Danh mục SKU trả toàn bộ lịch sử nên phải cắt kỳ ở đây.
  return runs
    .filter((run) => run.day >= period.from && run.day <= period.to)
    .sort((a, b) => b.at.localeCompare(a.at));
}

const count = (runs: ImportRun[], outcome: Outcome) =>
  runs.filter((run) => run.outcome === outcome).length;

export type StatusCell = {
  runs: ImportRun[];
  /** Kết quả xấu nhất trong ô. */
  outcome: Outcome;
  failed: number;
  duplicate: number;
};

/** Từ bao nhiêu cột thời gian trở lên thì chỉ giữ cột có lần nhập. */
const WIDE = 14;

function cellOf(runs: ImportRun[]): StatusCell | null {
  if (runs.length === 0) return null;
  const order: Outcome[] = ["failed", "blocked", "duplicate", "pending", "ok"];
  return {
    runs,
    outcome: order.find((outcome) => count(runs, outcome) > 0) ?? "ok",
    failed: sum(runs.map((run) => run.failed)),
    duplicate: sum(runs.map((run) => run.duplicate)),
  };
}

const rowsOf = (runs: ImportRun[]) => ({
  total: sum(runs.map((run) => run.total)),
  valid: sum(runs.map((run) => run.valid)),
  duplicate: sum(runs.map((run) => run.duplicate)),
  failed: sum(runs.map((run) => run.failed)),
  unchecked: sum(runs.map((run) => run.unchecked)),
});

export function buildImportsReport(runs: ImportRun[], buckets: Bucket[]) {
  const byBucket = buckets.map(() => [] as ImportRun[]);
  for (const run of runs) byBucket[bucketIndex(buckets, run.day)]?.push(run);
  const totals = {
    runs: runs.length,
    ok: count(runs, "ok"),
    pending: count(runs, "pending"),
    issues: runs.filter(hasIssue).length,
    filesToFix: runs.filter((run) => run.failed > 0).length,
    ...rowsOf(runs),
  };
  const sources = (["sku", "request"] as const).map((source) => {
    const own = runs.filter((run) => run.source === source);
    return {
      source,
      runs: own.length,
      ...rowsOf(own),
      cells: byBucket.map((list) =>
        cellOf(list.filter((run) => run.source === source)),
      ),
    };
  });
  const withRuns = byBucket.flatMap((list, index) =>
    list.length > 0 ? [index] : [],
  );
  const every = buckets.map((_, index) => index);
  const trimmed = buckets.length > WIDE;
  return {
    totals,
    sources,
    days: byBucket.map((list) => ({
      runs: list.length,
      ok: count(list, "ok"),
      pending: count(list, "pending"),
      issues: list.filter(hasIssue).length,
      ...rowsOf(list),
    })),
    /** Cột thời gian của bảng tình trạng; kỳ dài thì bỏ cột trống. */
    columns: !trimmed
      ? every
      : withRuns.length > 0
        ? withRuns
        : every.slice(-7),
    trimmed: trimmed && withRuns.length > 0,
  };
}

export type RunFilter = {
  source: string;
  search: string;
  result: string;
  mode: string;
  /** Khóa của cột thời gian đang chọn. */
  bucket: string;
};

export function filterRuns(
  runs: ImportRun[],
  buckets: Bucket[],
  { source, search, result, mode, bucket }: RunFilter,
): ImportRun[] {
  const needle = search.trim().toLocaleLowerCase("vi");
  const slot = buckets.find((item) => item.key === bucket);
  return runs.filter(
    (run) =>
      (source === "" || run.source === source) &&
      (result === "" ||
        // Một lần nhập có cả dòng lỗi và dòng trùng thì thuộc cả hai nhóm.
        (result === "failed" && run.failed > 0) ||
        (result === "duplicate" && run.duplicate > 0) ||
        run.outcome === result) &&
      // Toa không có chế độ thử: tải lên là ghi thật.
      (mode === "" || (run.mode === "DRY_RUN") === (mode === "DRY_RUN")) &&
      (!slot || (run.day >= slot.from && run.day <= slot.to)) &&
      (needle === "" ||
        [run.file, run.code, run.actor].some((value) =>
          value.toLocaleLowerCase("vi").includes(needle),
        )),
  );
}

export type RequestLine = {
  key: string;
  row: string;
  sku: string;
  request: string;
  outcome: Outcome;
  code: string;
  message: string;
};

function lineOutcome(status: string, code: string): Outcome {
  if (status === "VALID") return "ok";
  if (code && isDuplicateCode(code)) return "duplicate";
  return status === "ERROR" || status === "INVALID" ? "failed" : "pending";
}

/** Dòng của một lần nhập toa, dòng cần sửa đứng trước. */
export function requestLines(run: ImportRun): RequestLine[] {
  return run.batch.matchLines
    .map((line, index): RequestLine => {
      const code = text(line.error_code, "");
      return {
        key: `${index}`,
        row: text(line.row_no, ""),
        sku: text(line.sku_code, ""),
        request: text(line.source_request_no, ""),
        outcome: lineOutcome(
          text(line.validation_status, "").toUpperCase(),
          code,
        ),
        code,
        message: text(line.error_message, ""),
      };
    })
    .sort(
      (a, b) =>
        Number(a.outcome === "ok") - Number(b.outcome === "ok") ||
        Number(a.row) - Number(b.row),
    );
}

export type MisaCatalog = "products" | "customers" | "units" | "categories";
export type MisaState = {
  key: string;
  catalog: MisaCatalog;
  /** Tên kết nối, chỉ có khi có từ hai kết nối trở lên. */
  connection: string;
  lastSuccess: string;
  failed: boolean;
};

/** Trạng thái đồng bộ gần nhất của từng danh mục và từng kết nối MISA. */
export function misaStates(
  catalog: MisaCatalog,
  connections: {
    key: string;
    name: string;
    last_success_at: string | null;
    last_failed: boolean;
  }[],
): MisaState[] {
  return connections.map((connection) => ({
    key: `${catalog}:${connection.key}`,
    catalog,
    connection: connections.length > 1 ? connection.name : "",
    lastSuccess: connection.last_success_at ?? "",
    failed: connection.last_failed,
  }));
}
