import { describe, expect, it } from "vitest";
import type {
  InventoryFlowSnapshot,
  LedgerMovement,
  XntRow,
} from "@/modules/reports/inventory-flow/inventory-flow-api";
import type { StockReconcileRow } from "@/modules/reports/stock-reconcile/stock-reconcile-api";
import { bucketsOf } from "@/modules/reports/kit/report-scale";
import {
  buildStockReport,
  detailViewOf,
  documentCounts,
  topAndBottom,
} from "./stock-report-model";

const flowRow = (sku: string, values: Partial<XntRow>) =>
  ({
    sku_code: sku,
    sku_name: `Tên ${sku}`,
    sku_type: "PRODUCT",
    warehouse_code: "KHO-HN",
    opening: 0,
    receipt_gross: 0,
    receipt_reversal: 0,
    issue_gross: 0,
    issue_reversal: 0,
    component_issue_gross: 0,
    component_issue_reversal: 0,
    reversal_unlinked_net: 0,
    reversal_net: 0,
    closing: 0,
    ...values,
  }) as XntRow;

const check = (
  sku: string,
  ledger: number,
  balance: number,
  extra: Partial<StockReconcileRow> = {},
) =>
  ({
    sku_code: sku,
    sku_name: `Tên ${sku}`,
    item_kind: "PRODUCT",
    warehouse_code: "KHO-HN",
    stock_status: "AVAILABLE",
    available_qty: balance,
    balance_qty: balance,
    ledger_qty: ledger,
    delta_qty: balance - ledger,
    reconciliation_status: ledger === balance ? "MATCHED" : "MISMATCH",
    mismatch_checks: ledger === balance ? [] : ["ledger_to_balance"],
    ...extra,
  }) as StockReconcileRow;

const movement = (type: string, sku: string, quantity: number, day: string) =>
  ({
    movement_id: `${type}-${sku}-${day}`,
    posted_at: `${day}T09:00:00+07:00`,
    movement_type: type,
    sku_code: sku,
    qty_delta: quantity,
  }) as LedgerMovement;

const data = buildStockReport({
  buckets: bucketsOf({ from: "2026-12-20", to: "2026-12-22" }).buckets,
  flow: {
    rows: [
      flowRow("A", {
        opening: 100,
        receipt_gross: 60,
        receipt_reversal: 10,
        issue_gross: 40,
        issue_reversal: 5,
        reversal_net: -5,
        closing: 115,
      }),
      flowRow("LK", {
        sku_type: "COMPONENT",
        opening: 20,
        component_issue_gross: 4,
        component_issue_reversal: 1,
        reversal_net: 1,
        closing: 17,
      }),
      flowRow("Z", {}),
    ],
    ledger: [
      movement("RECEIPT", "A", 60, "2026-12-20"),
      movement("ISSUE", "A", -40, "2026-12-21"),
      movement("COMPONENT_ISSUE", "LK", -4, "2026-12-21"),
      movement("REVERSAL", "A", -5, "2026-12-22"),
      movement("REVERSAL", "LK", 1, "2026-12-22"),
      // Tồn đầu nhập hệ thống không phải hàng nhập trong kỳ.
      movement("OPENING", "A", 999, "2026-12-20"),
    ],
  } as never as InventoryFlowSnapshot,
  reconciliation: [
    check("A", 100, 98),
    check("A", 15, 15, { stock_status: "DEFECTIVE" }),
    check("LK", 17, 17, {
      reconciliation_status: "MISMATCH",
      mismatch_checks: ["serial_subledger"],
    }),
    check("CŨ", 3, 3),
  ],
});

const row = (sku: string) => data.rows.find((item) => item.skuCode === sku)!;

describe("số liệu Báo cáo tồn kho và đối soát", () => {
  it("tồn đầu cộng nhập trừ xuất cộng hàng đảo ra đúng tồn cuối", () => {
    const { totals } = data;
    expect(totals).toMatchObject({
      opening: 120,
      inbound: 60,
      productOutbound: 40,
      componentOutbound: 4,
      reversal: -4,
      closing: 132,
    });
    expect(
      totals.opening +
        totals.inbound -
        totals.productOutbound -
        totals.componentOutbound +
        totals.reversal,
    ).toBe(totals.closing);
    expect(
      -totals.receiptReversal +
        totals.issueReversal +
        totals.componentReversal +
        totals.unlinkedReversal,
    ).toBe(totals.reversal);
  });

  it("biểu đồ cộng lại bằng các số trên phép tính", () => {
    expect(data.inbound).toEqual([60, 0, 0]);
    expect(data.outbound).toEqual([0, 44, 0]);
    expect(data.closing).toEqual([180, 136, 132]);
    expect(data.closing.at(-1)).toBe(data.totals.closing);
    expect(data.changes.reduce((value, item) => value + item.value, 0)).toBe(
      data.totals.closing - data.totals.opening,
    );
    expect(data.stock.reduce((value, item) => value + item.closing, 0)).toBe(
      data.totals.closing,
    );
  });

  it("gộp mọi tình trạng tồn của một mã rồi mới so sổ với hệ thống", () => {
    expect(row("A")).toMatchObject({
      ledgerStock: 115,
      actual: 113,
      delta: -2,
      mismatch: true,
      hasFlow: true,
    });
  });

  it("mã chỉ có đối soát vẫn vào bảng, mã chưa từng có hàng thì không", () => {
    expect(row("CŨ")).toMatchObject({ hasFlow: false, closing: 3 });
    expect(data.checked.map((item) => item.skuCode)).toEqual(["A", "LK", "CŨ"]);
  });

  it("mở đúng phần chi tiết theo loại lệch", () => {
    expect(detailViewOf(row("A"))).toBe("quantity");
    expect(detailViewOf(row("LK"))).toBe("code");
    expect(detailViewOf(row("CŨ"))).toBe("flow");
  });

  it("đếm phiếu theo nguồn, không theo số dòng", () => {
    expect(
      documentCounts({
        rows: [
          { movement_type: "RECEIPT", source_id: "1" },
          { movement_type: "RECEIPT", source_id: "1" },
          { movement_type: "RECEIPT", source_id: "2" },
          { movement_type: "ISSUE", source_id: null },
        ],
      }),
    ).toEqual({ RECEIPT: 2, ISSUE: 0 });
    expect(documentCounts(undefined)).toEqual({});
  });

  it("cắt biểu đồ tăng giảm vẫn giữ mã giảm mạnh", () => {
    expect(
      topAndBottom(
        [{ value: 9 }, { value: 3 }, { value: 1 }, { value: -8 }],
        2,
      ),
    ).toEqual([{ value: 9 }, { value: -8 }]);
  });
});
