import { describe, expect, it } from "vitest";
import type {
  PackingLabelDimension,
  PackingLabelEvent,
} from "@/modules/reports/packing-label/packing-label-api";
import { bucketsOf, sum } from "@/modules/reports/kit/report-scale";
import {
  buildLabelReport,
  failureOf,
  filterAttempts,
  filterLabels,
  NO_PRINTER,
  printerName,
  skuHead,
} from "./label-report-model";

const label = (
  labelCode: string,
  extra: Partial<PackingLabelDimension> = {},
): PackingLabelDimension => ({
  labelCode,
  outboundNo: `OUT-${labelCode}`,
  outboundDate: "2026-12-20",
  recipient: "Đại lý An Phát",
  status: "PRINTED",
  createdAt: "2026-12-20T07:00:00+07:00",
  itemCount: 1,
  skuCount: 1,
  skuSummary: "DCZC02-26 x1",
  applied: true,
  ...extra,
});

let nextId = 0;
const attempt = (extra: Partial<PackingLabelEvent>): PackingLabelEvent => ({
  eventId: `ev-${++nextId}`,
  labelId: "a",
  labelCode: "NDG-A",
  outboundNo: "OUT-NDG-A",
  outboundDate: "2026-12-20",
  recipient: "Đại lý An Phát",
  action: "PRINT",
  result: "PRINTED",
  attemptedAt: "2026-12-20T08:00:00+07:00",
  attemptNo: 1,
  printerId: "pr-1",
  printerName: "PRN-01 · Máy in 1",
  actorId: "u-1",
  actorName: "Thủ kho 1",
  errorCode: "",
  reasonCode: "",
  reasonNote: "",
  auditComplete: true,
  auditMissing: [],
  ...extra,
});

const period = { from: "2026-12-20", to: "2026-12-22" };
const labels = new Map([
  ["a", label("NDG-A")],
  ["b", label("NDG-B", { skuSummary: "DCJZ1240 x1, PIN-20V x2" })],
  ["c", label("NDG-C", { status: "READY_TO_PRINT" })],
]);
const events = [
  attempt({}),
  attempt({
    action: "REPRINT",
    attemptNo: 2,
    attemptedAt: "2026-12-21T08:00:00+07:00",
    reasonCode: "Nhãn rách, mờ",
  }),
  attempt({
    action: "REPRINT",
    result: "PRINT_FAILED",
    attemptNo: 3,
    attemptedAt: "2026-12-22T08:00:00+07:00",
    reasonCode: "nhãn rách, mờ",
    errorCode: "PAPER_JAM",
    printerId: "pr-2",
    printerName: "PRN-02 · Máy in 2",
  }),
  attempt({
    labelId: "b",
    labelCode: "NDG-B",
    outboundNo: "OUT-NDG-B",
    result: "PRINT_FAILED",
    errorCode: "PAPER_JAM",
    printerId: "",
    printerName: "",
  }),
  attempt({
    labelId: "b",
    labelCode: "NDG-B",
    outboundNo: "OUT-NDG-B",
    result: "PENDING_PRINT",
    attemptNo: 2,
    attemptedAt: "2026-12-21T09:00:00+07:00",
    printerId: "pr-2",
    printerName: "PRN-02 · Máy in 2",
  }),
  // Nhãn tạo trong kỳ nhưng in sau kỳ.
  attempt({ attemptNo: 4, attemptedAt: "2026-12-25T08:00:00+07:00" }),
];
const data = buildLabelReport({
  events,
  labels,
  period,
  buckets: bucketsOf(period).buckets,
  textOf: (value) => value,
});
const none = { search: "", result: "", printer: "", action: "" };

describe("buildLabelReport", () => {
  it("chỉ tính lượt in trong kỳ và nói rõ số lượt nằm ngoài kỳ", () => {
    expect(data.attempts).toHaveLength(5);
    expect(data.outside).toBe(1);
  });

  it("đếm nhãn đã in một lần, dù in lại nhiều lượt", () => {
    expect(data.totals).toEqual({
      labels: 1,
      printed: 2,
      failed: 2,
      pending: 1,
      reprinted: 2,
      reprintedOk: 1,
    });
  });

  it("thẻ, biểu đồ ngày, biểu đồ máy và bảng cùng ra một tổng", () => {
    const { totals, printers } = data;
    expect(sum(data.printedByBucket)).toBe(totals.printed);
    expect(sum(data.failedByBucket)).toBe(totals.failed);
    expect(sum(printers.map((row) => row.printed))).toBe(totals.printed);
    expect(sum(printers.map((row) => row.failed))).toBe(totals.failed);
    expect(sum(printers.map((row) => row.pending))).toBe(totals.pending);
    expect(sum(data.reprintReasons.map((row) => row.count))).toBe(
      totals.reprinted,
    );
    expect(sum(data.failureReasons.map((row) => row.count))).toBe(
      totals.failed,
    );
    expect(sum(data.labels.map((row) => row.printed))).toBe(totals.printed);
    expect(totals.printed + totals.failed + totals.pending).toBe(
      data.attempts.length,
    );
  });

  it("gộp lý do không phân biệt chữ hoa và không lấy lý do in lại làm lỗi", () => {
    expect(data.reprintReasons).toHaveLength(1);
    expect(data.failureReasons).toEqual([{ text: "PAPER_JAM", count: 2 }]);
    expect(
      failureOf(attempt({ action: "REPRINT", reasonCode: "Nhãn rách" })),
    ).toBe("");
    expect(failureOf(attempt({ reasonCode: "Hết giấy" }))).toBe("Hết giấy");
  });

  it("giữ nhãn chưa in lần nào và lấy lượt mới nhất của mỗi nhãn", () => {
    const byId = new Map(data.labels.map((row) => [row.labelId, row]));
    expect(byId.get("c")).toMatchObject({ printed: 0, latest: null });
    expect(byId.get("a")?.latest?.attemptNo).toBe(3);
    expect(byId.get("b")?.latest?.result).toBe("PENDING_PRINT");
  });
});

describe("bộ lọc nhãn đóng gói", () => {
  const apply = (extra: Partial<typeof none>) => {
    const filter = { ...none, ...extra };
    const attempts = filterAttempts(data, filter, labels);
    return {
      attempts: attempts.length,
      labels: filterLabels(data, filter, attempts)
        .map((row) => row.labelId)
        .sort(),
    };
  };

  it("lọc theo kết quả, máy in, loại lượt", () => {
    expect(apply({})).toEqual({ attempts: 5, labels: ["a", "b", "c"] });
    expect(apply({ result: "PRINT_FAILED" })).toEqual({
      attempts: 2,
      labels: ["a", "b"],
    });
    expect(apply({ printer: NO_PRINTER })).toEqual({
      attempts: 1,
      labels: ["b"],
    });
    expect(apply({ action: "REPRINT" })).toEqual({
      attempts: 2,
      labels: ["a"],
    });
  });

  it("điều kiện phải đúng trên cùng một lượt in", () => {
    expect(apply({ action: "REPRINT", printer: "pr-1" })).toEqual({
      attempts: 1,
      labels: ["a"],
    });
    expect(apply({ result: "PRINTED", printer: "pr-2" })).toEqual({
      attempts: 0,
      labels: [],
    });
  });

  it("tìm theo mã nhãn, phiếu xuất, mã hàng; thấy cả nhãn chưa in", () => {
    expect(apply({ search: "ndg-c" })).toEqual({ attempts: 0, labels: ["c"] });
    expect(apply({ search: "OUT-NDG-B" }).labels).toEqual(["b"]);
    expect(apply({ search: "pin-20v" })).toEqual({
      attempts: 2,
      labels: ["b"],
    });
  });
});

describe("chữ hiển thị", () => {
  it("tách mã và tên máy in", () => {
    expect(printerName("PRN-01 · Máy in 1")).toEqual({
      name: "Máy in 1",
      code: "PRN-01",
    });
    expect(printerName("Máy in kho")).toEqual({ name: "Máy in kho", code: "" });
    expect(printerName("")).toEqual({ name: "", code: "" });
  });

  it("rút gọn danh sách mã hàng", () => {
    expect(skuHead("A x1, B x2")).toEqual({ first: "A", more: 1 });
    expect(skuHead("A x3")).toEqual({ first: "A ×3", more: 0 });
    expect(skuHead("")).toEqual({ first: "", more: 0 });
  });
});
