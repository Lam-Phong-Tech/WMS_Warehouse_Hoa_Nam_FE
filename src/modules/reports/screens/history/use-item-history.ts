import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { API_ENDPOINTS } from "@/shared/api/endpoints";
import { http } from "@/shared/api/http";
import { CACHE_POLICIES } from "@/shared/cache/cache-policy";
import { useCan } from "@/shared/components/permission";
import { WMS_PERMISSION_CATALOG } from "@/shared/constants/wms-permissions";
import { usePhysicalCodeTrace } from "@/modules/inventory/hooks/use-inventory";
import { useMovementTraceReport } from "@/modules/reports/movement-trace/movement-trace-api";
import {
  useReversalDocuments,
  useXntReport,
} from "@/modules/reports/operations/report-data";
import {
  listOf,
  text,
  type Raw,
} from "@/modules/reports/operations/report-format";
import { useHeldReport } from "@/modules/reports/kit/use-held-report";
import {
  usePeriodBusy,
  type ReportPeriod,
} from "@/modules/reports/kit/use-report-period";
import {
  itemRows,
  openingBySku,
  type DocumentInfo,
  type Subject,
} from "./item-journey-model";

const NO_DOCUMENTS = new Map<string, DocumentInfo>();

/** Đối tác và chứng từ gốc của phiếu trong kỳ; cần quyền lịch sử nhập xuất. */
function useDocumentInfo(from: string, to: string) {
  const enabled = useCan(WMS_PERMISSION_CATALOG.REPORT_IO_HISTORY_VIEW);
  const history = useQuery({
    // Cùng khóa và tham số với tab Theo chứng từ để dùng chung dữ liệu.
    queryKey: ["rpt-io-01", "document-history", from, to, "all"],
    queryFn: () =>
      http.getPage<Raw>(API_ENDPOINTS.REPORTS_DOCUMENT_HISTORY, {
        params: {
          from_date: from,
          to_date: to,
          doc_type: "all",
          status: "POSTED",
        },
      }),
    enabled,
    staleTime: CACHE_POLICIES.report.staleTime,
  });
  const reversals = useReversalDocuments({ from, to, enabled });
  return useMemo(() => {
    if (!history.data) return NO_DOCUMENTS;
    const rows = listOf((history.data.data as Raw | undefined)?.rows);
    const partyOf = new Map(
      rows.map((row) => [text(row.document_no, ""), text(row.counterpart, "")]),
    );
    return new Map<string, DocumentInfo>([
      ...rows.map((row): [string, DocumentInfo] => [
        text(row.id, ""),
        { party: text(row.counterpart, ""), original: "" },
      ]),
      ...listOf((reversals.data as { data?: unknown } | undefined)?.data).map(
        (row): [string, DocumentInfo] => {
          const original = text(row.reference_document_code, "");
          return [
            text(row.id, ""),
            { party: partyOf.get(original) ?? "", original },
          ];
        },
      ),
    ]);
  }, [history.data, reversals.data]);
}

/** Số liệu tab Theo mã hàng. */
export function useItemHistory(report: ReportPeriod) {
  const { from, to } = report.period;
  const canStock = useCan(WMS_PERMISSION_CATALOG.REPORT_VIEW);
  const trace = useMovementTraceReport({ fromDate: from, toDate: to });
  const xnt = useXntReport({ from, to, enabled: canStock });
  const documents = useDocumentInfo(from, to);
  const view = useMemo(() => {
    const rows = trace.data?.rows ?? [];
    return {
      report,
      rows,
      items: itemRows(rows),
      openings:
        xnt.data && !xnt.isPlaceholderData ? openingBySku(xnt.data) : null,
    };
  }, [report, trace.data, xnt.data, xnt.isPlaceholderData]);
  const loading =
    trace.isLoading ||
    trace.isPlaceholderData ||
    xnt.isLoading ||
    xnt.isPlaceholderData;
  const busy = usePeriodBusy(`${from}|${to}`, loading);
  const ready = !loading && trace.error == null;
  const held = useHeldReport(view, ready);
  return {
    view: held,
    busy,
    ready,
    documents,
    canStock,
    loading: held === null,
    error: trace.error,
    refetch: () => {
      void trace.refetch();
      if (canStock) void xnt.refetch();
    },
  };
}

/** Tra một mã vật lý trên toàn bộ lịch sử; cần quyền truy vết tồn kho. */
export function useSerialLookup(subject: Subject | null) {
  const allowed = useCan(WMS_PERMISSION_CATALOG.INVENTORY_TRACE);
  const code = subject?.by === "serial" && allowed ? subject.code : null;
  const query = usePhysicalCodeTrace(code);
  const status = (query.error as { response?: { status?: number } } | null)
    ?.response?.status;
  return {
    allowed,
    trace: code === null ? null : (query.data ?? null),
    loading: code !== null && query.isLoading,
    notFound: status === 404,
    error: status === 404 ? null : query.error,
    refetch: () => void query.refetch(),
  };
}
