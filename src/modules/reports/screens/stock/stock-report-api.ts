import { useQuery } from "@tanstack/react-query";
import { CACHE_POLICIES } from "@/shared/cache/cache-policy";
import { http } from "@/shared/api/http";
import { API_ENDPOINTS } from "@/shared/api/endpoints";
import type { Raw } from "@/modules/reports/operations/report-format";
import type { Period } from "@/modules/reports/kit/report-scale";

/**
 * Sổ kho nguyên bản của kỳ, để đếm phiếu theo `source_id`. Khóa trùng với
 * `useInventoryFlowSnapshot` nên hai nơi dùng chung một lượt gọi.
 */
export function useLedgerPayload({ from, to }: Period) {
  return useQuery({
    queryKey: ["rpt-xnt-01", "inventory-ledger", from, to],
    queryFn: () =>
      http.get<Raw>(API_ENDPOINTS.REPORTS_INVENTORY_LEDGER, {
        params: { from_date: from, to_date: to },
      }),
    enabled: from !== "" && to !== "" && from <= to,
    staleTime: CACHE_POLICIES.report.staleTime,
    placeholderData: (previous) => previous,
  });
}
