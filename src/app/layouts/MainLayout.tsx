import { AccountPreferencesProvider } from "@/app/providers/AccountPreferencesProvider";
/**
 * MainLayout — shell vận hành trên UiAppShell (Part 4 shell swap).
 *
 * SEC-RBAC-01 ĐÓNG TẠI ĐÂY: layout LUÔN render <Outlet/> — không còn
 * renderMvpScreen theo ?screen= (cơ chế cũ mount màn nghiệp vụ NGOÀI
 * RequirePermission của route đích). ?screen= chỉ còn 2 vai trò hợp lệ:
 * (1) tiêu đề header (resolveScreenMeta), (2) deep-link do CHÍNH page đích
 * xử lý sau khi đã qua guard (WAR-02, IN-02, MST-02…).
 *
 * Các class `hn-mvp-app/aside/main/screen` giữ làm test-hook (E2E wwhn-144) —
 * style nằm hoàn toàn trong UiAppShell/sx token.
 */
import { useEffect, useState, type CSSProperties } from "react";
import { useLocation } from "react-router-dom";
import { KeepAliveOutlet } from "@/app/layouts/KeepAliveOutlet";
import { SideNav } from "@/app/layouts/SideNav";
import { AppTopbar } from "@/app/layouts/topbar/AppTopbar";
import { AppPageHeader } from "@/app/layouts/AppPageHeader";
import { WarehousePausedBanner } from "@/app/layouts/WarehousePausedBanner";
import { useMe } from "@/modules/auth/hooks/use-me";
import { useNotificationSocket } from "@/modules/notifications/hooks/useNotificationSocket";
import { useWarehouseRealtime } from "@/shared/realtime/use-warehouse-realtime";
import { Loading } from "@/shared/components";
import {
  AUTH_BASELINE,
  Box,
  Drawer,
  SPACING,
  UiAppShell,
  useMediaQuery,
} from "@/shared/ui";
import { OPERATIONS_COLORS } from "@/shared/ui/tokens";
import { useAuthStore } from "@/shared/store/auth.store";
import { ROUTES } from "@/shared/constants/routes";
import { queryClient } from "@/app/providers/query-client";
import { preloadCommonRoutesWhenIdle } from "@/app/router/route-preload";
import { PinnedSidebarContext } from "@/shared/ui/layout/pinned-sidebar-context";

/**
 * Màn TỰ dựng header riêng nên shell không render `AppPageHeader` — nếu không
 * sẽ có hai tiêu đề chồng nhau. Phần lớn là bản port 1:1 từ mockup đã chốt
 * (Tổng quan vận hành + TRỌN BỘ 8 màn Báo cáo), header của chúng mang thêm
 * eyebrow "BÁO CÁO VẬN HÀNH · RPT-xx", chip và nút riêng.
 * Cấu hình kho, tồn kho và phiếu đảo dùng AppPageHeader ngay trong trang để gắn nút thao tác vào header.
 *
 * Khai báo ở đây, KHÔNG giấu header bằng CSS của trang: CSS chỉ có hiệu lực khi
 * trang đã tải xong, nên lúc tải lại trang tiêu đề chung sẽ hiện ra rồi biến mất.
 *
 * DANH SÁCH NÀY PHẢI ĐỦ CẢ 8 ROUTE `/reports/*` — liệt kê đúng thứ tự sidebar
 * để soát cho dễ. Thiếu route nào thì chính route đó hiện HAI tiêu đề chồng
 * nhau (đã xảy ra với RPT-04 và RPT-06).
 */
const ROUTES_WITH_OWN_HEADER: string[] = [
  ROUTES.INBOUND,
  ROUTES.OUTBOUND,
  ROUTES.PUTAWAY,
  ROUTES.WARRANTY,
  ROUTES.WARRANTY_COMPONENT_ISSUES,
  ROUTES.NOTIFICATIONS,
  ROUTES.MASTER_DATA,
  ROUTES.SKU_CREATE,
  ROUTES.CATALOG_MASTER,
  ROUTES.AGENCIES,
  ROUTES.AGENCY_CREATE,
  ROUTES.PARTNER_GROUPS,
  ROUTES.DEFECTS,
  ROUTES.DEFECT_CREATE,
  ROUTES.SUPPLIERS,
  ROUTES.SALES_INVOICES,
  ROUTES.PROFILE,
  ROUTES.IAM_USERS,
  ROUTES.AUDIT_LOGS,
  ROUTES.WAREHOUSE_CONFIG,
  ROUTES.INVENTORY,
  ROUTES.REVERSE,
  ROUTES.PV_PRODUCT_CATALOG,
  // Nhóm Zalo mini app PV: trang tự dựng tiêu đề (kèm nút Làm mới); không cần
  // nhãn phạm vi dữ liệu của header chung.
  ROUTES.PV_ORDERS,
  ROUTES.PV_CUSTOMERS,
  ROUTES.PV_QUOTE_REQUESTS,
  ROUTES.PV_FULFILLMENT,
  ROUTES.DASHBOARD,
  // Tổng quan khay: panel "Sơ đồ khu vực khay" đóng vai trò header của trang.
  ROUTES.PUTAWAY_TRAYS,
  ROUTES.REPORTS_INVENTORY_FLOW,
  ROUTES.REPORTS_OUTBOUND_FLOW,
  ROUTES.REPORTS_STOCK_RECONCILE,
  ROUTES.REPORTS_TRACEABILITY,
  ROUTES.REPORTS_IMPORT_QUALITY,
  ROUTES.REPORTS_PACKING_LABEL,
  ROUTES.REPORTS_WARRANTY,
  ROUTES.REPORTS_RECIPIENT,
  ROUTES.REPORTS_PENDING_EVIDENCE,
];

/**
 * Màn dựng NGUYÊN KHỐI theo mockup: tự có `page-wrap` (padding 20/24/48) và
 * breadcrumb riêng. Bọc thêm padding + breadcrumb của shell sẽ làm lệch số đo
 * mockup và hiện breadcrumb hai lần — nên các trang này chạy full-bleed.
 */
const ROUTES_FULL_BLEED: string[] = [
  ROUTES.DASHBOARD,
  ROUTES.REPORTS_STOCK_RECONCILE,
  ROUTES.REPORTS_INVENTORY_FLOW,
  ROUTES.REPORTS_OUTBOUND_FLOW,
  ROUTES.REPORTS_TRACEABILITY,
  ROUTES.REPORTS_IMPORT_QUALITY,
  ROUTES.REPORTS_PACKING_LABEL,
  ROUTES.REPORTS_WARRANTY,
  ROUTES.REPORTS_PENDING_EVIDENCE,
];

const SIDEBAR_COLLAPSED_STORAGE_KEY = "hn-wms-sidebar-collapsed";
const SYSTEM_SIDEBAR_WIDTH = 300;

function readStoredSidebarCollapsed() {
  try {
    return localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function MainLayout() {
  const location = useLocation();
  // Shell geometry is shared by every route; navigation must not resize it.
  // Below lg (980px), use the same overlay drawer on every screen.
  const isDesktop = useMediaQuery((theme) => theme.breakpoints.up("lg"));
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const isProfileLoaded = useAuthStore((state) => state.isProfileLoaded);
  const { isLoading: isLoadingProfile } = useMe();
  useNotificationSocket();
  useWarehouseRealtime();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    readStoredSidebarCollapsed,
  );
  // PEEK: đang thu gọn mà rê chuột/focus vào rail thì sidebar bung TẠM (không
  // ghi nhớ, không xô nội dung). Trạng thái "ghim" vẫn là sidebarCollapsed.
  const [sidebarPeek, setSidebarPeek] = useState(false);
  // Đổi trang trên mobile → tự đóng drawer điều hướng.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- State follows a changed external input or route.
    setMobileNavOpen(false);
  }, [location.pathname, location.search]);

  // Sau khi shell đã lên và app rảnh: nạp dần chunk của các màn hay dùng, để lần
  // đầu bấm sang màn khác không phải nhìn skeleton chờ tải mã (xem route-preload.ts).
  useEffect(() => {
    return preloadCommonRoutesWhenIdle(
      () => queryClient.isFetching() > 0 || queryClient.isMutating() > 0,
    );
  }, []);

  // Màn ĐẦU TIÊN sau khi tải trang không chạy hiệu ứng chuyển trang: `main.tsx`
  // đặt `data-hn-first-load` trên <html>, `hn-motion.css` tắt animation khi còn
  // thuộc tính đó. Gỡ ngay sau khung hình đầu của shell, nên mọi lần điều hướng
  // SAU vẫn có hiệu ứng như cũ. Lý do: lúc F5 không có trang cũ nào để chuyển đi,
  // mà hiệu ứng thì bắt người dùng chờ thêm gần 0,3 giây sau khi đã có dữ liệu.
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        document.documentElement.removeAttribute("data-hn-first-load");
      });
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const persistSidebarCollapsed = (next: boolean) => {
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, next ? "1" : "0");
    } catch {
      // localStorage không khả dụng (ẩn danh) — giữ state trong phiên.
    }
  };
  const setCollapsed = (next: boolean) => {
    setSidebarPeek(false);
    setSidebarCollapsed(next);
    persistSidebarCollapsed(next);
  };
  /**
   * Nút tròn trong khối brand. Đang "he mở" mà bấm ⇒ GHIM MỞ luôn (đúng demo:
   * `setPersistentCollapsed(peeking ? false : !persistentlyCollapsed)`).
   */
  const toggleSidebar = () => {
    setCollapsed(sidebarPeek ? false : !sidebarCollapsed);
  };
  /** Bấm logo ở rail (hoặc bấm icon nhóm) ⇒ ghim mở lại. */
  const expandSidebar = () => setCollapsed(false);

  // KHÔNG đưa `?screen=` vào chuyển khoá trang: mọi màn deep-link
  // (WAR-02/03, IN-02/03, MST-02, COMP-01…) tự "tiêu thụ" query bằng
  // setSearchParams(..., { replace: true }) ngay sau khi mở overlay, lật
  // `screen` sang giá trị nền (WAR-01…). Nếu key đổi theo `screen`,
  // FreshPage remount ⇒ state của chính overlay vừa mở bị hủy — người dùng
  // thấy chi tiết hiện lên rồi biến mất, quay về trang danh sách
  // (bug WAR-03: "Xem hồ sơ bảo hành" mất drawer ngay sau khi mở).
  // Chi tiết overlay do chính trang đích sở hữu state; key chỉ cần pathname.
  const pageTransitionKey = location.pathname;
  // MAP-01 vẫn là marker riêng cho phần BODY của Tổng quan; riêng shell
  // (sidebar + topbar) dùng SystemHNWeb trên MỌI route để điều hướng không đổi skin.
  const isMapReferenceScreen = location.pathname === ROUTES.DASHBOARD;
  const systemShellStyle = {
    // Light mode phải giữ đúng palette SystemHNWeb đã chốt (ảnh/reference MAP-01).
    // Dark/System vẫn đổi thật nhờ light-dark() + color-scheme trên <html>.
    "--map-navy": AUTH_BASELINE.navy,
    "--map-cta": AUTH_BASELINE.cta,
    "--map-accent": "var(--ops-primary)",
    "--map-heading": "var(--ops-heading)",
    "--map-link": "var(--ops-link)",
    "--map-card": "var(--ops-surface)",
    "--map-pale": "var(--ops-pale)",
    "--map-line": "var(--ops-line)",
    "--map-ink": "var(--ops-text)",
    "--map-muted": "var(--ops-muted)",
    "--map-surface": "var(--ops-canvas)",
    "--map-success": "var(--ops-success)",
    "--map-sidebar-success": OPERATIONS_COLORS.dark.successText,
    "--map-warning": "var(--ops-warning)",
    "--map-danger": "var(--ops-danger)",
    "--map-white": AUTH_BASELINE.white,
    "--map-hero-mid": AUTH_BASELINE.heroMid,
    "--map-hero-end": AUTH_BASELINE.heroEnd,
    "--map-focus-ring": "var(--ops-focus-ring)",
    "--map-card-shadow": "var(--ops-shadow-card)",
  } as CSSProperties;
  const isFullBleed = ROUTES_FULL_BLEED.includes(location.pathname);
  const isProfilePage = location.pathname === ROUTES.PROFILE;
  const ownsHeader = ROUTES_WITH_OWN_HEADER.includes(location.pathname);
  const hideHeaderDetails = location.pathname === ROUTES.AUDIT_LOGS;

  if (isLoadingProfile && !isProfileLoaded) return <Loading />;

  return (
    <AccountPreferencesProvider>
      <UiAppShell
        className={
          isMapReferenceScreen
            ? "hn-system-shell hn-map-shell"
            : "hn-system-shell"
        }
        style={systemShellStyle}
        sidebarClassName="hn-system-sidebar"
        mainClassName={isMapReferenceScreen ? "hn-map-main" : undefined}
        collapsed={sidebarCollapsed}
        sidebarWidth={SYSTEM_SIDEBAR_WIDTH}
        sidebarHidden={!isDesktop}
        peek={sidebarPeek}
        onPeekChange={setSidebarPeek}
        sidebar={
          <SideNav
            // Lúc "he mở", nội dung sidebar hiển thị y như khi đang mở rộng.
            collapsed={sidebarCollapsed && !sidebarPeek}
            pinned={!sidebarCollapsed}
            onExpand={expandSidebar}
            onToggle={toggleSidebar}
          />
        }
        topbar={
          <AppTopbar
            showMenuButton={!isDesktop}
            onOpenMenu={() => setMobileNavOpen(true)}
            isDashboard={isMapReferenceScreen}
          />
        }
      >
        <Box
          sx={
            isFullBleed
              ? { display: "grid" }
              : { padding: `${SPACING.xl}px`, display: "grid", gap: 2 }
          }
        >
          {/*
           * Đặt TRÊN header trang: kho tạm dừng là trạng thái toàn hệ thống (BE đóng
           * băng mọi thao tác ghi), nên phải thấy được ở MỌI màn — không riêng màn
           * Cấu hình kho, vì chỗ người dùng gặp lỗi 409 lại là màn nhập/xuất/bảo hành.
           */}
          <WarehousePausedBanner />
          {ownsHeader ? null : (
            <AppPageHeader
              showEyebrow={
                location.pathname !== ROUTES.IAM_USERS &&
                location.pathname !== ROUTES.REVERSE &&
                !hideHeaderDetails
              }
              showDescription={
                location.pathname !== ROUTES.IAM_USERS &&
                location.pathname !== ROUTES.REVERSE &&
                !hideHeaderDetails
              }
              showContextBadges={
                location.pathname !== ROUTES.IAM_USERS &&
                location.pathname !== ROUTES.REVERSE &&
                !isProfilePage &&
                !hideHeaderDetails
              }
            />
          )}
          {/*
           * Trang KHÔNG keep-alive: key theo pathname → remount chạy lại
           * hiệu ứng chuyển màn (hn-page-transition). KHÔNG đưa cả search hay
           * `?screen=` vào key — remount theo query sẽ mất state của trang và
           * của overlay vừa mở (xem pageTransitionKey phía trên).
           * Nhóm báo cáo đi qua keep-alive (xem KeepAliveOutlet): màn đã mở
           * được giữ ẩn, quay lại là hiện ngay; display:none→block tự chạy lại
           * animation chuyển màn nên không mất hiệu ứng.
           */}
          <PinnedSidebarContext.Provider value={isDesktop && !sidebarCollapsed}>
            <KeepAliveOutlet
              transitionKey={pageTransitionKey}
              className="hn-mvp-screen hn-page-transition"
            />
          </PinnedSidebarContext.Provider>
        </Box>
      </UiAppShell>
      {!isDesktop ? (
        <Drawer
          open={mobileNavOpen}
          onClose={() => setMobileNavOpen(false)}
          slotProps={{
            paper: {
              className: "hn-system-drawer",
              style: systemShellStyle,
              sx: {
                width: `min(${SYSTEM_SIDEBAR_WIDTH}px, calc(100vw - 40px))`,
                maxWidth: "88vw",
                height: "100dvh",
                overflow: "hidden",
                color: "var(--map-white)",
                backgroundColor: "var(--map-navy)",
                backgroundImage:
                  'linear-gradient(180deg, color-mix(in srgb, var(--map-navy) 74%, transparent) 0%, color-mix(in srgb, var(--map-navy) 62%, transparent) 48%, color-mix(in srgb, var(--map-navy) 56%, transparent) 100%), url("/assets/systemhn/sidebar-warehouse-generated-fixed.webp")',
                backgroundRepeat: "no-repeat",
                backgroundPosition: "center top",
                backgroundSize: "cover",
                boxShadow:
                  "4px 0 18px color-mix(in srgb, var(--map-navy) 22%, transparent)",
              },
            },
          }}
        >
          <SideNav collapsed={false} />
        </Drawer>
      ) : null}
    </AccountPreferencesProvider>
  );
}
