import { describe, expect, it } from "vitest";
import type {
  FlowDocument,
  InventoryFlowSnapshot,
  LedgerMovement,
} from "@/modules/reports/inventory-flow/inventory-flow-api";
import { bucketsOf } from "@/modules/reports/kit/report-scale";
import {
  buildOutboundReport,
  matchLinesOf,
  matchSummary,
  missingOriginals,
} from "./outbound-report-model";

const movement = (
  type: string,
  documentNo: string,
  sku: string,
  quantity: number,
  day: string,
  original = "",
) =>
  ({
    movement_id: `${documentNo}-${sku}`,
    posted_at: `${day}T09:00:00+07:00`,
    movement_type: type,
    sku_code: sku,
    qty_delta: quantity,
    source_document_no: documentNo,
    reversal_of_movement_id: original,
  }) as LedgerMovement;

const document = (
  no: string,
  status: string,
  counterpart: string,
  lines: [string, number, number, number][] = [],
  extra: Partial<FlowDocument> = {},
) =>
  ({
    id: no,
    doc_type: "OUTBOUND",
    document_no: no,
    status,
    warehouse_code: "KHO-HN",
    counterpart,
    created_by_name: "Thủ kho 1",
    posted_at: status === "POSTED" ? "2026-12-20T09:00:00+07:00" : "",
    document_date: "2026-12-20",
    drillKey: no,
    reportLines: lines.map(([sku, expected, scanned, posted]) => ({
      id: `${no}-${sku}`,
      sku,
      name: "",
      expected,
      scanned,
      posted,
    })),
    ...extra,
  }) as FlowDocument;

const snapshot = (
  ledger: LedgerMovement[],
  documents: FlowDocument[],
  rows: Partial<InventoryFlowSnapshot["rows"][number]>[] = [],
) => ({ rows, ledger, documents, daily: [] }) as never as InventoryFlowSnapshot;

const reversal = (no: string, original: string) =>
  document(no, "POSTED", original, [], { doc_type: "REVERSAL" });

const current = snapshot(
  [
    movement("RECEIPT", "IN-1", "A", 500, "2026-12-20"),
    movement("ISSUE", "OUT-1", "A", -100, "2026-12-20"),
    movement("ISSUE", "OUT-1", "B", -50, "2026-12-20"),
    movement("ISSUE", "OUT-2", "A", -30, "2026-12-22"),
    movement("COMPONENT_ISSUE", "", "LK", -4, "2026-12-21"),
    // Đảo phiếu nhập (âm) và hoàn linh kiện bảo hành không thuộc màn này.
    movement("REVERSAL", "REV-1", "A", -10, "2026-12-22", "IN-1-A"),
    movement("REVERSAL", "REV-2", "LK", 1, "2026-12-22", "-LK"),
    movement("REVERSAL", "REV-3", "B", 5, "2026-12-22", "OUT-1-B"),
    // Phiếu gốc của kỳ trước: không có giao dịch gốc lẫn phiếu gốc trong kỳ.
    movement("REVERSAL", "REV-4", "C", 7, "2026-12-22", "OUT-0-C"),
    movement("REVERSAL", "REV-5", "LK", 2, "2026-12-22", "xa"),
  ],
  [
    document("OUT-1", "POSTED", "Đại lý 1", [
      ["A", 100, 100, 100],
      ["B", 60, 50, 50],
    ]),
    document("OUT-2", "POSTED", "Đại lý 2", [["A", 30, 30, 30]], {
      document_date: "2026-12-10",
      posted_at: "2026-12-22T09:00:00+07:00",
      created_by_name: "Thủ kho 2",
    }),
    document("OUT-3", "SCANNING", "Đại lý 1", [["A", 40, 25, 0]], {
      document_date: "2026-12-22",
    }),
    document("OUT-4", "DRAFT", "Đại lý 3", [["B", 20, 0, 0]]),
    document("OUT-5", "CANCELLED", "Đại lý 3", [["B", 900, 0, 0]]),
    reversal("REV-3", "OUT-1"),
    reversal("REV-4", "OUT-0"),
    reversal("REV-5", "WC-1"),
  ],
  [
    { sku_code: "B", sku_name: "Máy B", issue_reversal: 5 },
    { sku_code: "C", sku_name: "Máy C", issue_reversal: 7 },
    { sku_code: "LK", sku_name: "Pin", component_issue_reversal: 3 },
  ],
);

const matchRows = matchLinesOf({
  rows: [
    {
      id: "1",
      row_no: 1,
      source_request_no: "TOA-1",
      sku_code: "A",
      required_qty: 100,
      scanned_qty: 100,
      is_fully_matched: true,
      validation_status: "VALID",
      outbound_no: "OUT-1",
      outbound_status: "POSTED",
    },
    {
      id: "2",
      row_no: 1,
      source_request_no: "TOA-3",
      required_qty: 40,
      scanned_qty: 25,
      validation_status: "VALID",
      outbound_no: "OUT-3",
      outbound_status: "SCANNING",
    },
    {
      id: "3",
      row_no: 1,
      source_request_no: "TOA-9",
      required_qty: 12,
      validation_status: "VALID",
      uploaded_at: "2026-12-21T08:00:00+07:00",
      source_file_name: "toa.xlsx",
    },
    {
      id: "4",
      row_no: 2,
      source_request_no: "TOA-9",
      validation_status: "ERROR",
      error_code: "SKU_NOT_FOUND",
    },
    // Toa hủy và tệp chưa đọc xong không phải việc còn dở.
    {
      id: "5",
      row_no: 1,
      source_request_no: "TOA-5",
      validation_status: "VALID",
      outbound_no: "OUT-5",
      outbound_status: "CANCELLED",
    },
    { id: "6", row_no: null, validation_status: "PENDING" },
  ],
});

const period = { from: "2026-12-20", to: "2026-12-22" };
const data = buildOutboundReport({
  current,
  previous: snapshot(
    [movement("ISSUE", "OUT-0", "C", -120, "2026-12-17")],
    [document("OUT-0", "POSTED", "Đại lý 4")],
  ),
  buckets: bucketsOf(period).buckets,
  previousBuckets: bucketsOf({ from: "2026-12-17", to: "2026-12-19" }).buckets,
  requestNos: new Map([
    ["OUT-1", "TOA-1"],
    ["OUT-3", "TOA-3"],
  ]),
  recipients: new Map([["OUT-0", "Đại lý 4"]]),
  matches: matchRows,
});

const total = (values: number[]) =>
  values.reduce((value, item) => value + item, 0);

describe("số liệu Báo cáo xuất kho", () => {
  it("chỉ tính hàng xuất bán và hoàn trả của phiếu xuất", () => {
    expect(data.totals).toMatchObject({
      posted: 180,
      postedDocuments: 2,
      returned: 12,
      returnDocuments: 2,
      net: 168,
      previousPosted: 120,
    });
    expect(data.returnedSkus).toEqual([
      { key: "C", quantity: 7 },
      { key: "B", quantity: 5 },
    ]);
  });

  it("các phần của dòng chảy cộng lại đúng bằng hàng toa yêu cầu", () => {
    const { totals } = data;
    expect(totals).toMatchObject({
      required: 250,
      requests: 4,
      openScanned: 25,
      unscanned: 35,
      short: 10,
      scanned: 205,
      openExpected: 60,
      openDocuments: 2,
    });
    expect(
      totals.posted + totals.openScanned + totals.unscanned + totals.short,
    ).toBe(totals.required);
  });

  it("mọi biểu đồ và bảng cộng lại bằng con số trên thẻ", () => {
    const { totals } = data;
    expect(total(data.posted)).toBe(totals.posted);
    expect(total(data.required)).toBe(totals.required);
    expect(total(data.previousPosted)).toBe(totals.previousPosted);
    expect(total(data.recipientRows.map((row) => row.total))).toBe(
      totals.posted,
    );
    expect(total(data.recipientRows.flatMap((row) => row.cells))).toBe(
      totals.posted,
    );
    expect(total(data.recipients.map((row) => row.net))).toBe(totals.net);
    expect(total(data.skus.map((row) => row.posted))).toBe(totals.posted);
    expect(total(data.creators.map((row) => row.posted))).toBe(totals.posted);
  });

  it("phiếu lập trước kỳ nhưng ghi sổ trong kỳ nằm ở ngày ghi sổ", () => {
    expect(
      data.list.find((row) => row.document.document_no === "OUT-2")?.day,
    ).toBe("2026-12-22");
    expect(data.required).toEqual([180, 0, 70]);
  });

  it("hàng hoàn trả tính cho người nhận của phiếu gốc, kể cả phiếu kỳ trước", () => {
    expect(missingOriginals(current)).toEqual(["OUT-0"]);
    expect(data.recipients.find((row) => row.key === "Đại lý 1")).toMatchObject(
      { posted: 150, returned: 5, net: 145 },
    );
    expect(data.recipients.find((row) => row.key === "Đại lý 4")).toMatchObject(
      { documents: 0, posted: 0, net: -7 },
    );
  });

  it("toa đang dở gồm phiếu chưa ghi sổ và toa chưa có phiếu", () => {
    expect(
      data.openRequests.map(({ requestNo, expected, scanned, documentId }) => [
        requestNo,
        expected,
        scanned,
        documentId,
      ]),
    ).toEqual([
      ["TOA-3", 40, 25, "OUT-3"],
      ["OUT-4", 20, 0, "OUT-4"],
      ["TOA-9", 12, 0, ""],
    ]);
  });
});

describe("đối chiếu toa Excel", () => {
  it("bỏ toa hủy và tệp chưa đọc, mỗi dòng còn lại đúng một nhóm", () => {
    const summary = matchSummary(matchRows);
    expect(summary).toMatchObject({
      total: 4,
      matched: 1,
      scanning: 1,
      waiting: 1,
      error: 1,
    });
    expect(
      summary.matched + summary.scanning + summary.waiting + summary.error,
    ).toBe(summary.total);
    expect(summary.errors[0].message).toBe("SKU_NOT_FOUND");
  });

  it("chưa có dữ liệu thì trả danh sách rỗng", () => {
    expect(matchLinesOf(undefined)).toEqual([]);
  });
});
