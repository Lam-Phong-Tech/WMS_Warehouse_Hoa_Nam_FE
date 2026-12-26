import { API_ENDPOINTS } from "@/shared/api/endpoints";
import {
  at,
  DEALER,
  iso,
  linesOf,
  OUTBOUND,
  pageOf,
  SKU,
  total,
  type MockApi,
  type SampleDocument,
} from "./sample";
import { ALL_OUTBOUND } from "./flow";

const inside = (day: string, params: Record<string, unknown>) =>
  iso(day) >= String(params.from_date ?? "") &&
  iso(day) <= String(params.to_date ?? "9999");

const list = (row: SampleDocument) => ({
  id: row.no.toLowerCase(),
  doc_no: row.no,
  doc_date: iso(row.day),
  request_no: row.request,
  recipient_name: row.partner,
  recipient_address: "Số 1 phố Mẫu, Hà Nội",
  warehouse_code: "KHO-HN",
  warehouse_name: "Kho chính",
  status: row.status,
  version: 1,
  document_total: total(row.lines),
  created_by_name: row.creator,
  created_at: at(row.day, row.time),
  posted_at: row.status === "POSTED" ? at(row.day, row.time) : null,
  lines: linesOf(row.lines).map(([key, quantity], index) => ({
    id: `${row.no}-${index}`,
    product_id: key,
    sku_code: SKU[key][0],
    sku_name: SKU[key][1],
    expected_qty: quantity,
    scanned_qty: row.status === "POSTED" ? quantity : 0,
    posted_qty: row.status === "POSTED" ? quantity : 0,
  })),
});

/** Số đã quét của hai dòng thuộc phiếu đang quét dở. */
const PARTIAL: Record<string, number> = { SM: 30, ZC: 28 };

const matchRow = (row: SampleDocument) =>
  linesOf(row.lines).map(([key, quantity], index) => {
    const scanned =
      row.status === "POSTED"
        ? quantity
        : row.status === "SCANNING"
          ? (PARTIAL[key] ?? 0)
          : 0;
    return {
      id: `${row.request}|${index + 1}`,
      source_request_no: row.request,
      source_request_status: row.status === "CANCELLED" ? "CANCELLED" : "OPEN",
      row_no: index + 1,
      sku_code: SKU[key][0],
      sku_name: SKU[key][1],
      required_qty: quantity,
      scanned_qty: scanned,
      posted_qty: row.status === "POSTED" ? quantity : 0,
      is_fully_matched: scanned === quantity,
      validation_status: "VALID",
      outbound_no: row.no,
      outbound_status: row.status,
      source_file_name: "toa_thang_12.xlsx",
      import_status: "CONSUMED",
      uploaded_at: at(row.day, "08:00"),
      uploaded_by_name: "Quản lý kho",
    };
  });

const ERRORS = [
  ["TOA-2612-03", "DCJZ2090", "mã hàng chưa có trong danh mục", 1],
  ["TOA-2612-03", "DCSM03-100", "số lượng để trống", 2],
  ["TOA-2612-04", "DCPB358", "thiếu tên người nhận", 3],
] as const;

export const outboundApi: MockApi = {
  get: {
    [API_ENDPOINTS.REPORTS_IMPORT_MATCH]: (params) => ({
      rows: [
        ...OUTBOUND.filter((row) => inside(row.day, params)).flatMap(matchRow),
        ...ERRORS.map(([request, sku, message, rowNo]) => ({
          id: `${request}|${rowNo}`,
          source_request_no: request,
          source_request_status: "",
          row_no: rowNo,
          sku_code: sku,
          required_qty: 0,
          scanned_qty: 0,
          is_fully_matched: false,
          validation_status: "ERROR",
          error_code: "INVALID",
          error_message: message,
          outbound_no: "",
          outbound_status: "",
          source_file_name: "toa_bo_sung_2612.xlsx",
          import_status: "REJECTED",
          uploaded_at: at("26/12", "10:42"),
          uploaded_by_name: "Quản lý kho",
        })),
      ],
      batches: [],
    }),
    ...Object.fromEntries(
      ALL_OUTBOUND.map((row) => [
        API_ENDPOINTS.OUTBOUND_DOCUMENT.replace(":id", row.no.toLowerCase()),
        () => list(row),
      ]),
    ),
  },
  page: {
    [API_ENDPOINTS.OUTBOUND_DOCUMENTS]: (params) =>
      pageOf(
        ALL_OUTBOUND.filter(
          (row) =>
            !params.keyword ||
            row.no === params.keyword ||
            DEALER.some((name) => name === params.keyword),
        ).map(list),
      ),
  },
};
