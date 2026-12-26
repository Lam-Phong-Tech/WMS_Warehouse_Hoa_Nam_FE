import { useState } from "react";
import { useT } from "@/shared/i18n/useT";
import { UiAlert, UiTextField } from "@/shared/ui";
import { useCanAny } from "@/shared/components/permission";
import { UI_STATE, uiStateProps } from "@/shared/constants/ui-state";
import {
  WMS_ACTION_PERMISSIONS,
  WMS_PERMISSION_CATALOG,
} from "@/shared/constants/wms-permissions";
import { formatQuantity } from "@/shared/utils/format-number";
import {
  ReportExportButton,
  ReportExportDrawer,
} from "@/modules/reports/components/ReportExportAction";
import { reportExportSections } from "@/modules/reports/components/report-export-sections";
import { reportWorkbookOptions } from "@/modules/reports/components/report-export-options";
import {
  EXPORT_ROW_LIMIT,
  PII_REASON_MIN_LENGTH,
  type useReportExport,
} from "@/modules/reports/operations/report-export";
import type { Period } from "@/modules/reports/kit/report-scale";
import { periodText } from "@/modules/reports/kit/use-report-period";

type Exporter = ReturnType<typeof useReportExport>;

type ExportProps = {
  exporter: Exporter;
  period: Period;
  filters: string[];
  /** Mã phiếu khớp bộ lọc và mã phiếu của trang đang xem. */
  all: string[];
  page: string[];
};

/** Nút "Xuất báo cáo": tệp do máy chủ dựng, lọc đúng các phiếu đang thấy. */
export function WarrantyReportExport({
  ready,
  ...props
}: ExportProps & { ready: boolean }) {
  const t = useT();
  const { exporter } = props;
  const [open, setOpen] = useState(false);
  const allowed = useCanAny([...WMS_ACTION_PERMISSIONS.EXPORT_REPORT]);
  return (
    <>
      <ReportExportButton
        disabled={!ready || !allowed || props.all.length === 0}
        loading={Boolean(exporter.exporting)}
        title={allowed ? undefined : t("reports.filters.exportTooltip")}
        onClick={() => {
          exporter.clearExportDenied();
          setOpen(true);
        }}
      />
      {/* Bị từ chối quyền thì đóng ngăn để khối báo quyền trên trang hiện ra. */}
      {open && !exporter.exportDenied ? (
        <WarrantyExportDrawer {...props} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}

/** Lý do xuất chỉ sống trong một lần mở ngăn, không giữ lại cho lần sau. */
function WarrantyExportDrawer({
  exporter,
  period,
  filters,
  all,
  page,
  onClose,
}: ExportProps & { onClose: () => void }) {
  const t = useT();
  const mayExportPii = useCanAny([WMS_PERMISSION_CATALOG.WARRANTY_PII_EXPORT]);
  const [input, setInput] = useState("");
  const reason = mayExportPii ? input.trim() : "";
  const tooShort = reason !== "" && reason.length < PII_REASON_MIN_LENGTH;
  const min = PII_REASON_MIN_LENGTH;
  const suffix = `${period.from}-${period.to}`;
  return (
    <ReportExportDrawer
      title={t("reportExport.warranty")}
      fileStem={`BaoCaoBaoHanh_${suffix}`}
      scopes={[
        {
          id: "all",
          label: t("reportExport.all", { count: all.length }),
          description: t("reportExport.allHint"),
          count: all.length,
        },
        {
          id: "page",
          label: t("reportExport.page", { count: page.length }),
          description: t("reportExport.pageHint"),
          count: page.length,
        },
      ]}
      sections={reportExportSections(
        t("reportExport.warrantyDocuments"),
        "components",
      )}
      context={[
        [t("reportExport.period"), periodText(period)],
        [
          t("reportExport.filters"),
          filters.filter(Boolean).join(" · ") ||
            t("dashboard.operations.filterAll"),
        ],
        [
          t("rpt.warranty.exportCustomer"),
          mayExportPii
            ? t("rpt.warranty.exportPiiAllowed", { min })
            : t("rpt.warranty.exportPiiMasked"),
        ],
      ]}
      summaries={
        mayExportPii
          ? () => [
              {
                label: tooShort
                  ? t("reports.warranty.piiReasonHint", { min })
                  : t("reports.warranty.piiReasonTitle", { min }),
                value: (
                  <UiTextField
                    className="hn-wr-reason"
                    fullWidth
                    error={tooShort}
                    placeholder={t("reports.warranty.piiReasonPlaceholder", {
                      min,
                    })}
                    slotProps={{
                      htmlInput: {
                        maxLength: 500,
                        "data-testid": "report-pii-reason",
                        "aria-label": t("reports.warranty.piiReasonAria"),
                      },
                    }}
                    value={input}
                    onChange={(event) => setInput(event.target.value)}
                  />
                ),
              },
            ]
          : undefined
      }
      unavailable={tooShort}
      unavailableReason={t("rpt.warranty.exportReasonShort")}
      onClose={onClose}
      onExport={(choice) =>
        exporter.exportReport(choice.format, {
          workbook: reportWorkbookOptions(choice, ["Case"], all, page),
          reportCode: "warranty-defects",
          fileStem: "bao-cao-bao-hanh",
          fileSuffix: `-${suffix}`,
          filters: {
            from_date: period.from,
            to_date: period.to,
            // Máy chủ trả 403 nếu gửi lý do mà thiếu quyền xuất PII.
            ...(reason ? { reason } : {}),
          },
        })
      }
    />
  );
}

/** Lý do không xuất được: quá trần dòng, hoặc máy chủ từ chối quyền. */
export function WarrantyExportNotices({
  exporter,
  total,
}: {
  exporter: Exporter;
  total: number;
}) {
  const t = useT();
  return (
    <>
      {total > EXPORT_ROW_LIMIT ? (
        <div {...uiStateProps(UI_STATE.DISABLED, "report-export-row-limit")}>
          <UiAlert tone="warning">
            {t("reports.warranty.rowLimitWarning", {
              rows: formatQuantity(total),
              limit: formatQuantity(EXPORT_ROW_LIMIT),
            })}
          </UiAlert>
        </div>
      ) : null}
      {exporter.exportDenied ? (
        <div
          {...uiStateProps(
            UI_STATE.PERMISSION_DENIED,
            "report-export-permission-denied",
          )}
          role="alert"
        >
          <UiAlert
            tone="error"
            title={t("reports.common.exportDenied")}
            onClose={exporter.clearExportDenied}
          >
            {exporter.exportDenied}
          </UiAlert>
        </div>
      ) : null}
    </>
  );
}
