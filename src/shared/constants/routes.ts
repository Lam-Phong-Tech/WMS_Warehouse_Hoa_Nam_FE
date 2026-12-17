export const ROUTES = {
  HOME: "/",
  LOGIN: "/login",
  CHANGE_PASSWORD: "/change-password",
  FORGOT_PASSWORD: "/forgot-password",
  PROFILE: "/profile",
  // WWHN-SEC-08 — tu dang ky xac thuc hai buoc.
  MFA_SETUP: "/profile/mfa",
  NOTIFICATIONS: "/notifications",

  // 00 · Tổng quan
  DASHBOARD: "/dashboard",

  // 01 · Hệ thống & danh mục (HN_WMS_Wireframe_MVP.html)
  IAM_USERS: "/system/users",
  IAM_USER_CREATE: "/system/users/new",
  IAM_ROLES: "/system/roles",
  MASTER_DATA: "/master-data/skus",
  SKU_CREATE: "/master-data/skus/new",
  CATALOG_MASTER: "/master-data/catalog",
  SUPPLIERS: "/master-data/suppliers",
  /** SAL-01 — toa hàng (đơn bán có giá, KM, CK, cước, công nợ). */
  SALES_INVOICES: "/sales/invoices",
  /**
   * MST-PV-01 — danh mục sản phẩm hiển thị trên App PV (lưới thẻ có ảnh + nút
   * thêm sản phẩm). Đặt dưới `/master-data` chứ không phải `/pv-admin`: đây là
   * màn DANH MỤC người quản kho dùng hằng ngày, còn `/pv-admin` là bàn quản trị
   * master của App PV (ngành nghề / thẻ / quy tắc gợi ý).
   */
  PV_PRODUCT_CATALOG: "/master-data/pv-products",
  /** Zalo mini app PV — đơn hàng, khách hàng, yêu cầu tư vấn, điểm nhận & giao hàng. */
  PV_ORDERS: "/zalo-pv/orders",
  PV_CUSTOMERS: "/zalo-pv/customers",
  PV_QUOTE_REQUESTS: "/zalo-pv/quote-requests",
  PV_FULFILLMENT: "/zalo-pv/fulfillment",
  WAREHOUSE_CONFIG: "/master-data/warehouse",
  AGENCIES: "/master-data/agencies",
  AGENCY_CREATE: "/master-data/agencies/new",
  DEFECTS: "/master-data/defects",
  DEFECT_CREATE: "/master-data/defects/new",
  SCAN: "/scan",
  NFC: "/nfc",

  // 02 · Nhập kho
  INBOUND: "/inbound",
  INBOUND_QR_LABELS: "/inbound/qr-labels",
  PUTAWAY: "/putaway",
  /** PTW-OVERVIEW — màn tổng quan khay chỉ để XEM trạng thái (read-only). */
  PUTAWAY_TRAYS: "/putaway/trays",

  // Remaining WMS modules
  OUTBOUND: "/outbound",
  INVENTORY: "/inventory",
  // Không có route kiểm kê trong MVP.
  //
  // THẨM QUYỀN (đọc kỹ trước khi trích lại ở nơi khác — WWHN-242/FE242-P2-03):
  // rule này được enforce bởi **REQ-SRS-037 ("Must")** trong SRS/FRD v1.12 đã được
  // adopt tại WWHN-334, kèm AC-SRS-037 + BR-NOSTK-01..03, và được ERD §0.1 xác nhận
  // ("không tạo Stocktake_Session/Snapshot/Count/Variance_Line/Adjustment").
  // `DEC-NO-STOCKTAKE-001` chỉ là **nhãn decision-source** trong bảng Decision Records
  // (SRS §2): Decision Record formal của nó là WWHN-25, và WWHN-25 vẫn FORMAL APPROVAL
  // PENDING. Vì vậy KHÔNG được trích `DEC-NO-STOCKTAKE-001` như một Decision ID
  // standalone đã được duyệt — trích như vậy là nói quá thẩm quyền. Guard chống hồi quy:
  // scripts/verify-wwhn-242-closure.mjs (check "no-stocktake citation").
  WARRANTY: "/warranty",
  WARRANTY_COMPONENT_ISSUES: "/warranty/component-issues",
  REVERSE: "/reverse",
  // Báo cáo vận hành — mỗi mục là MỘT trang riêng trong sidebar (không còn
  // gộp vào 1 route "/reports" với tab bar nội trang — phản hồi người dùng
  // 2026-08-30). Thứ tự khớp RPT-01..RPT-08 ở nav-data.ts.
  // RPT-01 giữ nguyên path lịch sử (deep-link / guard đang trỏ vào đây)
  // nhưng từ 2026-09-06 chỉ còn phần NHẬP; phần XUẤT tách sang route dưới.
  REPORTS_INVENTORY_FLOW: "/reports/inventory-flow",
  REPORTS_OUTBOUND_FLOW: "/reports/outbound-flow",
  REPORTS_STOCK_RECONCILE: "/reports/stock-reconcile",
  REPORTS_TRACEABILITY: "/reports/traceability",
  REPORTS_IMPORT_QUALITY: "/reports/import-quality",
  REPORTS_PACKING_LABEL: "/reports/packing-label",
  REPORTS_WARRANTY: "/reports/warranty",
  REPORTS_RECIPIENT: "/reports/recipient",
  REPORTS_PENDING_EVIDENCE: "/reports/pending-evidence",
  COMPONENT_CATALOG: "/component-catalog",
  UI_FOUNDATION: "/ui-foundation",

  // Organization & Employee Management
  ORG_UNITS: "/org-units",
  EMPLOYEE_ASSIGNMENTS: "/employee-assignments",
  USER_ROLE_SCOPES: "/user-role-scopes",

  // 07 · App PV (SRS §3: "Người xem App PV" là actor ẩn danh, read-only)
  // SCR-PV-01 nằm NGOÀI ProtectedRoute — xem app/router/index.tsx. Không đặt
  // dưới prefix nội bộ nào để link chia sẻ ra ngoài ngắn và ổn định.
  // SCR-PV-02 (chi tiết sản phẩm) đã gỡ bỏ 07/09/2026.
  PV_CATALOG: "/pv",
  /** Chính sách bảo mật Hoa Nam Scanner — trang CÔNG KHAI ngoài ProtectedRoute
   * (App Store / reviewer mở không cần đăng nhập). URL cụ thể:
   * https://khohoanamfe.lptech.info.vn/chinh-sach-bao-mat */
  PRIVACY_POLICY: "/chinh-sach-bao-mat",
  /** SCR-PV-ADM-01 — màn NỘI BỘ, gate pv.master.manage hoặc pv.publish. */
  PV_ADMIN: "/pv-admin",

  // Shared
  AUDIT_LOGS: "/audit-logs",
  NO_PERMISSION: "/errors/403",
} as const;

/** URL chuẩn duy nhất của màn Tổng quan MAP-01. */
export const DASHBOARD_CANONICAL = `${ROUTES.DASHBOARD}?screen=MAP-01` as const;

/** Open the warranty list with its overdue filter active. */
export const WARRANTY_OVERDUE_ROUTE = `${ROUTES.WARRANTY}?overdue=1` as const;

/** Open active SKUs that still need product information. */
export const SKU_PENDING_INFO_ROUTE =
  `${ROUTES.MASTER_DATA}?filter=pending_info` as const;
