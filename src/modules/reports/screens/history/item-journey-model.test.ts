import { describe, expect, it } from "vitest";
import type { PhysicalCodeTraceResult } from "@/modules/inventory/services/inventoryService";
import type { MovementTraceRow } from "@/modules/reports/movement-trace/movement-trace-api";
import { bucketsOf } from "@/modules/reports/kit/report-scale";
import {
  filterItems,
  itemRows,
  openingBySku,
  periodSteps,
  serialJourney,
  skuFlow,
  subjectOf,
} from "./item-journey-model";

const movement = (extra: Partial<MovementTraceRow>): MovementTraceRow => ({
  id: "mv-1",
  occurredAt: "2026-12-20T09:00:00+07:00",
  movementType: "RECEIPT",
  warehouseCode: "KHO-HN",
  productCode: "A",
  productName: "Máy A",
  stockStatus: "AVAILABLE",
  qtyDelta: 1,
  itemId: "",
  containerId: "",
  physicalCode: "",
  sourceType: "STOCK_DOCUMENT",
  sourceId: "in-1",
  sourceNo: "IN-1",
  actor: "Thủ kho 1",
  originalMovementId: "",
  movementNo: "MV-1",
  originalMovementNo: "",
  correctionChainId: "",
  ...extra,
});

const rows = [
  movement({ id: "1", physicalCode: "S1" }),
  movement({ id: "2", qtyDelta: 99 }),
  movement({
    id: "3",
    physicalCode: "S1",
    qtyDelta: -1,
    movementType: "ISSUE",
    sourceId: "out-1",
    sourceNo: "OUT-1",
    occurredAt: "2026-12-21T09:00:00+07:00",
  }),
  movement({
    id: "4",
    physicalCode: "S1",
    movementType: "REVERSAL",
    sourceId: "rev-1",
    sourceNo: "REV-1",
    occurredAt: "2026-12-22T09:00:00+07:00",
    actor: "Quản lý kho",
  }),
  movement({
    id: "5",
    productCode: "B",
    productName: "Máy B",
    qtyDelta: -4,
    movementType: "ISSUE",
    sourceId: "out-1",
    sourceNo: "OUT-1",
    occurredAt: "2026-12-21T09:00:00+07:00",
  }),
];

describe("itemRows", () => {
  const items = itemRows(rows);
  it("mỗi serial một dòng, phần không có serial gom theo mã hàng", () => {
    expect(items.map((row) => row.key)).toEqual([
      "serial|S1",
      "sku|B",
      "sku|A",
    ]);
    expect(items[0]).toMatchObject({
      kind: "ISSUE_REVERSAL",
      state: "IN_STOCK",
    });
    expect(items[1].state).toBeNull();
    expect(subjectOf(items[1])).toEqual({ by: "sku", code: "B" });
  });
  it("không làm mất biến động nào", () => {
    expect(items.flatMap((row) => row.movements)).toHaveLength(rows.length);
  });
  it("tìm được theo mã phiếu", () => {
    expect(filterItems(items, "rev-1").map((row) => row.serial)).toEqual([
      "S1",
    ]);
    expect(filterItems(items, "máy b")).toHaveLength(1);
  });
});

it("gom hành trình theo chứng từ, cũ nhất trước", () => {
  const steps = periodSteps(
    rows.filter((row) => row.productCode === "A"),
    new Map([["in-1", { party: "NCC Đông Thành", original: "" }]]),
  );
  expect(steps.map((step) => [step.code, step.quantity])).toEqual([
    ["IN-1", 100],
    ["OUT-1", -1],
    ["REV-1", 1],
  ]);
  expect(steps[0].party).toBe("NCC Đông Thành");
});

describe("serialJourney", () => {
  const result = {
    resolved_type: "ITEM",
    resolved_object: {
      status: "IN_WARRANTY",
      sku_code: "A",
      sku_name: "Máy A",
    },
    movements: [
      {
        id: "4",
        movement_type: "REVERSAL",
        qty_delta: 1,
        occurred_at: "2026-12-22T09:00:00+07:00",
        doc_no: null,
      },
      {
        id: "old",
        movement_type: "RECEIPT",
        qty_delta: 1,
        occurred_at: "2026-11-02T09:00:00+07:00",
        doc_no: "IN-0",
      },
    ],
    warranty_history: [
      {
        warranty_case_id: "c1",
        warranty_case_code: "BH-1",
        received_at: "2026-12-23T09:00:00+07:00",
        returned_at: null,
      },
    ],
  } as unknown as PhysicalCodeTraceResult;
  const journey = serialJourney(result, rows, new Map());

  it("nối biến động ngoài kỳ, phiếu đảo và lần bảo hành", () => {
    expect(journey.steps.map((step) => [step.kind, step.code])).toEqual([
      ["RECEIPT", "IN-0"],
      ["ISSUE_REVERSAL", "REV-1"],
      ["WARRANTY_RECEIVED", "BH-1"],
    ]);
    expect(journey.steps[1].actor).toBe("Quản lý kho");
    expect(journey).toMatchObject({ status: "IN_WARRANTY", complete: true });
  });
  it("báo thiếu lịch sử khi không có lần nhập", () => {
    const cut = { ...result, movements: [result.movements[0]] };
    expect(serialJourney(cut, rows, new Map()).complete).toBe(false);
  });
});

describe("skuFlow", () => {
  const { buckets } = bucketsOf({ from: "2026-12-20", to: "2026-12-22" });
  it("tồn cuối bằng tồn đầu cộng vào trừ ra", () => {
    const flow = skuFlow(rows, "A", buckets, 40);
    expect(flow.goodsIn).toEqual([100, 0, 1]);
    expect(flow.goodsOut).toEqual([0, 1, 0]);
    expect(flow.stock).toEqual([140, 139, 140]);
  });
  it("không vẽ tồn khi không biết tồn đầu kỳ", () => {
    expect(skuFlow(rows, "A", buckets, null).stock).toBeNull();
  });
  it("cộng tồn đầu của mọi kho và tình trạng", () => {
    const lines = [
      { product_code: "A", opening: 30 },
      { product_code: "A", opening: 10 },
    ];
    expect(openingBySku({ lines }).get("A")).toBe(40);
  });
});
