import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http } from "@/shared/api/http";
import { AppThemeProvider } from "@/shared/ui/theme/AppThemeProvider";
import { initializeTheme } from "@/shared/ui/theme/theme.store";
import { useAuthStore } from "@/shared/store/auth.store";
import "@flaticon/flaticon-uicons/css/regular/rounded.css";
import "@/styles/hn-icon-font.css";
import "@/shared/ui/tokens/css-vars.css";
import "@/shared/ui/tokens/css-vars-dark.css";
import "@/shared/ui/tokens/operations.css";
import "@/app/layouts/system-shell.css";
import "@/index.css";
import "@/styles/hn-wms-page-normalize.css";
import "@/styles/hn-wms-source-screen.css";
import "@/shared/ui/operations-ui.css";
import "@/styles/hn-responsive.css";
import "@/styles/hn-motion.css";
import type { MockApi } from "./sample";

/**
 * Mở một màn bằng dữ liệu giả lập: `index.html?screen=inbound`.
 * Mỗi tệp cạnh đây xuất một `…Api` cho nhóm endpoint của nó.
 */
const mocks = import.meta.glob<Record<string, MockApi>>("./*.ts", {
  eager: true,
});
const query = new URLSearchParams(window.location.search);
const api: Required<MockApi> = { get: {}, page: {}, empty: {} };
// Hai màn có thể đọc cùng một API: dữ liệu của màn đang mở được dùng.
const own = (path: string) => path === `./${query.get("screen")}.ts`;
for (const [, module] of Object.entries(mocks).sort(
  ([a], [b]) => Number(own(a)) - Number(own(b)),
))
  for (const [name, value] of Object.entries(module))
    if (name.endsWith("Api")) {
      Object.assign(api.get, value.get);
      Object.assign(api.page, value.page);
      Object.assign(api.empty, value.empty);
    }

/** `state=empty|error|loading` để xem các trạng thái còn lại. */
const state = query.get("state");

const answer = async (
  table: Required<MockApi>["get"],
  url: string,
  params: Record<string, unknown>,
  empty: unknown,
) => {
  if (state === "loading") return new Promise(() => undefined);
  if (state === "error") throw new Error("Máy chủ giả lập báo lỗi");
  if (state === "empty") return api.empty[url] ?? empty;
  const handler = table[url];
  if (!handler) {
    console.info(`[mock] chưa có dữ liệu cho ${url}`);
    return empty;
  }
  return handler(params);
};

http.get = ((url: string, config?: { params?: Record<string, unknown> }) =>
  answer(api.get, url, config?.params ?? {}, { rows: [] })) as typeof http.get;
http.getPage = ((url: string, config?: { params?: Record<string, unknown> }) =>
  answer(api.page, url, config?.params ?? {}, {
    data: [],
    meta: { current_page: 1, last_page: 1, total: 0, per_page: 200 },
  })) as typeof http.getPage;

initializeTheme();
useAuthStore.setState({
  isSuperAdmin: true,
  isProfileLoaded: true,
  isAuthenticated: true,
  user: { id: 1, name: "Người dùng thử", email: "test@example.test" } as never,
  profile: { name: "Người dùng thử", email: "test@example.test" } as never,
  permissionCodes: ["report.view", "report.export"],
});

const pages = import.meta.glob<{ default: React.ComponentType }>([
  "/src/modules/reports/pages/*Page.tsx",
  "/src/modules/dashboard/pages/DashboardPage.tsx",
]);
const SCREENS: Record<string, string> = {
  overview: "/src/modules/dashboard/pages/DashboardPage.tsx",
  inbound: "/src/modules/reports/pages/InventoryFlowReportPage.tsx",
  outbound: "/src/modules/reports/pages/OutboundFlowReportPage.tsx",
  stock: "/src/modules/reports/pages/StockReconcileReportPage.tsx",
  history: "/src/modules/reports/pages/TraceabilityReportPage.tsx",
  warranty: "/src/modules/reports/pages/WarrantyReportPage.tsx",
  labels: "/src/modules/reports/pages/PackingLabelReportPage.tsx",
  imports: "/src/modules/reports/pages/ImportQualityReportPage.tsx",
};
const load = pages[SCREENS[query.get("screen") ?? "inbound"]];
const screen = createElement((await load()).default);

const client = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

createRoot(document.getElementById("root")!).render(
  <AppThemeProvider>
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[query.get("path") ?? "/reports"]}>
        <div className="hn-system-shell" style={{ minHeight: "100vh" }}>
          <main
            className="hn-mvp-screen"
            style={{ minHeight: "100vh", background: "var(--ops-canvas)" }}
          >
            {screen}
          </main>
        </div>
      </MemoryRouter>
    </QueryClientProvider>
  </AppThemeProvider>,
);
