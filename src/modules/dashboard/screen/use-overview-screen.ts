import { useQuery } from "@tanstack/react-query";
import { http } from "@/shared/api/http";
import { API_ENDPOINTS } from "@/shared/api/endpoints";
import type { Period } from "@/modules/reports/kit/report-scale";
import { useInventoryReconciliation } from "@/modules/reports/operations/report-data";
import { buildDashboardThresholds } from "@/modules/dashboard/overview/dashboard-threshold-model";
import {
  reportQueryOptions,
  type buildTopSkus,
} from "@/modules/dashboard/overview/overview-data";
import type { DashboardOverview } from "@/modules/dashboard/types";
import { useMemo } from "react";

type XntReport = Parameters<typeof buildTopSkus>[0];

/**
 * Ba nguồn của màn Tổng quan, cùng nhận bộ lọc kho. Số bảo hành trong
 * `dashboard-overview` luôn là của mọi kho vì hồ sơ bảo hành không gắn kho.
 */
export function useOverviewScreen(
  period: Period,
  warehouseId: string,
  enabled: boolean,
) {
  const params = {
    from_date: period.from,
    to_date: period.to,
    ...(warehouseId ? { warehouse_id: warehouseId } : {}),
  };
  const overview = useQuery({
    queryKey: ["dashboard", "overview-screen", params],
    queryFn: () =>
      http.get<DashboardOverview>(API_ENDPOINTS.REPORTS_DASHBOARD_OVERVIEW, {
        params,
      }),
    ...reportQueryOptions(enabled),
    placeholderData: (previous) => previous,
  });
  const stock = useQuery({
    queryKey: ["dashboard", "overview-screen-xnt", params],
    queryFn: () =>
      http.get<NonNullable<XntReport>>(API_ENDPOINTS.REPORTS_XNT_ENHANCED, {
        params: { ...params, view: "dashboard" },
      }),
    ...reportQueryOptions(enabled),
    placeholderData: (previous) => previous,
  });
  const reconciliation = useInventoryReconciliation({
    view: "dashboard-thresholds",
    warehouseId: warehouseId || undefined,
    enabled,
  });
  const payload = reconciliation.data?.thresholds;
  const thresholds = useMemo(
    () => buildDashboardThresholds(payload),
    [payload],
  );
  return {
    overview,
    stock,
    thresholds: {
      summary: thresholds,
      ready: Boolean(payload),
      loading: reconciliation.isLoading,
      // Thiếu khối `thresholds` là lỗi, không được hiện thành 0 cảnh báo.
      failed:
        reconciliation.isError || (Boolean(reconciliation.data) && !payload),
      refetch: () => void reconciliation.refetch(),
    },
    fetching:
      overview.isFetching || stock.isFetching || reconciliation.isFetching,
  };
}
