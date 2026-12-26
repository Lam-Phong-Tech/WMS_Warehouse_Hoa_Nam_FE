import { useT } from "@/shared/i18n/useT";
import { useAuthStore } from "@/shared/store/auth.store";
import {
  hasAnyWmsPermission,
  WMS_ACTION_PERMISSIONS,
} from "@/shared/constants/wms-permissions";
import { ReportExportAction } from "@/modules/reports/components/ReportExportAction";
import { reportExportSections } from "@/modules/reports/components/report-export-sections";
import { reportWorkbookOptions } from "@/modules/reports/components/report-export-options";
import type { ReportExportChoice } from "@/modules/reports/components/report-export-workbook";
import { useReportExport } from "@/modules/reports/operations/report-export";
import type { Period } from "@/modules/reports/kit/report-scale";
import { periodText } from "@/modules/reports/kit/use-report-period";

/**
 * Nút "Xuất báo cáo" của màn Nhập kho và Xuất kho: tệp do máy chủ dựng, lọc
 * đúng các phiếu đang thấy trên màn.
 */
export function DocumentHistoryExport({
  direction,
  period,
  filters,
  status,
  all,
  page,
  ready,
}: {
  direction: "inbound" | "outbound";
  period: Period;
  /** Điều kiện đang lọc, ghi vào phần thông tin của tệp. */
  filters: string[];
  status: string;
  /** Mã phiếu khớp bộ lọc và mã phiếu của trang đang xem. */
  all: string[];
  page: string[];
  ready: boolean;
}) {
  const t = useT();
  const exporter = useReportExport();
  const allowed = useAuthStore((state) =>
    hasAnyWmsPermission(
      state.permissionCodes,
      WMS_ACTION_PERMISSIONS.EXPORT_REPORT,
      state.isSuperAdmin,
    ),
  );
  const inbound = direction === "inbound";
  const suffix = `${period.from}-${period.to}`;
  const run = (choice: ReportExportChoice) =>
    ready &&
    exporter.exportReport(choice.format, {
      workbook: reportWorkbookOptions(choice, ["Mã phiếu"], all, page),
      reportCode: "document-history",
      fileStem: inbound ? "bao-cao-nhap-kho" : "bao-cao-xuat-kho",
      fileSuffix: `-${suffix}`,
      filters: {
        from_date: period.from,
        to_date: period.to,
        doc_type: direction,
        ...(status ? { status } : {}),
      },
    });
  return (
    <ReportExportAction
      title={t(inbound ? "reportExport.inbound" : "reportExport.outbound")}
      fileStem={`${inbound ? "BaoCaoNhapKho" : "BaoCaoXuatKho"}_${suffix}`}
      total={all.length}
      currentCount={page.length}
      sections={reportExportSections(
        t(
          inbound
            ? "reportExport.inboundDocuments"
            : "reportExport.outboundDocuments",
        ),
      )}
      context={[
        [t("reportExport.period"), periodText(period)],
        [
          t("reportExport.filters"),
          filters.filter(Boolean).join(" · ") ||
            t("dashboard.operations.filterAll"),
        ],
      ]}
      disabled={!ready || !allowed || Boolean(exporter.exporting)}
      loading={Boolean(exporter.exporting)}
      disabledReason={allowed ? undefined : t("reports.filters.exportTooltip")}
      onExport={run}
    />
  );
}
