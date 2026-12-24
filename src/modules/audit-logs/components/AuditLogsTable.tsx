import { useState } from "react";
import { useProfileAvatarUrl } from "@/modules/auth/hooks/use-profile-avatar-url";
import { http } from "@/shared/api/http";
import { useT } from "@/shared/i18n/useT";
import { UiIcon, UiStatusBadge } from "@/shared/ui";
import {
  ResponsiveDataTable,
  type ResponsiveTableColumn,
} from "@/shared/components/data-display/ResponsiveDataTable";
import type { ClientSortState } from "@/shared/components/data-display/useClientSort";
import { tableEmptyText } from "@/shared/components/feedback/BusinessState";
import type { RowSelectionState } from "@/shared/hooks/useRowSelection";
import type { AuditLog } from "../types/audit-logs.types";
import { formatDate, formatDateTime } from "@/shared/utils/format-date";
import { AUDIT_MODULE_LABELS } from "@/shared/constants/business-labels";
import {
  auditActionLabel,
  auditObjectCode,
  auditObjectTypeLabel,
  auditResultLabel,
  auditResultTone,
} from "../constants/audit-log-labels";
import { RowActionButton } from "@/shared/components/actions";
import { MvpSelectionCheckbox } from "@/shared/components/mvp/MvpSelectionCell";

function AuditActorAvatar({ log }: { log: AuditLog }) {
  const url = useProfileAvatarUrl(
    log.actor?.user_id ?? "",
    log.actor?.avatar,
    () =>
      http.downloadBlob(
        `/audit-logs/${encodeURIComponent(log.id)}/actor-avatar`,
      ),
  );
  const [failedUrl, setFailedUrl] = useState("");

  return (
    <span className="hn-audit-actor-icon" aria-hidden="true">
      {url && url !== failedUrl ? (
        <img src={url} alt="" onError={() => setFailedUrl(url)} />
      ) : (
        <UiIcon name="user" size="sm" />
      )}
    </span>
  );
}

export interface AuditLogsTableProps {
  data: AuditLog[];
  loading?: boolean;
  error?: unknown;
  page: number;
  perPage: number;
  selection: RowSelectionState;
  onView?: (auditLog: AuditLog) => void;
  onSortChange?: (field?: string, order?: "asc" | "desc") => void;
}

export function AuditLogsTable({
  data,
  loading,
  error,
  page,
  perPage,
  selection,
  onView,
  onSortChange,
}: AuditLogsTableProps) {
  const t = useT();
  const [sortState, setSortState] = useState<ClientSortState>({
    direction: undefined,
  });
  const rowNumbers = new Map(
    data.map((row, index) => [row.id, (page - 1) * perPage + index + 1]),
  );
  // Same presentation as the outbound document list. Every column has a share:
  // an unbounded action/object column absorbs spare space and squeezes the
  // actor and module despite their content.
  const columns: ResponsiveTableColumn<AuditLog>[] = [
    {
      key: "select",
      width: "4%",
      align: "center",
      mobileLabel: t("shared.table.selectRow"),
      header: (
        <MvpSelectionCheckbox
          checked={selection.isAllSelected}
          indeterminate={selection.isIndeterminate}
          onChange={selection.toggleAll}
          ariaLabel={t("audit.selectAllAria")}
        />
      ),
      render: (row) => (
        <span onClick={(event) => event.stopPropagation()}>
          <MvpSelectionCheckbox
            checked={selection.isSelected(row.id)}
            onChange={(checked) => selection.toggleOne(row.id, checked)}
            ariaLabel={t("audit.selectRowAria", {
              time: formatDateTime(row.created_at),
            })}
          />
        </span>
      ),
    },
    {
      key: "row_no",
      header: t("shared.table.rowNumber"),
      width: "4%",
      align: "center",
      hideOnMobile: true,
      render: (row) => rowNumbers.get(row.id),
    },
    {
      key: "created_at",
      header: t("audit.colTime"),
      width: "12%",
      sortable: true,
      sortType: "value",
      render: (row) => (
        <time className="hn-audit-time" dateTime={row.created_at}>
          <span>{formatDate(row.created_at)}</span>{" "}
          <span>
            {formatDateTime(row.created_at)
              .replace(formatDate(row.created_at), "")
              .trim()}
          </span>
        </time>
      ),
    },
    {
      key: "actor_email",
      header: t("audit.colActor"),
      width: "18%",
      render: (row) => (
        <div className="hn-audit-actor">
          <AuditActorAvatar log={row} />
          <div className="hn-audit-cell-lines">
            <strong
              title={
                row.actor?.display_name || row.actor?.email || t("audit.system")
              }
            >
              {row.actor?.display_name || row.actor?.email || t("audit.system")}
            </strong>
            {row.actor?.email && row.actor.display_name ? (
              <span title={row.actor.email}>{row.actor.email}</span>
            ) : null}
          </div>
        </div>
      ),
    },
    {
      key: "action",
      header: t("audit.colAction"),
      width: "14%",
      sortable: true,
      truncate: 2,
      render: (row) => (
        <strong
          className="hn-audit-action"
          title={auditActionLabel(row.action)}
        >
          {auditActionLabel(row.action)}
        </strong>
      ),
    },
    {
      key: "object",
      header: t("audit.colObject"),
      width: "18%",
      render: (row) => (
        <div className="hn-audit-cell-lines">
          <span title={row.object_type}>
            {auditObjectTypeLabel(row.object_type)}
          </span>
          {auditObjectCode(row) ? (
            <span
              className="hn-audit-object-code"
              title={auditObjectCode(row) || undefined}
            >
              {auditObjectCode(row)}
            </span>
          ) : row.object_id ? (
            <span title={row.object_id}>
              #
              {row.object_id.length > 14
                ? `${row.object_id.slice(0, 8)}…${row.object_id.slice(-4)}`
                : row.object_id}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: "module",
      header: t("audit.colModule"),
      width: "13%",
      sortable: true,
      truncate: 2,
      render: (row) => (
        <span
          className="hn-audit-module"
          title={AUDIT_MODULE_LABELS[row.module] || t("audit.moduleOther")}
        >
          {AUDIT_MODULE_LABELS[row.module] || t("audit.moduleOther")}
        </span>
      ),
    },
    {
      key: "result",
      header: t("audit.colResult"),
      width: "13%",
      render: (row) => (
        <UiStatusBadge
          className="hn-audit-result"
          data-audit-result={row.result || "UNKNOWN"}
          data-settings-tone={auditResultTone(row.result)}
          tone={auditResultTone(row.result)}
          label={auditResultLabel(row.result) || t("audit.resultUnknown")}
        />
      ),
    },
  ];
  return (
    <ResponsiveDataTable
      headerCellStyle={{
        backgroundColor: "var(--ops-table-header)",
        backgroundImage: "none",
        color: "var(--ops-heading)",
        fontSize: 16,
        fontWeight: 800,
        letterSpacing: "0.02em",
        lineHeight: "24px",
        textTransform: "uppercase",
      }}
      columns={columns}
      rows={data}
      rowKey={(row) => row.id}
      loading={loading}
      emptyText={tableEmptyText(error ?? null, t("audit.empty"))}
      sortState={onSortChange ? sortState : undefined}
      onSortChange={
        onSortChange
          ? (key) => {
              const direction =
                sortState.key !== key || !sortState.direction
                  ? "asc"
                  : sortState.direction === "asc"
                    ? "desc"
                    : undefined;
              setSortState({ key: direction ? key : undefined, direction });
              onSortChange(direction ? key : undefined, direction);
            }
          : undefined
      }
      onRowClick={onView}
      actionColumnWidth="4%"
      renderRowActions={
        onView
          ? (row) => (
              <RowActionButton
                kind="view"
                aria-label={t("audit.rowDetailAria")}
                onClick={() => onView(row)}
              />
            )
          : undefined
      }
    />
  );
}
