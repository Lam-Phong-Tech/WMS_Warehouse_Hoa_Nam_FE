import { API_ENDPOINTS } from "@/shared/api/endpoints";
import { overviewStock } from "./overview";
import {
  at,
  COMPONENT_ISSUES,
  DEALER,
  INBOUND,
  iso,
  linesOf,
  NCC,
  OPENING,
  OUTBOUND,
  pageOf,
  PREVIOUS_IN,
  PREVIOUS_OUT,
  REVERSALS,
  SKU,
  total,
  type MockApi,
  type SampleDocument,
  type SkuKey,
} from "./sample";

const WAREHOUSE = { warehouse_id: "wh-1", warehouse_code: "KHO-HN" };

/** Kỳ trước chỉ cần đúng tổng từng ngày, nên mỗi ngày là một phiếu. */
const earlier = (
  prefix: string,
  values: number[],
  partner: string,
): SampleDocument[] =>
  values.map((quantity, index) => ({
    no: `${prefix}-2026-00${380 + index}`,
    day: `${13 + index}/12`,
    time: "09:00",
    partner,
    lines: { JZ: quantity },
    status: "POSTED",
    creator: "Thủ kho 1",
    scanned: quantity,
    request: prefix === "OUT" ? `TOA-${13 + index}12-01` : undefined,
  }));

export const ALL_INBOUND = [...INBOUND, ...earlier("IN", PREVIOUS_IN, NCC[0])];
export const ALL_OUTBOUND = [
  ...OUTBOUND,
  ...earlier("OUT", PREVIOUS_OUT, DEALER[0]),
];

const inside = (day: string, params: Record<string, unknown>) =>
  iso(day) >= String(params.from_date ?? "") &&
  iso(day) <= String(params.to_date ?? "9999");

const historyRow = (row: SampleDocument, type: "INBOUND" | "OUTBOUND") => {
  const count = total(row.lines);
  let left = row.scanned;
  return {
    id: row.no.toLowerCase(),
    document_no: row.no,
    doc_type: type,
    status: row.status,
    ...WAREHOUSE,
    counterpart: row.partner,
    source_reference: row.request ?? "",
    created_by_name: row.creator,
    created_at: at(row.day, row.time),
    document_date: iso(row.day),
    posted_at: row.status === "POSTED" ? at(row.day, row.time) : null,
    lines: linesOf(row.lines).map(([key, quantity], index) => {
      const scanned =
        row.scanned >= count ? quantity : Math.min(left, quantity);
      left -= scanned;
      return {
        id: `${row.no}-${index}`,
        product_id: key,
        product_code: SKU[key][0],
        product_name: SKU[key][1],
        expected_qty: quantity,
        scanned_qty: scanned,
        posted_qty: row.status === "POSTED" ? quantity : 0,
      };
    }),
  };
};

type Movement = {
  id: string;
  day: string;
  time: string;
  type: string;
  sku: SkuKey;
  quantity: number;
  source: string;
  sourceType: string;
  original?: string;
  actor: string;
};

export const MOVEMENTS: Movement[] = [
  ...ALL_INBOUND.filter((row) => row.status === "POSTED").flatMap((row) =>
    linesOf(row.lines).map(([sku, quantity]) => ({
      id: `${row.no}-${sku}`,
      day: row.day,
      time: row.time,
      type: "RECEIPT",
      sku,
      quantity,
      source: row.no.toLowerCase(),
      sourceType: "INBOUND",
      actor: row.creator,
    })),
  ),
  ...ALL_OUTBOUND.filter((row) => row.status === "POSTED").flatMap((row) =>
    linesOf(row.lines).map(([sku, quantity]) => ({
      id: `${row.no}-${sku}`,
      day: row.day,
      time: row.time,
      type: "ISSUE",
      sku,
      quantity: -quantity,
      source: row.no.toLowerCase(),
      sourceType: "OUTBOUND",
      actor: row.creator,
    })),
  ),
  ...COMPONENT_ISSUES.flatMap((row) =>
    linesOf(row.lines).map(([sku, quantity]) => ({
      id: `${row.no}-${sku}`,
      day: row.day,
      time: row.time,
      type: "COMPONENT_ISSUE",
      sku,
      quantity: -quantity,
      source: row.no.toLowerCase(),
      sourceType: "WARRANTY",
      actor: "Kỹ thuật viên 1",
    })),
  ),
  ...REVERSALS.map((row) => ({
    id: `${row.no}-${row.sku}`,
    day: row.day,
    time: row.time,
    type: "REVERSAL",
    sku: row.sku,
    quantity: row.qty,
    source: row.no.toLowerCase(),
    sourceType: "REVERSAL",
    original: `${row.of}-${row.sku}`,
    actor: "Quản lý kho",
  })),
];

const documentNo = (id: string) => id.toUpperCase();

export const movementRow = (row: Movement) => ({
  id: row.id,
  occurred_at: at(row.day, row.time),
  movement_type: row.type,
  product_id: row.sku,
  product_code: SKU[row.sku][0],
  product_name: SKU[row.sku][1],
  sku_type: SKU[row.sku][2],
  unit: "Cái",
  qty_delta: row.quantity,
  source_id: row.source,
  source_type: row.sourceType,
  source_document_no: documentNo(row.source),
  original_movement_id: row.original ?? "",
  actor_name: row.actor,
  ...WAREHOUSE,
});

const ledger = (params: Record<string, unknown>) => ({
  rows: MOVEMENTS.filter((row) => inside(row.day, params)).map(movementRow),
});

const xnt = (params: Record<string, unknown>) => {
  if (params.view === "dashboard") return overviewStock();
  const rows = MOVEMENTS.filter((row) => inside(row.day, params));
  return {
    lines: (Object.keys(SKU) as SkuKey[]).map((key) => {
      const pick = (test: (row: Movement) => boolean) =>
        rows
          .filter((row) => row.sku === key && test(row))
          .reduce((value, row) => value + row.quantity, 0);
      const receipt = pick((row) => row.type === "RECEIPT");
      const issue = -pick((row) => row.type === "ISSUE");
      const component = -pick((row) => row.type === "COMPONENT_ISSUE");
      const backIn = -pick(
        (row) => row.type === "REVERSAL" && row.quantity < 0,
      );
      const backOut = pick(
        (row) => row.type === "REVERSAL" && row.quantity > 0,
      );
      return {
        id: key,
        product_code: SKU[key][0],
        product_name: SKU[key][1],
        ...WAREHOUSE,
        stock_status: "AVAILABLE",
        opening: OPENING[key],
        receipt_gross: receipt,
        receipt_reversal: backIn,
        receipt_net: receipt - backIn,
        issue_gross: issue,
        issue_reversal: backOut,
        issue_net: issue - backOut,
        component_issue_gross: component,
        component_issue_reversal: 0,
        component_issue_net: component,
        reversal_unlinked_net: 0,
        reversal_net: backOut - backIn,
        closing: OPENING[key] + receipt - backIn - issue + backOut - component,
      };
    }),
  };
};

const reversalRows = (params: Record<string, unknown>) =>
  REVERSALS.filter((row) => inside(row.day, params)).map((row) => {
    const source = [...INBOUND, ...OUTBOUND].find((item) => item.no === row.of);
    return {
      id: row.no.toLowerCase(),
      reversal_code: row.no,
      status: "POSTED",
      ...WAREHOUSE,
      reference_document_code: row.of,
      reference_document_type: row.of.startsWith("IN") ? "INBOUND" : "OUTBOUND",
      counterpart: source?.partner ?? "",
      created_by_name: "Quản lý kho",
      posted_by_name: "Quản lý kho",
      created_at: at(row.day, row.time),
      reversed_at: at(row.day, row.time),
    };
  });

export const SKU_ROWS = (Object.keys(SKU) as SkuKey[]).map((key) => ({
  sku_id: key,
  id: key,
  sku_code: SKU[key][0],
  sku_name: SKU[key][1],
  sku_type: SKU[key][2],
  unit: "Cái",
  status: "ACTIVE",
}));

export const flowApi: MockApi = {
  get: {
    [API_ENDPOINTS.SKU_LOOKUP]: () => SKU_ROWS,
    [API_ENDPOINTS.REPORTS_XNT_ENHANCED]: xnt,
    [API_ENDPOINTS.REPORTS_INVENTORY_LEDGER]: ledger,
    [API_ENDPOINTS.REPORTS_DOCUMENT_HISTORY]: (params) => {
      const type = String(params.doc_type ?? "all");
      return {
        rows: [
          ...(type === "outbound"
            ? []
            : ALL_INBOUND.map((row) => [row, "INBOUND"] as const)),
          ...(type === "inbound"
            ? []
            : ALL_OUTBOUND.map((row) => [row, "OUTBOUND"] as const)),
        ]
          .filter(([row]) => inside(row.day, params))
          .map(([row, kind]) => historyRow(row, kind)),
      };
    },
  },
  page: {
    [API_ENDPOINTS.PRODUCTS]: () => pageOf(SKU_ROWS),
    [API_ENDPOINTS.REVERSAL_DOCUMENTS]: (params) =>
      pageOf(reversalRows(params)),
    [API_ENDPOINTS.WAREHOUSES]: () =>
      pageOf([
        { id: "wh-1", code: "KHO-HN", name: "Kho chính" },
        { id: "wh-2", code: "KHO-BH", name: "Kho bảo hành" },
      ]),
  },
};
