import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { UiDrawer } from "@/shared/ui";
import { ActionIconButton } from "@/shared/components/actions";
import { ArrowRightOutlined } from "@/shared/components/icons";
import { ROUTES } from "@/shared/constants/routes";
import { useT } from "@/shared/i18n/useT";
import { formatDateTime } from "@/shared/utils/format-date";
import { formatQuantity } from "@/shared/utils/format-number";
import { useDialogExit } from "@/shared/utils/useDialogExit";
import "@/modules/reports/io-history/rpt08/transaction-detail-drawer.css";
import { HistoryKind } from "./HistoryKind";
import type { HistoryDocument } from "./history-report-model";

/** Chi tiết phiếu xuất linh kiện, cùng khung với chi tiết phiếu nhập, xuất. */
export function ComponentIssueDrawer({
  document,
  onClose,
}: {
  document: HistoryDocument;
  onClose: () => void;
}) {
  const t = useT();
  const drawer = useDialogExit(onClose);
  const navigate = useNavigate();
  const unknown = t("rpt.kit.unknown");
  const facts: [string, ReactNode][] = [
    [t("rpt.history.colKind"), <HistoryKind kind={document.kind} />],
    [t("rpt.history.colPostedAt"), formatDateTime(document.postedAt)],
    [t("rpt.history.componentCase"), document.original || unknown],
    [t("rpt.history.componentCustomer"), document.party || unknown],
    [
      t("rpt.history.colQuantity"),
      formatQuantity(Math.abs(document.quantity ?? 0)),
    ],
    [t("rpt.history.colActor"), document.actor || unknown],
  ];
  return (
    <UiDrawer
      {...drawer.dialogProps}
      width={640}
      className="rpt08-transaction-drawer"
      title={
        <span className="rpt08-transaction-heading">
          <span className="rpt08-transaction-title">
            {t("rpt.history.componentTitle", {
              code: document.code || unknown,
            })}
          </span>
          <ActionIconButton
            kind="close"
            label={t("common.close")}
            onClick={drawer.close}
            className="rpt08-transaction-close"
          />
        </span>
      }
    >
      <dl className="rpt08-transaction-fields">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {document.caseId ? (
        <button
          type="button"
          className="rpt08-transaction-action"
          onClick={() =>
            navigate(
              `${ROUTES.WARRANTY}?${new URLSearchParams({ screen: "WAR-03", id: document.caseId })}`,
            )
          }
        >
          <span>{t("rpt.history.openCase")}</span>
          <ArrowRightOutlined />
        </button>
      ) : null}
      <div className="rpt08-lines">
        <div className="rpt08-lines__head">
          <h3>{t("rpt.history.linesTitle")}</h3>
          <span>
            {t("rpt.history.skuCount", {
              count: formatQuantity(document.lines.length),
            })}
          </span>
        </div>
        <ul className="rpt08-lines__list">
          {document.lines.map((line) => (
            <li key={line.code}>
              <span className="rpt08-lines__sku">{line.code || unknown}</span>
              <span className="rpt08-lines__name" title={line.name}>
                {line.name || unknown}
              </span>
              <span className="rpt08-lines__qty">
                {formatQuantity(Math.abs(line.quantity))}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </UiDrawer>
  );
}
