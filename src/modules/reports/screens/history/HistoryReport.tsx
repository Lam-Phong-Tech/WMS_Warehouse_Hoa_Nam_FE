import { useState } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "react-router-dom";
import { useCan } from "@/shared/components/permission";
import { WMS_PERMISSION_CATALOG } from "@/shared/constants/wms-permissions";
import { useT } from "@/shared/i18n/useT";
import { useReportPeriod } from "@/modules/reports/kit/use-report-period";
import {
  PeriodPicker,
  ReportHead,
  ReportPage,
  Tabs,
} from "@/modules/reports/kit/report-kit";
import { DocumentHistoryTab } from "./DocumentHistoryTab";
import { ItemHistoryTab } from "./ItemHistoryTab";
import "./history-report.css";

type TabKey = "documents" | "items";

/**
 * Lịch sử và truy vết (mẫu A chốt 26/12/2026), gộp RPT-03 và RPT-08.
 *
 * Mỗi tab là một quyền riêng: thiếu quyền nào thì ẩn hẳn phần đó và không gọi
 * API của nó. Tham số URL: `tab=documents|items` chọn tab, `code=` mở hành
 * trình của một serial hoặc mã hàng; các tham số khác được giữ nguyên.
 */
export default function HistoryReport() {
  const t = useT();
  const report = useReportPeriod();
  const [params] = useSearchParams();
  const canDocuments = useCan(WMS_PERMISSION_CATALOG.REPORT_IO_HISTORY_VIEW);
  const canItems = useCan(WMS_PERMISSION_CATALOG.REPORT_TRACEABILITY_VIEW);
  const code = params.get("code")?.trim() ?? "";
  const linked: TabKey =
    code !== "" || params.get("tab") === "items" ? "items" : "documents";
  const link = `${params.get("tab") ?? ""}|${code}`;
  const [state, setState] = useState({ link, tab: linked });
  // Trang giữ nguyên khi chuyển màn, nên liên kết mới phải đổi lại tab.
  if (state.link !== link) setState({ link, tab: linked });
  // Nút xuất thuộc về từng tab nhưng nằm trên đầu trang.
  const [tools, setTools] = useState<HTMLElement | null>(null);

  const items = [
    ...(canDocuments
      ? [{ key: "documents" as const, label: t("rpt.history.tabDocuments") }]
      : []),
    ...(canItems
      ? [{ key: "items" as const, label: t("rpt.history.tabItems") }]
      : []),
  ];
  const tab = items.some((item) => item.key === state.tab)
    ? state.tab
    : items[0]?.key;
  const slot = (node: React.ReactNode) =>
    tools ? createPortal(node, tools) : null;

  return (
    <ReportPage testId="rpt03-history">
      <ReportHead title={t("rpt.history.title")}>
        <PeriodPicker value={report.period} onChange={report.setPeriod} />
        <div className="hn-rkh-tools" ref={setTools} />
      </ReportHead>
      {items.length > 1 && tab ? (
        <Tabs
          label={t("rpt.history.tabsLabel")}
          items={items}
          value={tab}
          onChange={(next) => setState({ link, tab: next })}
        />
      ) : null}
      {tab === "documents" ? (
        <DocumentHistoryTab report={report} tools={slot} />
      ) : tab === "items" ? (
        <ItemHistoryTab key={code} report={report} code={code} tools={slot} />
      ) : (
        <p className="hn-rk-none" role="status">
          {t("rpt.history.noAccess")}
        </p>
      )}
    </ReportPage>
  );
}
