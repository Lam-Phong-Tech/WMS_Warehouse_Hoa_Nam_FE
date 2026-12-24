import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { http } from "@/shared/api/http";
import { API_ENDPOINTS } from "@/shared/api/endpoints";
import {
  buildEquation,
  buildTopSkus,
  countSkusInStock,
  useOverviewSource,
} from "./overview-data";
import { useDashboardThresholdSource } from "./use-dashboard-threshold-source";

vi.mock("@/shared/api/http", () => ({ http: { get: vi.fn() } }));
const get = vi.mocked(http.get);
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function wrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

const rows = [{ product_code: "A", product_name: "A", available_qty: 8 }];
const threshold = {
  sku_type: "PRODUCT",
  warehouse_name: "Kho",
  min_stock: 5,
  max_stock: 20,
};
const thresholds = {
  configured_sku_count: 2,
  unconfigured_sku_count: 1,
  rows: [
    {
      ...threshold,
      sku_code: "A",
      warehouse_id: "hn",
      available_qty: 30,
      state: "HIGH",
    },
    {
      ...threshold,
      sku_code: "A",
      warehouse_id: "hcm",
      available_qty: 1,
      state: "LOW",
    },
    {
      ...threshold,
      sku_code: "B",
      warehouse_id: "hn",
      available_qty: 7,
      state: "OK",
    },
  ],
};

describe("dashboard compact data", () => {
  it("đọc định mức theo từng kho và giữ số cũ khi tải lại lỗi", async () => {
    get.mockResolvedValue({ rows, thresholds } as never);
    const { result } = renderHook(() => useDashboardThresholdSource(), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(get).toHaveBeenCalledWith(API_ENDPOINTS.INVENTORY_RECONCILIATION, {
      params: { view: "dashboard-thresholds" },
    });
    const { summary } = result.current;
    expect(summary).toMatchObject({
      configured: 2,
      unconfigured: 1,
      below: 1,
      above: 1,
    });
    get.mockRejectedValue(new Error("network unavailable"));
    await act(async () => {
      await result.current.refetch();
    });
    await waitFor(() => expect(result.current.error).toBeTruthy());
    expect(result.current.hasSnapshot).toBe(true);
    expect(result.current.summary).toEqual(summary);
  });

  it("thiếu khối thresholds thì báo lỗi, không hiện 0 cảnh báo", async () => {
    get.mockResolvedValue({ rows: [] } as never);
    const { result } = renderHook(() => useDashboardThresholdSource(), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBeTruthy();
    expect(result.current.hasSnapshot).toBe(false);
  });

  it("requests compact XNT and retains equation, stock counts and top-SKU results", async () => {
    const lines = [
      {
        product_code: "A",
        product_name: "A",
        opening: 10.5,
        receipt_net: 2,
        issue_net: 3,
        component_issue_net: 0,
        reversal_unlinked_net: -0.5,
        closing: 9,
      },
      {
        product_code: "A",
        product_name: "A",
        opening: -1,
        receipt_net: 0,
        issue_net: 0,
        component_issue_net: 0,
        reversal_unlinked_net: 0,
        closing: -1,
      },
      {
        product_code: "B",
        product_name: "B",
        opening: 0,
        receipt_net: 1,
        issue_net: 0,
        component_issue_net: 1,
        reversal_unlinked_net: 0,
        closing: 0,
      },
    ];
    get.mockImplementation(
      async (url) =>
        (url === API_ENDPOINTS.REPORTS_XNT_ENHANCED ? { lines } : {}) as never,
    );
    const { result } = renderHook(
      () => useOverviewSource({ from: "2026-11-07", to: "2026-11-07" }, true),
      { wrapper: wrapper() },
    );
    await waitFor(() => expect(result.current.xnt.isSuccess).toBe(true));
    expect(get).toHaveBeenCalledWith(API_ENDPOINTS.REPORTS_XNT_ENHANCED, {
      params: {
        from_date: "2026-11-07",
        to_date: "2026-11-07",
        view: "dashboard",
      },
    });
    expect(buildEquation(result.current.xnt.data)).toMatchObject({
      opening: 9.5,
      receipt: 3,
      issueProduct: 3,
      issueComponent: 1,
      reversal: -0.5,
      closing: 8,
      difference: 0,
    });
    expect(countSkusInStock(result.current.xnt.data)).toEqual({
      opening: 1,
      closing: 1,
    });
    expect(buildTopSkus(result.current.xnt.data)).toEqual([
      { code: "A", name: "A", value: 3 },
    ]);
  });
});
