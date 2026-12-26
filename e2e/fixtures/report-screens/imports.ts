import { API_ENDPOINTS } from "@/shared/api/endpoints";
import { at, iso, pageOf, SKU, type MockApi, type SkuKey } from "./sample";

type SkuImport = [
  file: string,
  day: string,
  time: string,
  mode: string,
  status: string,
  valid: number,
  duplicate: number,
  invalid: number,
];

const SKU_IMPORTS: SkuImport[] = [
  [
    "sku_dongcheng_t12.xlsx",
    "25/12",
    "16:20",
    "COMMIT",
    "COMMITTED",
    118,
    3,
    5,
  ],
  [
    "sku_dongcheng_t12_v1.xlsx",
    "22/12",
    "09:40",
    "DRY_RUN",
    "REJECTED",
    110,
    3,
    13,
  ],
];

type RequestImport = [
  no: string,
  file: string,
  day: string,
  time: string,
  status: string,
  valid: number,
  invalid: number,
];

const REQUEST_IMPORTS: RequestImport[] = [
  [
    "IMP-2026-0031",
    "toa_bo_sung_2612.xlsx",
    "26/12",
    "10:42",
    "REJECTED",
    0,
    3,
  ],
  [
    "IMP-2026-0030",
    "toa_tan_phat_2412.xlsx",
    "24/12",
    "15:30",
    "CONSUMED",
    22,
    0,
  ],
  [
    "IMP-2026-0029",
    "toa_tan_phat_2012.xlsx",
    "20/12",
    "09:10",
    "CONSUMED",
    31,
    0,
  ],
];

const KEYS: SkuKey[] = ["JZ", "PL", "SM", "PB", "ZC", "ZK"];

const misa =
  (time: string | null, failed = false) =>
  () => ({
    write_enabled: false,
    connections: [
      {
        key: "main",
        name: "MISA Hoa Nam",
        last_success_at: time,
        last_failed: failed,
      },
    ],
  });

/** Mẫu Nhập dữ liệu A: chỉ hai nguồn máy chủ có lưu lịch sử. */
export const importsApi: MockApi = {
  get: {
    [API_ENDPOINTS.REPORTS_IMPORT_MATCH]: (params) => {
      const shown = REQUEST_IMPORTS.filter(
        (row) =>
          iso(row[2]) >= String(params.from_date ?? "") &&
          iso(row[2]) <= String(params.to_date ?? "9999"),
      );
      return {
        batches: shown.map(([no, file, day, time, status, valid, invalid]) => ({
          id: no,
          import_no: no,
          source_file_name: file,
          status,
          total_rows: valid + invalid,
          valid_rows: valid,
          error_rows: invalid,
          uploaded_at: at(day, time),
          uploaded_by_name: "Quản lý kho",
        })),
        rows: shown.flatMap(([no, , day, , , valid, invalid]) =>
          Array.from({ length: valid + invalid }, (_, index) => ({
            import_no: no,
            row_no: index + 1,
            sku_code:
              index < valid
                ? SKU[KEYS[index % KEYS.length]][0]
                : `DCJZ12${index}`,
            source_request_no: `TOA-${day.replace("/", "")}-0${(index % 3) + 1}`,
            validation_status: index < valid ? "VALID" : "ERROR",
            error_code: index < valid ? null : "SKU_NOT_FOUND",
            error_message:
              index < valid ? null : "Mã hàng không có trong danh mục.",
          })),
        ),
      };
    },
    [API_ENDPOINTS.PRODUCTS_MISA]: misa(at("24/12", "06:00"), true),
    [API_ENDPOINTS.CUSTOMERS_MISA]: misa(at("26/12", "06:00")),
    [API_ENDPOINTS.UNITS_MISA]: misa(at("26/12", "06:02")),
    [API_ENDPOINTS.ITEM_CATEGORIES_MISA]: misa(null),
  },
  page: {
    [API_ENDPOINTS.SKU_IMPORT_REPORTS]: () =>
      pageOf(
        SKU_IMPORTS.map(
          ([file, day, time, mode, status, valid, duplicate, invalid]) => ({
            import_report_id: file,
            file_name: file,
            mode,
            status,
            created_at: at(day, time),
            total_rows: valid + duplicate + invalid,
            valid_rows: valid,
            error_rows: duplicate + invalid,
            row_counts: { valid, duplicate, invalid },
            actor_name: "Quản lý SKU",
          }),
        ),
      ),
    ...Object.fromEntries(
      SKU_IMPORTS.map(([file, , , , , , , invalid]) => [
        `${API_ENDPOINTS.SKU_IMPORT_REPORTS}/${encodeURIComponent(file)}/rows`,
        () =>
          pageOf(
            Array.from({ length: invalid }, (_, index) => ({
              row_no: index * 7 + 4,
              field: "unit",
              error_code: "REQUIRED",
              message: "Thiếu đơn vị tính.",
              raw_value: "",
              severity: "ERROR",
            })),
          ),
      ]),
    ),
  },
};
