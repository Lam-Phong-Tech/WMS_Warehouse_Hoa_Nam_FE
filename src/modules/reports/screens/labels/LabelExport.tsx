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
import { NO_PRINTER, type LabelFilter } from "./label-report-model";

/** Tệp nhãn đóng gói do máy chủ dựng: mỗi nhãn một dòng, Excel hoặc PDF. */
export function LabelExport({
  period,
  all,
  page,
  filter,
  filterText,
  ready,
  incomplete,
}: {
  period: Period;
  /** Mã bản lưu của các nhãn khớp bộ lọc và của trang đang xem. */
  all: string[];
  page: string[];
  filter: LabelFilter;
  filterText: string;
  ready: boolean;
  /** Nhật ký bị cắt bớt nên không lọc đúng được mọi nhãn. */
  incomplete: boolean;
}) {
  const t = useT();
  const exporter = useReportExport();
  const allowed = useCan(WMS_PERMISSION_CATALOG.REPORT_EXPORT);
  const context: [string, string][] = [
    [t("packingLabelReport.creationPeriod"), periodText(period)],
    [t("packingLabelReport.scope"), t("packingLabelReport.exportScope")],
    [
      t("reportExport.filters"),
      filterText || t("dashboard.operations.filterAll"),
    ],
  ];
  const { search, result, printer, action } = filter;
  const keyword = search.trim();
  return (
    <ReportExportAction
      title={t("packingLabelReport.exportTitle")}
      fileStem={`${t("packingLabelReport.exportFileStem")}${period.from}-${period.to}`}
      total={all.length}
      currentCount={page.length}
      formats={["xlsx", "pdf"]}
      sections={reportExportSections(
        t("packingLabelReport.exportSection"),
        "none",
      )}
      context={context}
      disabled={!ready || !allowed || incomplete}
      disabledReason={
        !allowed
          ? t("reports.filters.exportTooltip")
          : incomplete
            ? t("packingLabelReport.exportIncomplete")
            : undefined
      }
      loading={Boolean(exporter.exporting)}
      onExport={(choice: ReportExportChoice) =>
        exporter.exportReport(choice.format, {
          workbook: reportWorkbookOptions(
            choice,
            ["Label Snapshot"],
            all,
            page,
            context,
          ),
          reportCode: "label-log",
          fileStem: "bao-cao-nhan-dong-goi",
          fileSuffix: `-${period.from}-${period.to}`,
          filters: {
            from_date: period.from,
            to_date: period.to,
            ...(keyword ? { keyword } : {}),
            ...(result ? { status: result } : {}),
            ...(printer && printer !== NO_PRINTER
              ? { printer_id: printer }
              : {}),
            ...(action ? { action } : {}),
          },
        })
      }
    />
  );
}
