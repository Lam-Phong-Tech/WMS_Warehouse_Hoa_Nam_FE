import { API_ENDPOINTS } from "@/shared/api/endpoints";
import { at, iso, OPENING, SKU, type MockApi, type SkuKey } from "./sample";
import { MOVEMENTS, movementRow } from "./flow";

/** Số dư hệ thống trừ tồn theo sổ của ba mã đang lệch. */
const DELTA: Partial<Record<SkuKey, number>> = { PB: -2, ZC: 1, PIN: -1 };

const KEYS = Object.keys(SKU) as SkuKey[];
const FROM = iso("20/12");

const ledgerOf = (key: SkuKey, until = "9999") =>
  OPENING[key] +
  MOVEMENTS.filter(
    (row) => row.sku === key && iso(row.day) >= FROM && iso(row.day) <= until,
  ).reduce((value, row) => value + row.quantity, 0);

const balanceRow = (key: SkuKey, until?: string) => {
  const ledger = ledgerOf(key, until);
  const delta = until ? 0 : (DELTA[key] ?? 0);
  const state = delta === 0 ? "MATCHED" : "MISMATCH";
  return {
    product_id: key,
    product_code: SKU[key][0],
    product_name: SKU[key][1],
    sku_type: SKU[key][2],
    warehouse_id: "wh-1",
    warehouse_code: "KHO-HN",
    stock_status: "AVAILABLE",
    available_qty: ledger + delta,
    on_hand_qty: ledger + delta,
    ledger_qty: ledger,
    variance: delta,
    delta_qty: delta,
    reconciliation_status: until ? "NOT_APPLICABLE" : state,
    reconciliation_overall: until ? undefined : state,
    mismatch_checks: delta === 0 ? [] : ["ledger_to_balance"],
    updated_at: at("26/12", "14:50"),
  };
};

export const stockApi: MockApi = {
  get: {
    [API_ENDPOINTS.INVENTORY_RECONCILIATION]: () => ({
      rows: KEYS.map((key) => balanceRow(key)),
    }),
    [API_ENDPOINTS.REPORTS_INVENTORY_BALANCE]: (params) => ({
      rows: KEYS.map((key) => balanceRow(key, String(params.as_of ?? "9999"))),
    }),
    [API_ENDPOINTS.REPORTS_MOVEMENT_TRACE]: (params) => ({
      rows: MOVEMENTS.filter(
        (row) =>
          iso(row.day) >= String(params.from_date ?? "") &&
          iso(row.day) <= String(params.to_date ?? "9999"),
      ).map((row) => ({ ...movementRow(row), movement_no: row.id })),
    }),
  },
};
