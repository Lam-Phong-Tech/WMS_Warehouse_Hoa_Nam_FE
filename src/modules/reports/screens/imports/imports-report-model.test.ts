import { describe, expect, it } from "vitest";
import { bucketsOf, sum } from "@/modules/reports/kit/report-scale";
import {
  buildImportRuns,
  buildImportsReport,
  filterRuns,
  misaStates,
  outcomeOf,
  requestLines,
} from "./imports-report-model";

const period = { from: "2026-12-20", to: "2026-12-26" };
const { buckets } = bucketsOf(period);

const sku = (
  id: string,
  at: string,
  [total, valid, duplicate, invalid]: number[],
  status = "COMMITTED",
  mode = "COMMIT",
) => ({
  import_report_id: id,
  file_name: `${id}.xlsx`,
  mode,
  status,
  created_at: `${at}:00+07:00`,
  total_rows: total,
  valid_rows: valid,
  error_rows: duplicate + invalid,
  row_counts: { valid, duplicate, invalid },
  actor_id: "u1",
});

const SKU_REPORTS = [
  sku("a", "2026-12-25T16:20", [126, 118, 3, 5]),
  sku("b", "2026-12-22T09:40", [126, 110, 3, 13], "REJECTED", "DRY_RUN"),
  sku("cu", "2026-11-02T09:40", [50, 50, 0, 0]),
  sku("trong", "2026-12-25T17:00", [0, 0, 0, 0], "FAILED"),
];

const REQUESTS = {
  batches: [
    {
      id: "1",
      import_no: "IMP-1",
      source_file_name: "toa_1.xlsx",
      status: "REJECTED",
      total_rows: 3,
      valid_rows: 0,
      error_rows: 3,
      uploaded_at: "2026-12-26 10:42:00",
      uploaded_by_name: "Quản lý kho",
    },
    {
      id: "2",
      import_no: "IMP-2",
      source_file_name: "toa_2.xlsx",
      status: "UPLOADED",
      total_rows: 2,
      valid_rows: 0,
      error_rows: 0,
      uploaded_at: "2026-12-26 11:00:00",
    },
  ],
  rows: [
    {
      import_no: "IMP-1",
      row_no: 2,
      validation_status: "ERROR",
      error_code: "SKU_NOT_FOUND",
    },
    {
      import_no: "IMP-1",
      row_no: 1,
      validation_status: "ERROR",
      error_code: "SKU_NOT_FOUND",
    },
    {
      import_no: "IMP-1",
      row_no: 3,
      validation_status: "ERROR",
      error_code: "QTY_INVALID",
    },
    { import_no: "IMP-2", row_no: 1, validation_status: "PENDING" },
    { import_no: "IMP-2", row_no: 2, validation_status: "PENDING" },
  ],
};

const runs = buildImportRuns({
  period,
  skuReports: SKU_REPORTS,
  requests: REQUESTS,
  actorName: () => "Quản lý SKU",
});
const report = buildImportsReport(runs, buckets);

describe("lần nhập dữ liệu", () => {
  it("cắt đúng kỳ, xếp mới nhất trước và giữ tên tệp của toa", () => {
    expect(runs.map((run) => run.file)).toEqual([
      "toa_2.xlsx",
      "toa_1.xlsx",
      "trong.xlsx",
      "a.xlsx",
      "b.xlsx",
    ]);
  });

  it("phân biệt có dòng lỗi, không ghi được và đang xử lý", () => {
    expect(runs.map((run) => run.outcome)).toEqual([
      "pending",
      "failed",
      "blocked",
      "failed",
      "failed",
    ]);
    expect(outcomeOf({ status: "COMMITTED", failed: 0, duplicate: 2 })).toBe(
      "duplicate",
    );
    expect(outcomeOf({ status: "CONSUMED", failed: 0, duplicate: 0 })).toBe(
      "ok",
    );
  });

  it("thẻ, biểu đồ theo ngày và bảng theo nguồn cùng một tổng", () => {
    const { totals, days, sources } = report;
    expect(totals.total).toBe(126 + 126 + 3 + 2);
    expect(
      totals.valid + totals.duplicate + totals.failed + totals.unchecked,
    ).toBe(totals.total);
    for (const key of ["total", "valid", "duplicate", "failed"] as const) {
      expect(sum(days.map((day) => day[key]))).toBe(totals[key]);
      expect(sum(sources.map((source) => source[key]))).toBe(totals[key]);
    }
    expect(totals.ok + totals.issues + totals.pending).toBe(totals.runs);
    expect(sum(days.map((day) => day.runs))).toBe(totals.runs);
    expect(sum(sources.map((source) => source.runs))).toBe(totals.runs);
    expect(totals.filesToFix).toBe(3);
  });

  it("ô bảng tình trạng lấy kết quả xấu nhất trong ngày", () => {
    const cells = report.sources[0].cells;
    expect(cells[2]).toMatchObject({ outcome: "failed", failed: 13 });
    expect(cells[5]?.runs).toHaveLength(2);
    expect(cells[5]).toMatchObject({ outcome: "failed", failed: 5 });
    expect(cells[0]).toBeNull();
  });

  it("kỳ dài chỉ giữ ngày có lần nhập", () => {
    const month = { from: "2026-12-01", to: "2026-12-26" };
    const long = buildImportsReport(runs, bucketsOf(month).buckets);
    expect(long.trimmed).toBe(true);
    expect(long.columns).toEqual([21, 24, 25]);
    expect(report.columns).toHaveLength(7);
  });

  it("lọc nhật ký theo nguồn, kết quả, chế độ và ngày", () => {
    const none = { source: "", search: "", result: "", mode: "", bucket: "" };
    const files = (filter: Partial<typeof none>) =>
      filterRuns(runs, buckets, { ...none, ...filter }).map((run) => run.file);
    expect(files({ source: "request" })).toEqual(["toa_2.xlsx", "toa_1.xlsx"]);
    expect(files({ result: "duplicate" })).toEqual(["a.xlsx", "b.xlsx"]);
    expect(files({ result: "blocked" })).toEqual(["trong.xlsx"]);
    expect(files({ mode: "DRY_RUN" })).toEqual(["b.xlsx"]);
    expect(files({ bucket: "2026-12-25" })).toEqual(["trong.xlsx", "a.xlsx"]);
    expect(files({ search: "imp-1" })).toEqual(["toa_1.xlsx"]);
  });

  it("dòng của toa: dòng cần sửa đứng trước, đúng thứ tự trong tệp", () => {
    expect(
      requestLines(runs[1]).map(({ row, outcome }) => [row, outcome]),
    ).toEqual([
      ["1", "failed"],
      ["2", "failed"],
      ["3", "failed"],
    ]);
  });

  it("nguồn thiếu quyền không góp số nào", () => {
    const only = buildImportRuns({
      period,
      requests: REQUESTS,
      actorName: () => "",
    });
    expect(only.every((run) => run.source === "request")).toBe(true);
  });

  it("chỉ kèm tên kết nối MISA khi có nhiều kết nối", () => {
    const one = {
      key: "k1",
      name: "MISA 1",
      last_success_at: null,
      last_failed: false,
    };
    expect(misaStates("units", [one])[0].connection).toBe("");
    expect(
      misaStates("units", [one, { ...one, key: "k2" }])[0].connection,
    ).toBe("MISA 1");
  });
});
