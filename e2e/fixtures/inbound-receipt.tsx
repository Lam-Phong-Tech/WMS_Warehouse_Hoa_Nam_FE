import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AppThemeProvider } from "@/shared/ui/theme/AppThemeProvider";
import { initializeTheme } from "@/shared/ui/theme/theme.store";
import { useAuthStore } from "@/shared/store/auth.store";
import { http } from "@/shared/api/http";
import { createMockAxiosError } from "@/shared/api/api-error";
import { Toaster } from "sonner";
import { InboundScanModal } from "@/modules/inbound/pages/MvpInboundScreens";
import "@flaticon/flaticon-uicons/css/regular/rounded.css";
import "@/shared/ui/tokens/css-vars.css";
import "@/shared/ui/tokens/css-vars-dark.css";
import "@/shared/ui/tokens/operations.css";
import "@/app/layouts/system-shell.css";
import "@/index.css";
import "@/styles/hn-wms-page-normalize.css";
import "@/styles/hn-wms-source-screen.css";
import "@/shared/ui/operations-ui.css";
import "@/styles/hn-responsive.css";
import "@/modules/inbound/pages/inbound-list.css";

initializeTheme();
useAuthStore.setState({ isSuperAdmin: true, isProfileLoaded: true });
const status = new URLSearchParams(location.search).get("status") || "POSTED";
const cancelled = status === "CANCELLED";
const empty = cancelled || status === "DRAFT";
const actor = "nguyễn duy khánh a";
const longCodes = new URLSearchParams(location.search).has("longCodes");
// Phiếu lập danh sách trước, số liệu của mockup luong_nhap_kho_misa.html: ?planned=short|full
const planned = new URLSearchParams(location.search).get("planned");
const line = {
  id: "line-1",
  product_id: "sku-1",
  sku_code: longCodes ? "DCA-CHUCK13" : "DCMY155",
  product_name: longCodes
    ? "Đầu kẹp mũi khoan 13mm DongCheng"
    : "Cưa tròn dùng pin không chổi than – DCMY155 (BM/FK/Z)",
  product_type: longCodes ? "COMPONENT" : "PRODUCT",
  product_unit: "cái",
  product_info_complete: true,
  qty_planned: 0,
  scanned_qty: 1,
};
const plannedLine = (
  no: number,
  sku: string,
  name: string,
  type: string,
  expected: number,
  scanned: number,
) => ({
  id: `line-${no}`,
  product_id: `sku-${no}`,
  sku_code: sku,
  product_name: name,
  product_type: type,
  product_unit: "Chiếc",
  product_info_complete: true,
  qty_planned: expected,
  qty_document: expected,
  scanned_qty: status === "POSTED" ? expected : scanned,
  posted_qty: status === "POSTED" ? expected : 0,
});
const plannedLines = [
  plannedLine(
    1,
    "KP 90A6",
    "Máy phun rửa KP90-A6 ( Dây mềm mới - Màu đen )",
    "PRODUCT",
    180,
    180,
  ),
  plannedLine(
    2,
    "KP 90A1",
    "Máy phun rửa KP90A1 ( Dây mềm mới - màu đen )",
    "PRODUCT",
    202,
    planned === "full" ? 202 : 150,
  ),
  plannedLine(3, "CTAC6351", "Công tắc AC6351", "COMPONENT", 20, 20),
];
const plannedEntry = (
  id: string,
  code: string,
  sku: string,
  lot: string | null,
  source: string,
  quantity = 1,
) => ({
  id,
  inbound_line_id: plannedLines.find((row) => row.sku_code === sku)!.id,
  item_code: code,
  sku_code: sku,
  sku_name: sku,
  lot_no: lot,
  quantity,
  scan_source: source,
  status: "ACTIVE",
  created_at: "2026-12-18T03:19:00Z",
});
const plannedEntries = [
  plannedEntry(
    "p1",
    "KP90A6-2607-0180",
    "KP 90A6",
    "L0000251906",
    "EXCEL_IMPORT",
  ),
  plannedEntry(
    "p2",
    "KP90A6-2607-0179",
    "KP 90A6",
    "L0000251906",
    "EXCEL_IMPORT",
  ),
  plannedEntry(
    "p3",
    "30476001007",
    "KP 90A1",
    "L0000251880",
    "CAMERA_OR_MANUAL_CODE",
  ),
  plannedEntry(
    "p4",
    "30476001008",
    "KP 90A1",
    "L0000251880",
    "CAMERA_OR_MANUAL_CODE",
  ),
  plannedEntry("p5", "BOX-CTAC6351-001", "CTAC6351", null, "MANUAL", 20),
  ...Array.from({ length: 345 }, (_, index) =>
    plannedEntry(
      `q${index}`,
      `KP90A6-2606-${index}`,
      "KP 90A6",
      "L0000251905",
      "EXCEL_IMPORT",
    ),
  ),
];
const detail = {
  id: "receipt-1",
  line_mode: planned ? "PLANNED" : undefined,
  price_visible: planned ? true : undefined,
  doc_no: planned
    ? "NK00125"
    : cancelled
      ? "PN-20261115162710"
      : "PN-20261115171816",
  status,
  version: 3,
  dst_warehouse_id: "warehouse-1",
  created_by_name: actor,
  created_at: "2026-11-15T10:18:00Z",
  updated_at: "2026-11-15T10:20:00Z",
  cancelled_by_name: cancelled ? actor : null,
  supplier: {
    id: "supplier-1",
    code: "NCC-008",
    name: "Công ty Cơ Khí Hoa Nam Test e3ac",
    status: "ACTIVE",
    version: 1,
  },
  note: "Kiểm tra số lượng và tình trạng hàng hóa trước khi nhập kho. Đối chiếu mã sản phẩm với chứng từ nhà cung cấp. ".repeat(
    10,
  ),
  misa_accounting: planned
    ? {
        state: "SENT",
        available_actions: ["EDIT_HEADER", "SAVE_AND_RESUBMIT"],
        connection: { id: "ha-noi", name: "MISA Hà Nội" },
        header: {
          supplier_name: "NCC0001 · Đông Thành",
          supplier_linked: true,
        },
        lines: [],
        events: [],
        sent_at: "2026-12-18T03:20:00Z",
      }
    : undefined,
  lines: empty ? [] : planned ? plannedLines : [line],
  operation_history: [
    {
      id: "create",
      action: "CREATE",
      actor_name: actor,
      occurred_at: "2026-11-15T10:18:00Z",
      note: "Khởi tạo phiếu nhập kho.",
    },
    {
      id: "finish",
      action: cancelled ? "CANCEL" : status === "POSTED" ? "POST" : "EDIT",
      actor_name: actor,
      occurred_at: "2026-11-15T10:20:00Z",
      note: cancelled
        ? "Nhập nhầm nhà cung cấp."
        : "Đã kiểm tra thông tin phiếu.",
    },
  ],
};
// Only the read transport is replaced: production hooks, normalizers and drawer render unchanged.
http.get = async (url) => {
  if (url === "/inbound-documents/receipt-1") return detail as never;
  return [] as never;
};
const reject = (code: string, message: string) => {
  throw createMockAxiosError({
    status: 422,
    data: { success: false, message, error_code: code },
  });
};
http.post = async (url, body) => {
  if (url === "/scan/classify")
    reject("RESOURCE_NOT_FOUND", "Không tìm thấy mã.");
  if (url.endsWith("/scan-import/check"))
    return (body as { codes: string[] }).codes
      .filter((code) => code === "KP90A1-OLD")
      .map((code) => ({
        code,
        status: "REGISTERED",
        doc_no: "NK00120",
      })) as never;
  const { code_value, qty, lot_no } = body as {
    code_value: string;
    qty: number;
    lot_no?: string;
  };
  const sku = /SKU=([^|]+)/.exec(code_value)?.[1] ?? "KP 90A1";
  const target = plannedLines.find((row) => row.sku_code === sku);
  if (!target)
    return reject("WRONG_SKU", "SKU trong mã không khớp phiếu.") as never;
  if (target.scanned_qty + qty > target.qty_document)
    reject("SCAN_EXCEEDS_REQUIRED", "Số lượng quét vượt số lượng yêu cầu.");
  target.scanned_qty += qty;
  detail.version += 1;
  return {
    version: detail.version,
    line_id: target.id,
    sku_code: target.sku_code,
    item_unique: /ITEM=([^|]+)/.exec(code_value)?.[1] ?? code_value,
    lot_no,
    stock_effect: "NONE",
  } as never;
};
http.postWithMeta = async () => {
  detail.status = "POSTED";
  for (const row of plannedLines) row.posted_qty = row.scanned_qty;
  return {
    data: {
      id: "receipt-1",
      status: "POSTED",
      doc_no: detail.doc_no,
      version: detail.version + 1,
      movements: [{ id: "mv-1", movement_no: "MV-20261218-0001" }],
    },
    meta: { request_id: "req-1" },
  } as never;
};
http.getPage = async (url) =>
  ({
    data:
      url === "/warehouses"
        ? [
            {
              id: "warehouse-1",
              name: "Kho tổng Hoa Nam",
              code: "KHO-TONG-HN",
              status: "ACTIVE",
            },
          ]
        : url.includes("scan-entries") && planned && !empty
          ? plannedEntries
          : url.includes("scan-entries") && !empty
            ? [
                {
                  id: "entry-1",
                  inbound_line_id: "line-1",
                  item_id: "item-1",
                  item_code: longCodes ? "QR-COMP-20261112-027" : "DCMY155-001",
                  sku_code: line.sku_code,
                  sku_name: line.product_name,
                  quantity: 1,
                  scan_source: "CAMERA_OR_MANUAL_CODE",
                  status: "ACTIVE",
                  created_at: "2026-11-15T10:19:00Z",
                },
              ]
            : [],
    meta: {
      total: 0,
      current_page: 1,
      per_page: 200,
      last_page: 1,
      evidence_status: "NOT_REQUIRED",
      requires_evidence: false,
    },
  }) as never;
const client = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});
createRoot(document.getElementById("root")!).render(
  <AppThemeProvider>
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <div className="hn-system-shell">
          <InboundScanModal
            documentId="receipt-1"
            onClose={() => {}}
            onEdit={() => {}}
            onReverse={() => {}}
          />
          <Toaster />
        </div>
      </MemoryRouter>
    </QueryClientProvider>
  </AppThemeProvider>,
);
