import { useId, useState, type ReactNode } from "react";
import { useLanguageStore } from "@/shared/i18n/language.store";
import { useT } from "@/shared/i18n/useT";
import { UiDrawer, UiIcon, UiStatusBadge } from "@/shared/ui";
import { ActionIconButton } from "@/shared/components/actions";
import { CopyableId } from "@/shared/components/data-display/CopyableId";
import type { AuditLog } from "../types/audit-logs.types";
import { formatDateTime } from "@/shared/utils/format-date";
import { AUDIT_MODULE_LABELS } from "@/shared/constants/business-labels";
import {
  auditActionLabel,
  auditDataChanges,
  auditObjectCode,
  auditObjectTypeLabel,
  auditReasonText,
  auditResultLabel,
  auditResultTone,
  isAuditActionCompleted,
} from "../constants/audit-log-labels";
import { AuditActorAvatar } from "./AuditActorAvatar";
import "../pages/audit-logs.css";

function DetailField({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="hn-audit-detail-field">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

/** "Ai đã làm gì" — việc lỗi/bị từ chối/chưa rõ kết quả thì không nói "đã". */
function EventSentence({ log }: { log: AuditLog }) {
  const t = useT();
  const language = useLanguageStore((state) => state.language);
  const completed = isAuditActionCompleted(log);
  const label = auditActionLabel(log.action);
  const parts: Record<string, string> = {
    "{actor}": log.actor?.display_name || log.actor?.email || t("audit.system"),
    "{action}":
      completed && language === "vi"
        ? label.charAt(0).toLocaleLowerCase("vi") + label.slice(1)
        : label,
  };
  return (
    <h3>
      {t(completed ? "audit.eventDone" : "audit.eventState", {
        actor: "{actor}",
        action: "{action}",
      })
        .split(/(\{actor\}|\{action\})/)
        .map((part) =>
          parts[part] ? <strong key={part}>{parts[part]}</strong> : part,
        )}
    </h3>
  );
}

/** Mã tra soát ít dùng nên gập lại; có mã lỗi thì mở sẵn để thấy ngay. */
function TechnicalDetails({ log }: { log: AuditLog }) {
  const t = useT();
  const panelId = useId();
  const [open, setOpen] = useState(Boolean(log.error_code));
  return (
    <section className="hn-audit-technical">
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((value) => !value)}
        >
          <span>{t("audit.technicalDetails")}</span>
          <span className="hn-audit-technical-hint">
            {t("audit.technicalHint")}
          </span>
          <UiIcon name="angle-small-down" size="sm" />
        </button>
      </h3>
      <dl id={panelId} className="hn-audit-technical-grid" hidden={!open}>
        <DetailField
          label={t("audit.requestId")}
          value={
            log.request_id ? (
              <span title={log.request_id}>
                <CopyableId value={log.request_id} />
              </span>
            ) : (
              t("audit.notRecorded")
            )
          }
        />
        <DetailField
          label={t("audit.fieldRecordId")}
          value={<CopyableId value={log.id} />}
        />
        <DetailField
          label={t("audit.errorCode")}
          value={log.error_code || t("audit.notRecorded")}
        />
      </dl>
    </section>
  );
}

export interface AuditLogDetailDrawerProps {
  open: boolean;
  onClose: () => void;
  auditLog: AuditLog | null;
}

export function AuditLogDetailDrawer({
  open,
  onClose,
  auditLog,
}: AuditLogDetailDrawerProps) {
  const t = useT();
  if (!auditLog) return null;
  const objectCode = auditObjectCode(auditLog);
  const changes = auditDataChanges(auditLog);
  const reason = auditReasonText(auditLog.reason);
  const facts = [
    {
      icon: "clock",
      label: t("audit.colTime"),
      value: (
        <time dateTime={auditLog.created_at}>
          {formatDateTime(auditLog.created_at)}
        </time>
      ),
    },
    {
      icon: "apps",
      label: t("audit.colModule"),
      value: AUDIT_MODULE_LABELS[auditLog.module] || t("audit.moduleOther"),
    },
    {
      icon: "marker",
      label: t("audit.colIp"),
      value: auditLog.ip_address || t("audit.notRecorded"),
    },
  ];
  return (
    <UiDrawer
      className="hn-settings-dialog hn-audit-drawer"
      open={open}
      onClose={onClose}
      width={680}
      title={
        <span className="hn-audit-drawer-title">
          <span>{t("audit.detailTitle")}</span>
          <ActionIconButton
            kind="close"
            label={t("common.close")}
            onClick={onClose}
          />
        </span>
      }
      actions={
        <p className="hn-audit-readonly-note">
          <UiIcon name="info" size="sm" />
          <span>{t("audit.readOnlyNotice")}</span>
        </p>
      }
    >
      <div className="hn-audit-detail-content">
        <section className="hn-audit-event">
          <AuditActorAvatar log={auditLog} />
          <div className="hn-audit-event-text">
            <EventSentence log={auditLog} />
            <p className="hn-audit-event-object">
              <span title={auditLog.object_type}>
                {auditObjectTypeLabel(auditLog.object_type)}
              </span>{" "}
              {objectCode ? (
                <strong>{objectCode}</strong>
              ) : auditLog.object_id ? (
                <CopyableId value={auditLog.object_id} />
              ) : null}
            </p>
            {auditLog.actor?.display_name && auditLog.actor.email ? (
              <span className="hn-audit-secondary">{auditLog.actor.email}</span>
            ) : null}
          </div>
          <UiStatusBadge
            className="hn-audit-result"
            tone={auditResultTone(auditLog.result)}
            data-settings-tone={auditResultTone(auditLog.result)}
            label={
              auditResultLabel(auditLog.result) || t("audit.resultUnknown")
            }
          />
          {reason ? (
            <p className="hn-audit-event-reason">
              <span>{t("audit.reason")}: </span>
              {reason}
            </p>
          ) : null}
        </section>
        <dl className="hn-audit-facts">
          {facts.map((fact) => (
            <div key={fact.icon}>
              <dt>
                <UiIcon name={fact.icon} size="sm" />
                {fact.label}
              </dt>
              <dd>{fact.value}</dd>
            </div>
          ))}
        </dl>
        <section
          className="hn-audit-detail-section"
          aria-labelledby="audit-event-changes"
        >
          <h3>
            <span id="audit-event-changes">{t("audit.changeContent")}</span>
            {changes.length ? (
              <span className="hn-audit-change-count">
                {t("audit.changeCount", { count: changes.length })}
              </span>
            ) : null}
          </h3>
          {changes.length ? (
            <div
              className="hn-audit-changes"
              role="table"
              aria-label={t("audit.changeContent")}
            >
              <div className="hn-audit-change-header" role="row">
                <span role="columnheader">{t("audit.changeField")}</span>
                <span role="columnheader">{t("audit.beforeData")}</span>
                <span role="columnheader">{t("audit.afterData")}</span>
              </div>
              {changes.map((change) => (
                <div
                  key={change.key}
                  className="hn-audit-change"
                  role="row"
                  data-changed={change.changed}
                >
                  <strong className="hn-audit-change-name" role="rowheader">
                    {change.label}
                  </strong>
                  <div
                    className="hn-audit-change-before"
                    role="cell"
                    data-recorded={change.before !== undefined}
                  >
                    {change.before ?? t("audit.notRecorded")}
                  </div>
                  <UiIcon name="arrow-right" size="sm" />
                  <div
                    className="hn-audit-change-after"
                    role="cell"
                    data-recorded={change.after !== undefined}
                  >
                    {change.after ?? t("audit.notRecorded")}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="hn-audit-secondary">{t("audit.noChanges")}</p>
          )}
        </section>
        <TechnicalDetails key={auditLog.id} log={auditLog} />
      </div>
    </UiDrawer>
  );
}
