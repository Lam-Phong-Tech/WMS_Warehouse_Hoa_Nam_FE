import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { renderWithProviders } from "@/test/test-utils";
import { cleanupTestState } from "@/test/setup";
import { API_ENDPOINTS } from "@/shared/api/endpoints";
import { http } from "@/shared/api/http";
import { useAuthStore } from "@/shared/store/auth.store";

// Bộ thiết lập chung thay useCan bằng hàm luôn cho phép; ở đây cần hàm thật.
vi.unmock("@/modules/auth/utils/permission");
vi.mock("@/shared/api/http", () => ({
  http: { get: vi.fn(), getPage: vi.fn(), post: vi.fn() },
}));

import HistoryReport from "./HistoryReport";

const called = () =>
  [vi.mocked(http.get), vi.mocked(http.getPage)].flatMap((mock) =>
    mock.mock.calls.map(([url]) => String(url)),
  );
const signIn = (...permissionCodes: string[]) =>
  useAuthStore.setState({ permissionCodes, isSuperAdmin: false });

describe("Lịch sử và truy vết theo quyền", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(http.get).mockResolvedValue({ rows: [] });
    vi.mocked(http.getPage).mockResolvedValue({ data: { rows: [] } } as never);
  });
  afterEach(() => cleanupTestState());

  it("chỉ có quyền lịch sử: mở phần chứng từ, không gọi API truy vết", async () => {
    signIn("report.io_history.view");
    renderWithProviders(<HistoryReport />);
    expect(
      await screen.findByPlaceholderText(/Tìm mã chứng từ/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    expect(called()).toContain(API_ENDPOINTS.REPORTS_INVENTORY_LEDGER);
    expect(called()).not.toContain(API_ENDPOINTS.REPORTS_MOVEMENT_TRACE);
  });

  it("chỉ có quyền truy vết: mở phần mã hàng, không gọi API lịch sử hay tồn kho", async () => {
    signIn("report.traceability.view");
    renderWithProviders(<HistoryReport />);
    await waitFor(() =>
      expect(called()).toContain(API_ENDPOINTS.REPORTS_MOVEMENT_TRACE),
    );
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    expect(called()).not.toContain(API_ENDPOINTS.REPORTS_INVENTORY_LEDGER);
    expect(called()).not.toContain(API_ENDPOINTS.REPORTS_DOCUMENT_HISTORY);
    expect(called()).not.toContain(API_ENDPOINTS.REPORTS_XNT_ENHANCED);
  });

  it("đủ hai quyền: có hai tab và mở đúng tab theo liên kết", async () => {
    signIn("report.io_history.view", "report.traceability.view");
    renderWithProviders(<HistoryReport />, [
      "/reports/traceability?tab=items&screen=RPT-03",
    ]);
    expect(
      await screen.findByRole("tab", { name: "Theo mã hàng" }),
    ).toHaveAttribute("aria-selected", "true");
    expect(
      screen.getByRole("tab", { name: "Theo chứng từ" }),
    ).toBeInTheDocument();
  });

  it("không có quyền nào: nói rõ và không gọi API", () => {
    signIn();
    renderWithProviders(<HistoryReport />);
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(called()).toEqual([]);
  });
});
