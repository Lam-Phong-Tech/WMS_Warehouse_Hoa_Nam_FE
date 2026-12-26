import { describe, expect, it } from "vitest";
import type {
  FlowDocument,
  InventoryFlowSnapshot,
  LedgerMovement,
} from "@/modules/reports/inventory-flow/inventory-flow-api";
import { bucketsOf } from "@/modules/reports/kit/report-scale";
import { buildInboundReport, supplierMatrix } from "./inbound-report-model";

const movement = (
  type: string,
  documentNo: string,
  sku: string,
  quantity: number,
  day: string,
) =>
  ({
    movement_id: `${documentNo}-${sku}`,
    posted_at: `${day}T09:00:00+07:00`,
    movement_type: type,
    sku_code: sku,
    qty_delta: quantity,
    source_document_no: documentNo,
  }) as LedgerMovement;

const document = (
  no: string,
  status: string,
  counterpart: string,
  extra: Partial<FlowDocument> = {},
) =>
  ({
    id: no,
    doc_type: "INBOUND",
    document_no: no,
    status,
    warehouse_code: "KHO-HN",
    counterpart,
    created_by_name: "Thủ kho 1",
    posted_at: "2026-12-20T09:00:00+07:00",
    document_date: "2026-12-20",
    drillKey: no,
    reportLines: [],
    ...extra,
  }) as FlowDocument;

const snapshot = (
  ledger: LedgerMovement[],
  documents: FlowDocument[],
): InventoryFlowSnapshot =>
  ({ rows: [], ledger, documents, daily: [] }) as never;

const period = { from: "2026-12-20", to: "2026-12-22" };
const earlier = { from: "2026-12-17", to: "2026-12-19" };

const data = buildInboundReport({
  current: snapshot(
    [
      movement("RECEIPT", "IN-1", "A", 100, "2026-12-20"),
      movement("RECEIPT", "IN-1", "B", 50, "2026-12-20"),
      movement("RECEIPT", "IN-2", "A", 30, "2026-12-22"),
      movement("ISSUE", "OUT-1", "A", -40, "2026-12-21"),
      // Đảo phiếu nhập trừ tồn; đảo phiếu xuất cộng tồn và không thuộc màn này.
      movement("REVERSAL", "REV-1", "A", -10, "2026-12-22"),
      movement("REVERSAL", "REV-2", "A", 5, "2026-12-22"),
    ],
    [
      document("IN-1", "POSTED", "NCC 1"),
      document("IN-2", "POSTED", "NCC 2", { created_by_name: "Thủ kho 2" }),
      document("IN-3", "SCANNING", "NCC 1", {
        reportLines: [
          { sku: "A", name: "", expected: 20, scanned: 8, posted: 0 },
        ] as never,
      }),
      document("REV-1", "POSTED", "IN-1", {
        doc_type: "REVERSAL",
        created_by_name: "Quản lý kho",
      }),
    ],
  ),
  previous: snapshot(
    [movement("RECEIPT", "IN-0", "A", 120, "2026-12-17")],
    [document("IN-0", "POSTED", "NCC 1")],
  ),
  buckets: bucketsOf(period).buckets,
  previousBuckets: bucketsOf(earlier).buckets,
});

describe("số liệu Báo cáo nhập kho", () => {
  it("chỉ tính giao dịch nhập và trừ đúng hàng đảo của phiếu nhập", () => {
    expect(data.totals).toMatchObject({
      posted: 180,
      previousPosted: 120,
      reversed: 10,
      reversalDocuments: 1,
      net: 170,
      postedDocuments: 2,
      skus: 2,
      openQuantity: 20,
      openScanned: 8,
    });
  });

  it("mọi bảng tổng hợp cộng lại bằng nhau", () => {
    const totalOf = (rows: { posted: number }[]) =>
      rows.reduce((value, row) => value + row.posted, 0);
    expect(totalOf(data.days)).toBe(180);
    expect(totalOf(data.suppliers)).toBe(180);
    expect(totalOf(data.creators)).toBe(180);
    expect(totalOf(data.skus)).toBe(180);
    const netOf = (rows: { net: number }[]) =>
      rows.reduce((value, row) => value + row.net, 0);
    expect(netOf(data.suppliers)).toBe(170);
    expect(netOf(data.creators)).toBe(170);
    expect(netOf(data.skus)).toBe(170);
  });

  it("đảo hàng tính cho nhà cung cấp và người tạo của phiếu gốc", () => {
    expect(data.suppliers.find((row) => row.key === "NCC 1")?.net).toBe(140);
    expect(data.creators.find((row) => row.key === "Thủ kho 1")?.net).toBe(140);
    expect(data.reversals).toMatchObject([
      { documentNo: "REV-1", originalNo: "IN-1", supplier: "NCC 1", sku: "A" },
    ]);
  });

  it("đảo phiếu của kỳ trước vẫn nằm trong bảng, dù kỳ này không nhập từ đó", () => {
    const only = buildInboundReport({
      current: snapshot(
        [
          movement("RECEIPT", "IN-1", "A", 100, "2026-12-20"),
          movement("REVERSAL", "REV-9", "Z", -7, "2026-12-21"),
        ],
        [document("IN-1", "POSTED", "NCC 1")],
      ),
      previous: snapshot([], []),
      buckets: bucketsOf(period).buckets,
      previousBuckets: bucketsOf(earlier).buckets,
    });
    const net = (rows: { net: number }[]) =>
      rows.reduce((value, row) => value + row.net, 0);
    expect(only.totals.net).toBe(93);
    expect(net(only.suppliers)).toBe(93);
    expect(net(only.skus)).toBe(93);
    // Dòng chỉ có hàng đảo không phải là một mã đã nhập.
    expect(only.totals.skus).toBe(1);
  });

  it("bảng nhà cung cấp × mã hàng gộp phần dư vào Mã khác", () => {
    const matrix = supplierMatrix(data, 1);
    expect(matrix.heads).toEqual(["A"]);
    expect(matrix.rest).toBe(true);
    expect(matrix.totals).toEqual([130]);
    expect(matrix.otherTotal).toBe(50);
    expect(matrix.rows.map((row) => row.total)).toEqual([150, 30]);
  });
});
