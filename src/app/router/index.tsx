import { AccountLandingPage } from "@/modules/auth/pages/AccountLandingPage";
/* eslint-disable react-refresh/only-export-components */
import { Suspense, type ReactNode } from "react";
import { createBrowserRouter, Navigate, useLocation } from "react-router-dom";
import { ProtectedRoute } from "@/app/router/ProtectedRoute";
import { LoginRoute } from "@/app/router/LoginRoute";
import { AuthRouteBoundary } from "@/app/router/AuthRouteBoundary";
import { RequirePermission } from "@/app/router/RequirePermission";
import { resolveRouteEntryPermission } from "@/app/router/access";
import { RouteLoadingSkeleton } from "@/app/router/RouteLoadingSkeleton";
import { PageLoadBoundary } from "@/app/router/PageLoadBoundary";
import { PageSkeleton } from "@/shared/components/ui-states/PageSkeleton";
import { CoordinatedLoadingBoundary } from "@/shared/ui/loading/CoordinatedLoadingBoundary";
import { ROUTES } from "@/shared/constants/routes";
// Mọi màn khai báo MỘT LẦN ở route-components.ts (router và route-preload dùng
// chung). Chúng là `lazyRoute`: vẫn tách chunk như `React.lazy`, nhưng khi chunk
// ĐÃ được nạp trước thì render THẲNG, không treo Suspense — xem lazy-route.tsx
// để biết vì sao điều đó cắt ~300 ms khỏi mỗi lần F5.
import {
  CustomerListPage,
  PartnerGroupListPage,
  AuditLogsPage,
  CatalogMasterScreen,
  ChangePasswordPage,
  DashboardPage,
  DefectMasterScreen,
  ForgotPasswordPage,
  FoundationCatalogPage,
  IamRolePermissionScreen,
  IamUsersGd1Page,
  ImportQualityReportPage,
  InboundPage,
  InventoryFlowReportPage,
  InventoryPage,
  LoginPage,
  MainLayout,
  NoPermissionPage,
  NotFoundPage,
  NotificationsPage,
  OutboundFlowReportPage,
  PrivacyPolicyPage,
  OutboundPage,
  PackingLabelReportPage,
  PhysicalCodesPage,
  MfaSetupPage,
  ProfilePage,
  PutawayPage,
  PvAdminPage,
  PvCatalogPage,
  PvProductCatalogPage,
  PvOrdersPage,
  PvCustomersPage,
  PvQuoteRequestsPage,
  PvFulfillmentPage,
  RecipientReportPage,
  ReversalPage,
  SkuMasterScreen,
  SupplierListPage,
  SalesInvoiceListPage,
  StockReconcileReportPage,
  TraceabilityReportPage,
  TrayOverviewPage,
  WarehouseConfigScreen,
  WarrantyComponentIssueListPage,
  WarrantyPage,
  WarrantyReportPage,
} from "@/app/router/route-components";

/**
 * Cổng loading dùng chung cho mọi route.
 *
 * `CoordinatedLoadingBoundary` theo dõi các read đang hoạt động của React Query;
 * `PageLoadBoundary` bên trong bổ sung các request HTTP trực tiếp (không qua Query)
 * trong lúc trang còn tải ban đầu. MainLayout truyền `coordinate = false`: shell
 * vẫn tương tác được, mỗi màn tự sở hữu một nhóm loading của mình.
 */
function withPageLoader(node: ReactNode, coordinate = true) {
  const skeleton = <RouteLoadingSkeleton />;
  const content = (
    <Suspense fallback={<PageSkeleton>{skeleton}</PageSkeleton>}>
      <PageLoadBoundary>{node}</PageLoadBoundary>
    </Suspense>
  );
  return coordinate ? (
    <CoordinatedLoadingBoundary fallback={skeleton}>
      {content}
    </CoordinatedLoadingBoundary>
  ) : (
    content
  );
}

/** Màn auth giữ nền kho trong lúc chờ, thay cho skeleton sáng dùng chung. */
function withAuthLoader(node: ReactNode) {
  return <AuthRouteBoundary>{node}</AuthRouteBoundary>;
}

function routeEl(path: string, node: ReactNode) {
  return (
    <RequirePermission permission={resolveRouteEntryPermission(path)}>
      {withPageLoader(node)}
    </RequirePermission>
  );
}

function DashboardCanonicalRoute() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);

  // /dashboard legacy không còn là một màn hợp lệ. Mọi lối vào Tổng quan đều
  // canonical về MAP-01, đồng thời giữ các query khác (ví dụ state=... cho QA).
  if (params.get("screen") !== "MAP-01") {
    params.set("screen", "MAP-01");
    return <Navigate to={`${ROUTES.DASHBOARD}?${params.toString()}`} replace />;
  }

  return routeEl(ROUTES.DASHBOARD, <DashboardPage />);
}

/**
 * RPT-08 đã gộp vào "Lịch sử & truy vết". Dấu trang và liên kết cũ vẫn mở được,
 * giữ nguyên mọi tham số; quyền do route đích kiểm tra.
 */
function HistoryReportRedirect() {
  const params = new URLSearchParams(useLocation().search);
  params.set("screen", "RPT-03");
  return (
    <Navigate
      to={`${ROUTES.REPORTS_TRACEABILITY}?${params.toString()}`}
      replace
    />
  );
}

export const router = createBrowserRouter([
  {
    element: <LoginRoute />,
    children: [{ path: ROUTES.LOGIN, element: withAuthLoader(<LoginPage />) }],
  },
  { path: ROUTES.PV_CATALOG, element: withPageLoader(<PvCatalogPage />) },
  // Chính sách bảo mật Hoa Nam Scanner — PUBLIC như PV_CATALOG: App Store
  // reviewer mở https://khohoanamfe.lptech.info.vn/chinh-sach-bao-mat trực
  // tiếp, không qua ProtectedRoute/LoginRoute.
  {
    path: ROUTES.PRIVACY_POLICY,
    element: withPageLoader(<PrivacyPolicyPage />),
  },
  {
    path: ROUTES.CHANGE_PASSWORD,
    element: withAuthLoader(<ChangePasswordPage />),
  },
  {
    path: ROUTES.FORGOT_PASSWORD,
    element: withAuthLoader(<ForgotPasswordPage />),
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        path: ROUTES.HOME,
        // The shell stays interactive; each actual screen owns one loading group.
        element: withPageLoader(<MainLayout />, false),
        children: [
          {
            index: true,
            element: <AccountLandingPage />,
          },
          {
            path: ROUTES.AUDIT_LOGS,
            element: routeEl(ROUTES.AUDIT_LOGS, <AuditLogsPage />),
          },
          {
            path: ROUTES.NOTIFICATIONS,
            element: routeEl(ROUTES.NOTIFICATIONS, <NotificationsPage />),
          },
          {
            path: ROUTES.DASHBOARD,
            element: <DashboardCanonicalRoute />,
          },
          {
            path: ROUTES.IAM_USERS,
            element: routeEl(ROUTES.IAM_USERS, <IamUsersGd1Page />),
          },
          {
            path: ROUTES.IAM_USER_CREATE,
            element: routeEl(
              ROUTES.IAM_USER_CREATE,
              <IamUsersGd1Page openCreateOnMount />,
            ),
          },
          {
            path: ROUTES.IAM_ROLES,
            element: routeEl(ROUTES.IAM_ROLES, <IamRolePermissionScreen />),
          },
          {
            path: ROUTES.MASTER_DATA,
            element: routeEl(
              ROUTES.MASTER_DATA,
              <div className="hn-mvp-source-screen">
                <SkuMasterScreen />
              </div>,
            ),
          },
          {
            path: ROUTES.SKU_CREATE,
            element: routeEl(
              ROUTES.SKU_CREATE,
              <div className="hn-mvp-source-screen">
                <SkuMasterScreen openCreateOnMount />
              </div>,
            ),
          },
          {
            path: ROUTES.CATALOG_MASTER,
            element: routeEl(ROUTES.CATALOG_MASTER, <CatalogMasterScreen />),
          },
          {
            path: ROUTES.SUPPLIERS,
            element: routeEl(ROUTES.SUPPLIERS, <SupplierListPage />),
          },
          {
            path: ROUTES.SALES_INVOICES,
            element: routeEl(ROUTES.SALES_INVOICES, <SalesInvoiceListPage />),
          },
          {
            path: ROUTES.PV_ORDERS,
            element: routeEl(ROUTES.PV_ORDERS, <PvOrdersPage />),
          },
          {
            path: ROUTES.PV_CUSTOMERS,
            element: routeEl(ROUTES.PV_CUSTOMERS, <PvCustomersPage />),
          },
          {
            path: ROUTES.PV_QUOTE_REQUESTS,
            element: routeEl(ROUTES.PV_QUOTE_REQUESTS, <PvQuoteRequestsPage />),
          },
          {
            path: ROUTES.PV_FULFILLMENT,
            element: routeEl(ROUTES.PV_FULFILLMENT, <PvFulfillmentPage />),
          },
          {
            path: ROUTES.PV_PRODUCT_CATALOG,
            element: routeEl(
              ROUTES.PV_PRODUCT_CATALOG,
              <PvProductCatalogPage />,
            ),
          },
          {
            path: ROUTES.WAREHOUSE_CONFIG,
            element: routeEl(
              ROUTES.WAREHOUSE_CONFIG,
              <WarehouseConfigScreen />,
            ),
          },
          {
            path: ROUTES.AGENCIES,
            element: routeEl(
              ROUTES.AGENCIES,
              <div className="hn-mvp-source-screen">
                <CustomerListPage />
              </div>,
            ),
          },
          {
            path: ROUTES.AGENCY_CREATE,
            element: routeEl(
              ROUTES.AGENCY_CREATE,
              <div className="hn-mvp-source-screen">
                <CustomerListPage openCreateOnMount />
              </div>,
            ),
          },
          {
            path: ROUTES.PARTNER_GROUPS,
            element: routeEl(
              ROUTES.PARTNER_GROUPS,
              <div className="hn-mvp-source-screen">
                <PartnerGroupListPage />
              </div>,
            ),
          },
          {
            path: ROUTES.DEFECTS,
            element: routeEl(
              ROUTES.DEFECTS,
              <div className="hn-mvp-source-screen">
                <DefectMasterScreen />
              </div>,
            ),
          },
          {
            path: ROUTES.DEFECT_CREATE,
            element: routeEl(
              ROUTES.DEFECT_CREATE,
              <div className="hn-mvp-source-screen">
                <DefectMasterScreen openCreateOnMount />
              </div>,
            ),
          },
          {
            path: ROUTES.SCAN,
            element: routeEl(ROUTES.SCAN, <PhysicalCodesPage />),
          },
          {
            path: ROUTES.INBOUND,
            element: routeEl(ROUTES.INBOUND, <InboundPage />),
          },
          {
            path: ROUTES.PUTAWAY,
            element: routeEl(ROUTES.PUTAWAY, <PutawayPage />),
          },
          {
            path: ROUTES.PUTAWAY_TRAYS,
            element: routeEl(ROUTES.PUTAWAY_TRAYS, <TrayOverviewPage />),
          },
          {
            path: ROUTES.OUTBOUND,
            element: routeEl(ROUTES.OUTBOUND, <OutboundPage />),
          },
          {
            path: ROUTES.INVENTORY,
            element: routeEl(ROUTES.INVENTORY, <InventoryPage />),
          },
          {
            path: ROUTES.WARRANTY,
            element: routeEl(ROUTES.WARRANTY, <WarrantyPage />),
          },
          {
            path: ROUTES.WARRANTY_COMPONENT_ISSUES,
            element: routeEl(
              ROUTES.WARRANTY_COMPONENT_ISSUES,
              <WarrantyComponentIssueListPage />,
            ),
          },
          {
            path: ROUTES.REVERSE,
            element: routeEl(ROUTES.REVERSE, <ReversalPage />),
          },
          {
            path: ROUTES.REPORTS_INVENTORY_FLOW,
            element: routeEl(
              ROUTES.REPORTS_INVENTORY_FLOW,
              <InventoryFlowReportPage />,
            ),
          },
          {
            path: ROUTES.REPORTS_OUTBOUND_FLOW,
            element: routeEl(
              ROUTES.REPORTS_OUTBOUND_FLOW,
              <OutboundFlowReportPage />,
            ),
          },
          {
            path: ROUTES.REPORTS_STOCK_RECONCILE,
            element: routeEl(
              ROUTES.REPORTS_STOCK_RECONCILE,
              <StockReconcileReportPage />,
            ),
          },
          {
            path: ROUTES.REPORTS_TRACEABILITY,
            element: routeEl(
              ROUTES.REPORTS_TRACEABILITY,
              <TraceabilityReportPage />,
            ),
          },
          {
            path: ROUTES.REPORTS_IMPORT_QUALITY,
            element: routeEl(
              ROUTES.REPORTS_IMPORT_QUALITY,
              <ImportQualityReportPage />,
            ),
          },
          {
            path: ROUTES.REPORTS_PACKING_LABEL,
            element: routeEl(
              ROUTES.REPORTS_PACKING_LABEL,
              <PackingLabelReportPage />,
            ),
          },
          {
            path: ROUTES.REPORTS_WARRANTY,
            element: routeEl(ROUTES.REPORTS_WARRANTY, <WarrantyReportPage />),
          },
          {
            path: ROUTES.REPORTS_RECIPIENT,
            element: routeEl(ROUTES.REPORTS_RECIPIENT, <RecipientReportPage />),
          },
          {
            path: ROUTES.REPORTS_PENDING_EVIDENCE,
            element: <HistoryReportRedirect />,
          },
          // REQ-017: màn demo /component-catalog là công cụ nội bộ cho DEV —
          // không đăng ký route ở bản production (access.ts + menu.tsx gate
          // cùng điều kiện để giữ contract menu ↔ ROUTE_PERMISSIONS).
          ...(import.meta.env.DEV
            ? [
                // Part 3 Vuexy sync: catalog antd cũ đã xoá — /component-catalog
                // (REQ-017, công cụ BA/QA) redirect về golden catalog canonical.
                {
                  path: ROUTES.COMPONENT_CATALOG,
                  element: <Navigate to={ROUTES.UI_FOUNDATION} replace />,
                },
                // Golden catalog của design system (docs/ui/vuexy-sync/10) —
                // DEV-only, dùng đúng production exports.
                {
                  path: ROUTES.UI_FOUNDATION,
                  element: routeEl(
                    ROUTES.UI_FOUNDATION,
                    <FoundationCatalogPage />,
                  ),
                },
              ]
            : []),
          {
            path: ROUTES.PV_ADMIN,
            element: routeEl(ROUTES.PV_ADMIN, <PvAdminPage />),
          },
          {
            path: ROUTES.PROFILE,
            element: routeEl(ROUTES.PROFILE, <ProfilePage />),
          },
          {
            // WWHN-SEC-08 — tu phuc vu, KHONG bao routeEl: dung mot vai tro bi
            // chan boi EnforceMfaEnrollment moi can vao day, nen doi them quyen
            // se tao vong lap "khong vao duoc vi chua dang ky, khong dang ky
            // duoc vi khong vao duoc".
            path: ROUTES.MFA_SETUP,
            element: withPageLoader(<MfaSetupPage />),
          },
          // 403 nằm TRONG MainLayout: người dùng đã đăng nhập nên phải giữ
          // sidebar/topbar để đi tiếp, thay vì mắc kẹt ở một trang trống.
          {
            path: ROUTES.NO_PERMISSION,
            element: withPageLoader(<NoPermissionPage />),
          },
          // 404 giữ nguyên trong shell và sau ProtectedRoute.
          { path: "*", element: withPageLoader(<NotFoundPage />) },
        ],
      },
    ],
  },
]);
