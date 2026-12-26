import { useCan } from "@/shared/components/permission";
import { WMS_PERMISSION_CATALOG } from "@/shared/constants/wms-permissions";
import { useT } from "@/shared/i18n/useT";
import { ReportExportAction } from "@/modules/reports/components/ReportExportAction";
import { reportExportSections } from "@/modules/reports/components/report-export-sections";
import { reportWorkbookOptions } from "@/modules/reports/components/report-export-options";
import type { ReportExportChoice } from "@/modules/reports/components/report-export-workbook";
import { useReportExport } from "@/modules/reports/operations/report-export";
import type { Period } from "@/modules/reports/kit/report-scale";
import { periodText } from "@/modules/reports/kit/use-report-period";
import type { HistoryDocument } from "./history-report-model";
import type { ItemRow } from "./item-journey-model";

const exportable = (row: HistoryDocument) =>
  row.code !== "" && (row.kind === "RECEIPT" || row.kind === "ISSUE");

function useExportAccess() {
  const t = useT();
  const allowed = useCan(WMS_PERMISSION_CATALOG.REPORT_EXPORT);
  return {
    allowed,
    reason: allowed ? undefined : t("reports.filters.exportTooltip"),
  };
}

/** Tệp lịch sử phiếu; máy chủ chỉ dựng được phiếu nhập và phiếu xuất. */
export function DocumentsExport({
  period,
  documents,
  page,
  kind,
  filters,
  ready,
}: {
  period: Period;
  documents: HistoryDocument[];
  page: HistoryDocument[];
  kind: string;
  filters: string[];
  ready: boolean;
}) {
  const t = useT();
  const exporter = useReportExport();
  const { allowed, reason } = useExportAccess();
  const all = documents.filter(exportable).map((row) => row.code);
  const current = page.filter(exportable).map((row) => row.code);
  const covered = kind === "" || kind === "RECEIPT" || kind === "ISSUE";
  const suffix = `${period.from}-${period.to}`;
  return (
    <ReportExportAction
      title={t("reportExport.history")}
      fileStem={`LichSuNhapXuat_${suffix}`}
      total={all.length}
      currentCount={current.length}
      sections={reportExportSections(t("reportExport.documents"))}
      context={[
        [t("reportExport.period"), periodText(period)],
        [
          t("reportExport.filters"),
          filters.filter(Boolean).join(" · ") ||
            t("dashboard.operations.filterAll"),
        ],
        [t("rpt.history.exportScope"), t("rpt.history.exportScopeValue")],
      ]}
      disabled={!ready || !allowed || !covered || Boolean(exporter.exporting)}
      disabledReason={covered ? reason : t("rpt.history.exportUnavailable")}
      loading={Boolean(exporter.exporting)}
      onExport={(choice: ReportExportChoice) =>
        ready &&
        exporter.exportReport(choice.format, {
          reportCode: "document-history",
          workbook: reportWorkbookOptions(choice, ["Mã phiếu"], all, current),
          fileStem: "lich-su-nhap-xuat-kho",
          fileSuffix: `-${suffix}`,
          filters: {
            from_date: period.from,
            to_date: period.to,
            doc_type:
              kind === "RECEIPT"
                ? "inbound"
                : kind === "ISSUE"
                  ? "outbound"
                  : "all",
            status: "POSTED",
          },
        })
      }
    />
  );
}

/** Tệp biến động của các serial và mã hàng đang thấy trên bảng. */
export function MovementsExport({
  period,
  items,
  page,
  search,
  ready,
}: {
  period: Period;
  items: ItemRow[];
  page: ItemRow[];
  search: string;
  ready: boolean;
}) {
  const t = useT();
  const exporter = useReportExport();
  const { allowed, reason } = useExportAccess();
  const ids = (rows: ItemRow[]) =>
    rows.flatMap((row) => row.movements.map((movement) => movement.id));
  const all = ids(items);
  const current = ids(page);
  const suffix = `${period.from}-${period.to}`;
  return (
    <ReportExportAction
      title={t("reportExport.trace")}
      fileStem={`BaoCaoTruyVet_${suffix}`}
      total={all.length}
      currentCount={current.length}
      sections={reportExportSections(t("reportExport.movements"))}
      context={[
        [t("reportExport.period"), periodText(period)],
        [
          t("reportExport.filters"),
          search.trim() || t("dashboard.operations.filterAll"),
        ],
      ]}
      disabled={!ready || !allowed || Boolean(exporter.exporting)}
      disabledReason={reason}
      loading={Boolean(exporter.exporting)}
      onExport={(choice: ReportExportChoice) =>
        ready &&
        exporter.exportReport(choice.format, {
          reportCode: "movement-trace",
          workbook: reportWorkbookOptions(
            choice,
            ["Movement ID"],
            all,
            current,
          ),
          fileStem: "movement-trace",
          fileSuffix: `-${suffix}`,
          filters: { from_date: period.from, to_date: period.to },
        })
      }
    />
  );
}
