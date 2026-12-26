import { API_ENDPOINTS } from "@/shared/api/endpoints";
import {
  at,
  COMPONENT_ISSUES,
  DEALER,
  iso,
  pageOf,
  SKU,
  type MockApi,
  type SkuKey,
} from "./sample";

type Case = [
  no: string,
  received: string,
  due: string,
  sku: SkuKey,
  serial: string,
  status: string,
  parts: Partial<Record<SkuKey, number>>,
  customer: string,
];

const [BINH_MINH, TAN_PHAT, PHU_CUONG, AN_KHANG, HOA_BINH] = DEALER;

// prettier-ignore
const CASES: Case[] = [
  ["0152", "26/12", "29/12", "JZ", "30476001007", "RECEIVED", {}, TAN_PHAT],
  ["0151", "26/12", "29/12", "ZC", "30476002114", "RECEIVED", {}, BINH_MINH],
  ["0150", "25/12", "28/12", "SM", "30476003052", "REPAIRING", { CAP: 1 }, PHU_CUONG],
  ["0149", "24/12", "27/12", "PB", "30476004031", "REPAIRING", { SAC: 1 }, BINH_MINH],
  ["0148", "23/12", "26/12", "PL", "30476005019", "CHECKING", { PIN: 1 }, TAN_PHAT],
  ["0147", "22/12", "25/12", "JZ", "30476001088", "REPAIRING", { PIN: 1 }, AN_KHANG],
  ["0146", "21/12", "24/12", "ZK", "30476006023", "REPAIRING", { CAP: 1 }, TAN_PHAT],
  ["0145", "21/12", "24/12", "JZ", "30476001045", "COMPLETED", { PIN: 2 }, BINH_MINH],
  ["0144", "20/12", "23/12", "ZC", "30476002090", "RETURNED", { CAP: 1, SAC: 1 }, PHU_CUONG],
  ["0143", "20/12", "23/12", "SM", "30476003011", "RETURNED", { CAP: 2 }, AN_KHANG],
  ["0142", "20/12", "23/12", "JZ", "30476001012", "COMPLETED", { PIN: 2 }, HOA_BINH],
  ["0141", "20/12", "23/12", "PB", "30476004008", "RETURNED", { SAC: 1 }, BINH_MINH],
];

const mask = (name: string) =>
  name
    .split(" ")
    .map((word) => `${word[0]}***`)
    .join(" ");

const inPeriod = (params: Record<string, unknown>, day: string) =>
  iso(day) >= String(params.from_date ?? "") &&
  iso(day) <= String(params.to_date ?? "9999");

export const warrantyApi: MockApi = {
  get: {
    [API_ENDPOINTS.REPORTS_WARRANTY_DEFECTS]: (params) => {
      const rows = CASES.filter((row) => inPeriod(params, row[1])).map(
        ([no, received, due, sku, serial, status, parts, customer]) => ({
          warranty_case_id: `BH-2026-${no}`,
          case_no: `BH-2026-${no}`,
          serial_number: serial,
          model: SKU[sku][0],
          sku_name: SKU[sku][1],
          status,
          received_at: at(received, "09:00"),
          estimated_completion_date: iso(due),
          components_issued:
            Object.entries(parts)
              .map(([key, qty]) => `${SKU[key as SkuKey][0]} × ${qty}`)
              .join("; ") || "Chưa xuất",
          customer_name: mask(customer),
          pii_masked: true,
        }),
      );
      return {
        rows,
        pagination: { last_page: 1, total: rows.length, current_page: 1 },
      };
    },
    // Chi tiết một phiếu, đọc riêng khi bấm mở.
    ...Object.fromEntries(
      CASES.map(([no, received, due, sku, serial, status, , customer]) => [
        `${API_ENDPOINTS.WARRANTY_CASES}/BH-2026-${no}`,
        () => ({
          id: `BH-2026-${no}`,
          warranty_case_code: `BH-2026-${no}`,
          identification_status: "IDENTIFIED",
          status,
          stock_effect: "NONE",
          movement_created: false,
          serial_number: serial,
          sku_code: SKU[sku][0],
          sku_name: SKU[sku][1],
          customer_name: customer,
          received_at: at(received, "09:00"),
          estimated_completion_date: iso(due),
          version: 1,
        }),
      ]),
    ),
    "/reports/warranty-component-usage": () => ({
      rows: (["PIN", "CAP", "SAC"] as const).map((key) => ({
        sku_id: key,
        sku_code: SKU[key][0],
        sku_name: SKU[key][1],
      })),
    }),
  },
  page: {
    [API_ENDPOINTS.WARRANTY_CASES]: () =>
      pageOf(
        CASES.map((row) => ({
          warranty_case_id: `BH-2026-${row[0]}`,
          warranty_case_code: `BH-2026-${row[0]}`,
          customer_name: row[7],
        })),
      ),
    [API_ENDPOINTS.COMPONENT_ISSUE_DOCUMENTS]: () =>
      pageOf(
        COMPONENT_ISSUES.map((row) => ({
          id: row.no,
          component_issue_no: row.no,
          warranty_case_id: row.of,
          status: "POSTED",
          posted_at: at(row.day, row.time),
        })),
      ),
  },
};
