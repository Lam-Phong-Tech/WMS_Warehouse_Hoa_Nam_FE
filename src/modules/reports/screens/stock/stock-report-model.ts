/**
 * Số liệu của Báo cáo tồn kho và đối soát.
 *
 *  · Cân đối trong kỳ (tồn đầu, nhập, xuất, hàng đảo, tồn cuối) đọc từ báo cáo
 *    nhập xuất tồn. Nhập và xuất là số gộp, mọi phiếu đảo nằm riêng ở cột Hàng
 *    đảo, nên phép cộng trên màn luôn ra đúng tồn cuối.
 *  · Đối soát (tồn theo sổ, số dư hệ thống) là số hiện tại của kho. Kết quả đã
 *    gồm cả kiểm tra mã serial và thùng của máy chủ.
 */
import type {
  InventoryFlowSnapshot,
  LedgerMovement,
  XntRow,
} from "@/modules/reports/inventory-flow/inventory-flow-api";
import type { StockReconcileRow } from "@/modules/reports/stock-reconcile/stock-reconcile-api";
import type {
  ReconcileDetail,
  ReconcileDetailView,
} from "@/modules/reports/stock-reconcile/StockReconcileDrilldown";
import {
  dayKey,
  listOf,
  text,
  type Raw,
} from "@/modules/reports/operations/report-format";
import {
  groupBy,
  runningTotal,
  sum,
  sumByBucket,
  type Bucket,
} from "@/modules/reports/kit/report-scale";

export type StockRow = ReconcileDetail & {
  mismatch: boolean;
  /** Mã có số liệu đối soát; mã chưa từng có hàng thì không có. */
  checked: boolean;
};

// Cộng 0 để số −0 của máy chủ không hiện thành "-0".
const flowPart = (row: XntRow) => ({
  opening: row.opening + 0,
  inbound: row.receipt_gross + 0,
  productOutbound: row.issue_gross + 0,
  componentOutbound: row.component_issue_gross + 0,
  reversal: row.reversal_net + 0,
  closing: row.closing + 0,
});

/** Mỗi mã hàng một dòng, ghép phát sinh trong kỳ với kết quả đối soát. */
export function mergeStockRows(
  flow: XntRow[],
  reconciliation: StockReconcileRow[],
): StockRow[] {
  const checks = groupBy(reconciliation, (row) => row.sku_code);
  const flowBySku = new Map(flow.map((row) => [row.sku_code, row]));
  return [...new Set([...flowBySku.keys(), ...checks.keys()])].map((sku) => {
    const moved = flowBySku.get(sku);
    const buckets = checks.get(sku);
    const ledgerStock = buckets
      ? sum(buckets.map((row) => row.ledger_qty))
      : (moved?.closing ?? 0);
    const actual = buckets
      ? sum(buckets.map((row) => row.balance_qty))
      : (moved?.closing ?? 0);
    return {
      skuCode: sku,
      skuName: moved?.sku_name || buckets?.[0].sku_name || "",
      warehouse: moved?.warehouse_code || buckets?.[0].warehouse_code || "",
      kind: moved?.sku_type || buckets?.[0].item_kind || "",
      hasFlow: moved !== undefined,
      ...(moved
        ? flowPart(moved)
        : {
            opening: 0,
            inbound: 0,
            productOutbound: 0,
            componentOutbound: 0,
            reversal: 0,
            closing: ledgerStock,
          }),
      ledgerStock,
      actual,
      available: buckets ? sum(buckets.map((row) => row.available_qty)) : null,
      delta: actual - ledgerStock,
      checks: [
        ...new Set((buckets ?? []).flatMap((row) => row.mismatch_checks)),
      ],
      checked: buckets !== undefined,
      mismatch:
        actual !== ledgerStock ||
        (buckets ?? []).some((row) => row.reconciliation_status === "MISMATCH"),
    };
  });
}

/** Mã lệch lên đầu, lệch nhiều trước; còn lại theo lượng tồn. */
export const byProblem = (a: StockRow, b: StockRow) =>
  Number(b.mismatch) - Number(a.mismatch) ||
  Math.abs(b.delta) - Math.abs(a.delta) ||
  b.ledgerStock - a.ledgerStock ||
  a.skuCode.localeCompare(b.skuCode);

/** Phần chi tiết mở đầu tiên khi bấm vào một mã hàng. */
export function detailViewOf(row: StockRow): ReconcileDetailView {
  if (!row.mismatch) return "flow";
  return row.delta === 0 &&
    row.checks.some((check) => /serial|container/i.test(check))
    ? "code"
    : "quantity";
}

/**
 * Số phiếu của từng loại giao dịch trong kỳ. Đếm theo mã nguồn trên sổ kho vì
 * phiếu xuất linh kiện bảo hành không có trong lịch sử chứng từ.
 */
export function documentCounts(ledger: unknown): Record<string, number> {
  const groups = groupBy(listOf((ledger as Raw | undefined)?.rows), (row) =>
    text(row.movement_type, ""),
  );
  return Object.fromEntries(
    [...groups].map(([type, rows]) => [
      type,
      new Set(
        rows.map((row) => text(row.source_id, "")).filter((id) => id !== ""),
      ).size,
    ]),
  );
}

export function buildStockReport({
  flow,
  reconciliation,
  buckets,
}: {
  flow: InventoryFlowSnapshot;
  reconciliation: StockReconcileRow[];
  buckets: Bucket[];
}) {
  const rows = mergeStockRows(flow.rows, reconciliation);
  const moved = rows.filter((row) => row.hasFlow);
  const total = (field: keyof ReturnType<typeof flowPart>) =>
    sum(moved.map((row) => row[field]));
  const series = (types: string[]) =>
    sumByBucket(
      flow.ledger.filter((row) => types.includes(row.movement_type)),
      buckets,
      (row: LedgerMovement) => dayKey(row.posted_at),
      (row) => row.qty_delta,
    );
  const inbound = series(["RECEIPT"]);
  const outbound = series(["ISSUE", "COMPONENT_ISSUE"]).map((value) =>
    value === 0 ? 0 : -value,
  );
  const reversed = series(["REVERSAL"]);
  const totals = {
    opening: total("opening"),
    inbound: total("inbound"),
    productOutbound: total("productOutbound"),
    componentOutbound: total("componentOutbound"),
    reversal: total("reversal"),
    closing: total("closing"),
    receiptReversal: sum(flow.rows.map((row) => row.receipt_reversal)),
    issueReversal: sum(flow.rows.map((row) => row.issue_reversal)),
    componentReversal: sum(
      flow.rows.map((row) => row.component_issue_reversal),
    ),
    unlinkedReversal: sum(flow.rows.map((row) => row.reversal_unlinked_net)),
  };
  return {
    rows,
    totals,
    inbound,
    outbound,
    closing: runningTotal(
      buckets.map(
        (_, index) => inbound[index] - outbound[index] + reversed[index],
      ),
    ).map((value) => totals.opening + value),
    stock: moved
      .filter((row) => row.closing !== 0)
      .sort(
        (a, b) => b.closing - a.closing || a.skuCode.localeCompare(b.skuCode),
      ),
    changes: moved
      .map((row) => ({
        key: row.skuCode,
        value: row.closing - row.opening,
      }))
      .filter((row) => row.value !== 0)
      .sort((a, b) => b.value - a.value || a.key.localeCompare(b.key)),
    checked: rows.filter((row) => row.checked).sort(byProblem),
  };
}

export type StockReportData = ReturnType<typeof buildStockReport>;

/** Cắt danh sách tăng giảm nhưng giữ cả đầu tăng lẫn đầu giảm. */
export function topAndBottom<T extends { value: number }>(
  rows: T[],
  limit: number,
): T[] {
  if (rows.length <= limit) return rows;
  const kept = new Set(
    [...rows]
      .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
      .slice(0, limit),
  );
  return rows.filter((row) => kept.has(row));
}
