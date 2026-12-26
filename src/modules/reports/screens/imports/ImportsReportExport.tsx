import { useState } from "react";
import { useT } from "@/shared/i18n/useT";
import { useCanAny } from "@/shared/components/permission";
import { WMS_ACTION_PERMISSIONS } from "@/shared/constants/wms-permissions";
import { formatDateTime } from "@/shared/utils/format-date";
import { ReportExportAction } from "@/modules/reports/components/ReportExportAction";
import { reportExportSections } from "@/modules/reports/components/report-export-sections";
import { reportWorkbookOptions } from "@/modules/reports/components/report-export-options";
import {
  exportLocalReport,
  type ReportExportChoice,
} from "@/modules/reports/components/report-export-workbook";
import { useReportExport } from "@/modules/reports/operations/report-export";
import { downloadImportQualityExport } from "@/modules/reports/import-match/import-quality-api";
import type { Period } from "@/modules/reports/kit/report-scale";
import { periodText } from "@/modules/reports/kit/use-report-period";
import { fileName, modeText, runResult, SOURCE } from "./imports-labels";
import type { HistorySource, ImportRun } from "./imports-report-model";

/**
 * Nút "Xuất báo cáo". Đang xem riêng một nguồn thì lấy tệp máy chủ của nguồn
 * đó (có từng dòng lỗi); đang xem mọi nguồn thì xuất chính nhật ký trên màn,
 * vì máy chủ không có tệp nào gộp hai nguồn.
 */
export function ImportsReportExport({
  period,
  source,
  filters,
  all,
  page,
  ready,
}: {
  period: Period;
  source: "" | HistorySource;
  filters: string[];
  all: ImportRun[];
  page: ImportRun[];
  ready: boolean;
}) {
  const t = useT();
  const exporter = useReportExport();
  const [busy, setBusy] = useState(false);
  const allowed = useCanAny([...WMS_ACTION_PERMISSIONS.EXPORT_REPORT]);
  const range = { from_date: period.from, to_date: period.to };
  const suffix = `${period.from}-${period.to}`;

  const run = async (choice: ReportExportChoice) => {
    if (source === "request")
      return exporter.exportReport(choice.format, {
        workbook: reportWorkbookOptions(
          choice,
          ["Import"],
          all.map((row) => row.code),
          page.map((row) => row.code),
        ),
        reportCode: "import-match",
        fileStem: "doi-soat-yeu-cau-xuat",
        fileSuffix: `-${suffix}`,
        filters: range,
      });
    setBusy(true);
    try {
      if (source === "sku")
        await downloadImportQualityExport(
          range,
          reportWorkbookOptions(
            choice,
            ["Mã lần nhập", "Import ID", "ID"],
            all.map((row) => row.batch.id),
            page.map((row) => row.batch.id),
          ),
        );
      else
        await exportLocalReport(
          [
            t("rpt.imports.colTime"),
            t("rpt.imports.colSource"),
            t("rpt.imports.colFile"),
            t("rpt.imports.filterMode"),
            t("rpt.imports.colRows"),
            t("rpt.imports.colValid"),
            t("rpt.imports.duplicates"),
            t("rpt.imports.errors"),
            t("rpt.imports.colResult"),
            t("rpt.imports.colActor"),
          ],
          (choice.scope === "page" ? page : all).map((row) => [
            formatDateTime(row.at),
            t(SOURCE[row.source].label),
            fileName(row, t),
            modeText(row, t),
            row.total,
            row.valid,
            row.duplicate,
            row.failed,
            runResult(row, t),
            row.actor,
          ]),
          choice,
        );
    } finally {
      setBusy(false);
    }
  };

  const working = busy || Boolean(exporter.exporting);
  return (
    <ReportExportAction
      title={t("reportExport.importQuality")}
      fileStem={`BaoCaoNhapLieu_${suffix}`}
      total={all.length}
      currentCount={page.length}
      sections={reportExportSections(t("reportExport.importDocuments"), "none")}
      context={[
        [t("reportExport.period"), periodText(period)],
        [
          t("reportExport.filters"),
          filters.filter(Boolean).join(" · ") ||
            t("dashboard.operations.filterAll"),
        ],
        [
          t("rpt.imports.exportScope"),
          t(
            source === "sku"
              ? "rpt.imports.exportSku"
              : source === "request"
                ? "rpt.imports.exportRequest"
                : "rpt.imports.exportLog",
          ),
        ],
      ]}
      disabled={!ready || !allowed || working}
      loading={working}
      disabledReason={allowed ? undefined : t("reports.filters.exportTooltip")}
      onExport={run}
    />
  );
}
