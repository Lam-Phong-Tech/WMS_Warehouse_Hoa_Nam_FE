import { useMemo } from "react";
import { useInventoryReconciliation } from "@/modules/reports/operations/report-data";
import { buildDashboardThresholds } from "./dashboard-threshold-model";

/** Định mức theo từng kho, máy chủ tính sẵn (cùng luật với cảnh báo Dashboard). */
export function useDashboardThresholdSource() {
  const source = useInventoryReconciliation({ view: "dashboard-thresholds" });
  const payload = source.data?.thresholds;
  const summary = useMemo(() => buildDashboardThresholds(payload), [payload]);
  return {
    summary,
    loading: source.isLoading,
    // Thiếu khối `thresholds` thì báo lỗi, không hiện thành 0 cảnh báo.
    error:
      source.error ??
      (source.data && !payload ? new Error("thresholds missing") : null),
    hasSnapshot: Boolean(payload),
    refetch: () => source.refetch(),
  };
}
