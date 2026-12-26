import { API_ENDPOINTS } from "@/shared/api/endpoints";
import { MOVEMENTS, movementRow } from "./flow";
import {
  at,
  INBOUND,
  iso,
  linesOf,
  OUTBOUND,
  SKU,
  type MockApi,
  type SampleDocument,
  type SkuKey,
} from "./sample";

type Row = Record<string, unknown>;
type Params = Record<string, unknown>;

const META = { timestamp: at("26/12", "14:57") };

const inside = (day: string, params: Params) =>
  day >= String(params.from_date ?? "") &&
  day <= String(params.to_date ?? "9999");

const actorOf = (id: string) =>
  [...INBOUND, ...OUTBOUND].find((row) => row.no.toLowerCase() === id)?.creator;

/** Sổ kho theo đúng tên trường của máy chủ, giữ cả tên cũ cho màn khác. */
const ledger = (params: Params): Row[] =>
  MOVEMENTS.filter((row) => inside(iso(row.day), params))
    .map((row, index) => {
      const base: Row = movementRow(row);
      const component = row.type === "COMPONENT_ISSUE";
      return {
        ...base,
        movement_no: `MV-2026-${String(900 + index).padStart(5, "0")}`,
        stock_status: "AVAILABLE",
        physical_code: "",
        item_id: null,
        container_id: null,
        // Máy chủ không tra được mã của phiếu xuất linh kiện.
        source_no: component ? "" : row.source.toUpperCase(),
        actor: actorOf(row.source) ?? row.actor,
        // Trùng id với phiếu trong warranty.ts.
        ...(component ? { source_id: row.source.toUpperCase() } : {}),
        original_movement_no: row.original ? `MV-${row.original}` : null,
      } as Row;
    })
    .sort((a, b) => String(b.occurred_at).localeCompare(String(a.occurred_at)));

/** Serial đi kèm một sản phẩm trong các dòng phiếu của nó. */
const SERIALS: Record<string, { sku: SkuKey; of: string[]; status: string }> = {
  "30476005077": {
    sku: "PL",
    of: ["in-2026-00412", "out-2026-00739", "rev-2026-00022"],
    status: "IN_STOCK",
  },
  "30476001007": {
    sku: "JZ",
    of: ["in-2026-00413", "out-2026-00739"],
    status: "IN_WARRANTY",
  },
  "30476003118": {
    sku: "SM",
    of: ["in-2026-00414", "out-2026-00741"],
    status: "ISSUED",
  },
  "30476004066": { sku: "PB", of: ["in-2026-00415"], status: "IN_STOCK" },
  "30476006061": {
    sku: "ZK",
    of: ["in-2026-00409", "out-2026-00737", "rev-2026-00023"],
    status: "IN_STOCK",
  },
};

/** Tách một sản phẩm có serial khỏi dòng phiếu; tổng số lượng không đổi. */
const traceRows = (params: Params): Row[] =>
  ledger(params).flatMap((row) => {
    const serials = Object.entries(SERIALS).filter(
      ([, item]) =>
        item.sku === row.product_id && item.of.includes(String(row.source_id)),
    );
    const unit = Number(row.qty_delta) > 0 ? 1 : -1;
    return [
      ...serials.map(([code, item]) => ({
        ...row,
        id: `${row.id}-${code}`,
        movement_no: `${row.movement_no}-S`,
        physical_code: code,
        item_id: `item-${item.sku}`,
        qty_delta: unit,
      })),
      { ...row, qty_delta: Number(row.qty_delta) - unit * serials.length },
    ];
  });

const trace = (params: Params) => {
  const rows = traceRows(params);
  return {
    data: {
      period: { from_date: params.from_date, to_date: params.to_date },
      summary: {
        total_movements: rows.length,
        net_effect: rows.reduce((sum, row) => sum + Number(row.qty_delta), 0),
        reversal_count: rows.filter((row) => row.movement_type === "REVERSAL")
          .length,
      },
      by_movement_type: [],
      rows,
    },
    meta: META,
  };
};

const byCode = (params: Params) => {
  const code = String(params.code ?? "");
  const item = SERIALS[code];
  if (!item)
    throw Object.assign(new Error("Không tìm thấy mã tra cứu."), {
      response: { status: 404 },
    });
  return {
    physical_code: { code_value: code },
    resolved_type: "ITEM",
    resolved_id: `item-${item.sku}`,
    resolved_by: "PHYSICAL_CODE",
    resolved_object: {
      status: item.status,
      sku_code: SKU[item.sku][0],
      sku_name: SKU[item.sku][1],
    },
    movements: traceRows({})
      .filter((row) => row.physical_code === code)
      .map((row) => ({
        ...row,
        doc_no: String(row.source_no).startsWith("REV") ? null : row.source_no,
      })),
    container_items: [],
    warranty_history:
      code === "30476001007"
        ? [
            {
              warranty_case_id: "bh-2026-0152",
              warranty_case_code: "BH-2026-0152",
              status: "RECEIVED",
              received_at: at("26/12", "10:05"),
              returned_at: null,
            },
          ]
        : [],
  };
};

const documentRow = (row: SampleDocument, type: "INBOUND" | "OUTBOUND") => ({
  id: row.no.toLowerCase(),
  document_no: row.no,
  doc_type: type,
  status: row.status,
  warehouse_code: "KHO-HN",
  counterpart: row.partner,
  document_date: iso(row.day),
  posted_at: row.status === "POSTED" ? at(row.day, row.time) : null,
  created_by_name: row.creator,
  posted_by_name: row.creator,
  lines: linesOf(row.lines).map(([key, quantity]) => ({
    product_code: SKU[key][0],
    product_name: SKU[key][1],
    posted_qty: quantity,
  })),
});

const documents = (params: Params) => ({
  data: {
    rows: [
      ...INBOUND.map((row) => documentRow(row, "INBOUND")),
      ...OUTBOUND.map((row) => documentRow(row, "OUTBOUND")),
    ].filter(
      (row) =>
        inside(row.document_date, params) &&
        (!params.status || row.status === params.status),
    ),
  },
  meta: META,
});

export const historyApi: MockApi = {
  get: {
    [API_ENDPOINTS.REPORTS_INVENTORY_LEDGER]: (params) => ({
      rows: ledger(params),
    }),
    [API_ENDPOINTS.STOCK_MOVEMENT_TRACE_BY_CODE]: byCode,
  },
  page: {
    [API_ENDPOINTS.REPORTS_DOCUMENT_HISTORY]: documents,
    [API_ENDPOINTS.REPORTS_MOVEMENT_TRACE]: trace,
  },
};
