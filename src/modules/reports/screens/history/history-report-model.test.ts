import { describe, expect, it } from "vitest";
import type { IoHistoryRow } from "@/modules/reports/io-history/io-history-api";
import type { MovementTraceRow } from "@/modules/reports/movement-trace/movement-trace-api";
import { bucketsOf, sum } from "@/modules/reports/kit/report-scale";
import {
  actorKey,
  buildHistoryReport,
  filterHistory,
  reversalKind,
  toDrawerRow,
} from "./history-report-model";

const movement = (
  extra: Partial<MovementTraceRow> & { sourceId: string; qtyDelta: number },
): MovementTraceRow => ({
  id: `${extra.sourceId}-${extra.productCode ?? "A"}`,
  occurredAt: "2026-12-20T09:15:00+07:00",
  movementType: "RECEIPT",
  warehouseCode: "KHO-HN",
  productCode: "A",
  productName: "Máy A",
  stockStatus: "AVAILABLE",
  itemId: "",
  containerId: "",
  physicalCode: "",
  sourceType: "STOCK_DOCUMENT",
  sourceNo: extra.sourceId.toUpperCase(),
  actor: "Thủ kho 1",
  originalMovementId: "",
  movementNo: "MV-1",
  originalMovementNo: "",
  correctionChainId: "",
  ...extra,
});

const document = (extra: Partial<IoHistoryRow>): IoHistoryRow => ({
  id: "in-1",
  documentNo: "IN-1",
  type: "INBOUND",
  status: "POSTED",
  createdAt: "2026-12-20",
  postedAt: "2026-12-20T09:15:00+07:00",
  qty: 0,
  actor: "Thủ kho 1",
  department: "",
  party: "NCC Đông Thành",
  movementCount: 1,
  movementNo: "",
  originalDocumentNo: "",
  skuLines: [],
  lines: [],
  ...extra,
});

const { buckets } = bucketsOf({ from: "2026-12-20", to: "2026-12-22" });

const data = buildHistoryReport({
  buckets,
  movements: [
    movement({ sourceId: "open", qtyDelta: 500, movementType: "OPENING" }),
    movement({ sourceId: "in-1", qtyDelta: 100 }),
    movement({ sourceId: "in-1", qtyDelta: 50, productCode: "B" }),
    movement({
      sourceId: "out-1",
      qtyDelta: -70,
      movementType: "ISSUE",
      occurredAt: "2026-12-21T14:00:00+07:00",
      actor: "Nhân viên kho 2",
    }),
    movement({
      sourceId: "rev-1",
      qtyDelta: 8,
      movementType: "REVERSAL",
      occurredAt: "2026-12-22T11:20:00+07:00",
      actor: "",
    }),
    movement({
      sourceId: "wc-1",
      qtyDelta: -2,
      movementType: "COMPONENT_ISSUE",
      occurredAt: "2026-12-22T09:00:00+07:00",
      sourceNo: "",
    }),
  ],
  documents: [
    document({}),
    document({
      id: "out-1",
      documentNo: "OUT-1",
      type: "OUTBOUND",
      party: "Đại lý Bình Minh",
    }),
    document({
      id: "rev-1",
      documentNo: "REV-1",
      type: "REVERSAL",
      party: "Kho chính",
      originalDocumentNo: "OUT-1",
      originalDocumentType: "OUTBOUND",
      actor: "Quản lý kho",
    }),
  ],
  outbound: {
    requestNos: new Map([["OUT-1", "TOA-1"]]),
    recipients: new Map(),
  },
  issues: new Map([
    [
      "wc-1",
      { code: "WC-1", caseId: "bh-1", caseCode: "BH-1", customer: "Khách A" },
    ],
  ]),
});
const find = (code: string) => data.list.find((row) => row.code === code)!;

describe("buildHistoryReport", () => {
  it("cộng biểu đồ, danh sách và từng loại ra cùng một số", () => {
    expect(data.goodsIn).toEqual([150, 0, 8]);
    expect(data.goodsOut).toEqual([0, 70, 2]);
    expect(sum(data.goodsIn) - sum(data.goodsOut)).toBe(
      sum(data.list.map((row) => row.quantity ?? 0)),
    );
    expect(sum(data.kinds.map((row) => row.count))).toBe(data.list.length);
    expect(sum(data.actors.map((row) => row.count))).toBe(data.list.length);
    expect(sum(data.hours.map((row) => row.count))).toBe(data.list.length);
  });

  it("bỏ tồn đầu kỳ, gom nhiều mã của một phiếu và xếp mới nhất trước", () => {
    expect(data.list.map((row) => row.code)).toEqual([
      "REV-1",
      "WC-1",
      "OUT-1",
      "IN-1",
    ]);
    expect(find("IN-1").lines).toHaveLength(2);
  });

  it("lấy đối tác của phiếu đảo từ phiếu gốc, không dùng tên kho", () => {
    expect(find("REV-1")).toMatchObject({
      kind: "ISSUE_REVERSAL",
      original: "OUT-1",
      party: "Đại lý Bình Minh",
      actor: "Quản lý kho",
    });
    expect(find("WC-1")).toMatchObject({ original: "BH-1", caseId: "bh-1" });
  });

  it("chứng từ gốc của phiếu xuất là mã toa, phiếu nhập để trống", () => {
    expect(find("OUT-1").original).toBe("TOA-1");
    expect(find("IN-1").original).toBe("");
  });

  it("giữ các giờ trống ở giữa", () => {
    expect(data.hours.map((row) => row.hour)).toEqual([9, 10, 11, 12, 13, 14]);
    expect(data.hours[1].count).toBe(0);
  });
});

describe("filterHistory", () => {
  const none = { search: "", kind: "", actor: "" };
  it("tìm theo chứng từ gốc, đối tác và mã hàng", () => {
    const codes = (search: string) =>
      filterHistory(data.list, { ...none, search }).map((row) => row.code);
    expect(codes("out-1")).toEqual(["REV-1", "OUT-1"]);
    expect(codes("đông thành")).toEqual(["IN-1"]);
    expect(codes(" bh-1 ")).toEqual(["WC-1"]);
  });
  it("lọc theo loại và người thực hiện", () => {
    expect(
      filterHistory(data.list, { ...none, kind: "ISSUE" }).map((r) => r.code),
    ).toEqual(["OUT-1"]);
    expect(
      filterHistory(data.list, {
        ...none,
        actor: actorKey("Nhân viên kho 2"),
      }),
    ).toHaveLength(1);
  });
});

it("suy chiều phiếu đảo từ dấu số lượng khi không rõ phiếu gốc", () => {
  expect(reversalKind("INBOUND", 5)).toBe("RECEIPT_REVERSAL");
  expect(reversalKind(undefined, 5)).toBe("ISSUE_REVERSAL");
  expect(reversalKind(undefined, -5)).toBe("RECEIPT_REVERSAL");
  expect(reversalKind(undefined, 0)).toBe("REVERSAL");
});

it("dựng chi tiết từ sổ kho khi lịch sử phiếu không có phiếu đó", () => {
  const row = { ...find("OUT-1"), source: undefined };
  expect(toDrawerRow(row)).toMatchObject({
    documentNo: "OUT-1",
    type: "OUTBOUND",
    quantity: 70,
    lines: [{ code: "A", name: "Máy A", qty: 70 }],
  });
});
