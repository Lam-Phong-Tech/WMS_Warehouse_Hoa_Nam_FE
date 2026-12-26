import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { API_ENDPOINTS } from "@/shared/api/endpoints";
import { http } from "@/shared/api/http";
import { CACHE_POLICIES } from "@/shared/cache/cache-policy";
import { useCan } from "@/shared/components/permission";
import { WMS_PERMISSION_CATALOG } from "@/shared/constants/wms-permissions";
import { useIoHistorySnapshot } from "@/modules/reports/io-history/io-history-api";
import type { MovementTraceRow } from "@/modules/reports/movement-trace/movement-trace-api";
import {
  useComponentIssueDocuments,
  useWarrantyCases,
} from "@/modules/reports/operations/report-data";
import {
  listOf,
  n,
  text,
  type Raw,
} from "@/modules/reports/operations/report-format";
import { useOutboundRecords } from "@/modules/reports/screens/outbound/outbound-report-api";
import { useHeldReport } from "@/modules/reports/kit/use-held-report";
import {
  usePeriodBusy,
  type ReportPeriod,
} from "@/modules/reports/kit/use-report-period";
import {
  buildHistoryReport,
  type ComponentIssueInfo,
} from "./history-report-model";

/** Dòng sổ kho; cùng cấu trúc với sổ truy vết nhưng mở theo quyền lịch sử. */
const ledgerRow = (raw: Raw): MovementTraceRow => ({
  id: text(raw.id, ""),
  occurredAt: text(raw.occurred_at, ""),
  movementType: text(raw.movement_type, ""),
  warehouseCode: text(raw.warehouse_code, ""),
  productCode: text(raw.product_code, ""),
  productName: text(raw.product_name, ""),
  stockStatus: text(raw.stock_status, ""),
  qtyDelta: n(raw.qty_delta),
  itemId: text(raw.item_id, ""),
  containerId: text(raw.container_id, ""),
  physicalCode: text(raw.physical_code, ""),
  sourceType: text(raw.source_type, ""),
  sourceId: text(raw.source_id, ""),
  sourceNo: text(raw.source_no, ""),
  actor: text(raw.actor, ""),
  originalMovementId: text(raw.original_movement_id, ""),
  movementNo: text(raw.movement_no, ""),
  originalMovementNo: text(raw.original_movement_no, ""),
  correctionChainId: text(raw.correction_chain_id, ""),
});

/** Mã phiếu, hồ sơ và khách của phiếu xuất linh kiện, theo quyền đang có. */
function useComponentIssues(needed: boolean) {
  const canIssues = useCan(WMS_PERMISSION_CATALOG.WARRANTY_COMPONENT_ISSUE);
  const canCases = useCan(WMS_PERMISSION_CATALOG.WARRANTY_VIEW);
  const issues = useComponentIssueDocuments({ enabled: needed && canIssues });
  const cases = useWarrantyCases({ enabled: needed && canIssues && canCases });
  const byId = useMemo(() => {
    const caseById = new Map(
      listOf(cases.data).map((row) => [
        text(row.warranty_case_id ?? row.id, ""),
        row,
      ]),
    );
    return new Map(
      listOf(issues.data).map((row): [string, ComponentIssueInfo] => {
        const caseId = text(row.warranty_case_id, "");
        const warranty = caseById.get(caseId);
        return [
          text(row.id, ""),
          {
            code: text(row.component_issue_no, ""),
            caseId,
            caseCode: text(warranty?.warranty_case_code, ""),
            // Máy chủ đã che tên khi thiếu quyền xem thông tin khách.
            customer: text(warranty?.customer_name, ""),
          },
        ];
      }),
    );
  }, [issues.data, cases.data]);
  return {
    byId,
    loading: issues.isLoading || cases.isLoading,
    error: issues.error ?? cases.error,
  };
}

/** Số liệu tab Theo chứng từ. */
export function useHistoryReport(report: ReportPeriod) {
  const { from, to } = report.period;
  const documents = useIoHistorySnapshot({ from, to, type: "" });
  // Cùng khóa với useIoHistorySnapshot nên hai nơi đọc chung một lần tải.
  const ledger = useQuery({
    queryKey: ["rpt-io-01", "inventory-ledger", from, to],
    queryFn: () =>
      http.get<Raw>(API_ENDPOINTS.REPORTS_INVENTORY_LEDGER, {
        params: { from_date: from, to_date: to },
      }),
    staleTime: CACHE_POLICIES.report.staleTime,
    placeholderData: (previous) => previous,
  });
  const movements = useMemo(
    () => listOf(ledger.data?.rows).map(ledgerRow),
    [ledger.data],
  );
  const issues = useComponentIssues(
    movements.some((row) => row.movementType === "COMPONENT_ISSUE"),
  );
  const { codes, originals } = useMemo(() => {
    const rows = documents.snapshot.rows;
    const known = new Set(rows.map((row) => row.documentNo));
    return {
      codes: rows
        .filter((row) => row.type === "OUTBOUND" && row.documentNo !== "")
        .map((row) => row.documentNo)
        .sort(),
      originals: rows
        .filter(
          (row) =>
            row.originalDocumentType === "OUTBOUND" &&
            !known.has(row.originalDocumentNo),
        )
        .map((row) => row.originalDocumentNo)
        .filter(Boolean)
        .sort(),
    };
  }, [documents.snapshot.rows]);
  const outbound = useOutboundRecords({ codes, originals, until: to });
  const view = useMemo(
    () => ({
      report,
      data: buildHistoryReport({
        movements,
        documents: documents.snapshot.rows,
        issues: issues.byId,
        outbound,
        buckets: report.buckets,
      }),
    }),
    [report, movements, documents.snapshot.rows, issues.byId, outbound],
  );
  const loading =
    ledger.isLoading ||
    ledger.isPlaceholderData ||
    documents.loading ||
    issues.loading;
  const busy = usePeriodBusy(`${from}|${to}`, loading);
  const ready = !loading && ledger.error == null;
  const held = useHeldReport(view, ready);
  return {
    view: held,
    busy,
    ready,
    loading: held === null,
    error: ledger.error,
    /** Sổ kho đã có, chỉ thiếu phần mô tả phiếu. */
    partial: ledger.error == null && (documents.error ?? issues.error) != null,
    refetch: () => void documents.refetch(),
  };
}
