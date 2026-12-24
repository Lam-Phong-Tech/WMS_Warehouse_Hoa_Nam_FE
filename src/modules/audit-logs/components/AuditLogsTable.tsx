import { useRef, type ReactNode } from "react";
import { useT } from "@/shared/i18n/useT";
import { UiIcon } from "@/shared/ui";
import { ColumnMenuTh } from "@/shared/components/data-display/ColumnMenuTh";
import {
  pinnedCellProps,
  usePinnedColumns,
  usePinnedOffsets,
} from "@/shared/components/data-display/usePinnedColumns";
import { rowActivationProps } from "@/shared/components/data-display/row-activation";
import { MvpSelectionCheckbox } from "@/shared/components/mvp/MvpSelectionCell";
import { UI_STATE, uiStateProps } from "@/shared/constants/ui-state";
import type { RowSelectionState } from "@/shared/hooks/useRowSelection";
import { AUDIT_MODULE_LABELS } from "@/shared/constants/business-labels";
import { formatDate, formatDateTime } from "@/shared/utils/format-date";
import {
  auditActionLabel,
  auditObjectCode,
  auditObjectTypeLabel,
  auditResultLabel,
  auditResultTone,
} from "../constants/audit-log-labels";
import type { AuditLog } from "../types/audit-logs.types";
import { AuditActorAvatar } from "./AuditActorAvatar";

const COLUMN_KEYS = [
  "index",
  "created_at",
  "action",
  "actor",
  "object",
  "module",
] as const;
const DEFAULT_PINNED = ["index", "created_at", "action"] as const;
/** Cột BE sắp xếp được (`sort_by`). */
const SORTABLE_KEYS: readonly string[] = ["created_at", "action", "module"];
/** Ô chọn luôn đứng đầu và ghim trái, không có menu cột. */
const SELECT_KEY = "select";
const RESULT_CLASS: Record<string, string> = {
  success: " hn-inbound-status--posted",
  error: " hn-inbound-status--cancelled",
};

export interface AuditLogsTableProps {
  data: AuditLog[];
  loading?: boolean;
  error?: unknown;
  page: number;
  perPage: number;
  selection: RowSelectionState;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
  onView: (auditLog: AuditLog) => void;
  onSortChange: (field?: string, order?: "asc" | "desc") => void;
}

/** Bảng theo khung danh sách phiếu nhập IN-01 (inbound-list.css). */
export function AuditLogsTable({
  data,
  loading,
  error,
  page,
  perPage,
  selection,
  sortBy,
  sortOrder,
  onView,
  onSortChange,
}: AuditLogsTableProps) {
  const t = useT();
  const tableRef = useRef<HTMLTableElement>(null);
  const pins = usePinnedColumns(
    "hn.audit.list.pinnedColumns",
    COLUMN_KEYS,
    DEFAULT_PINNED,
  );
  usePinnedOffsets(tableRef, [SELECT_KEY, ...pins.pinned]);
  const selectPin = pinnedCellProps(SELECT_KEY, true, false);

  const columns: Record<
    (typeof COLUMN_KEYS)[number],
    {
      label: string;
      thClass: string;
      tdClass?: string;
      cell: (row: AuditLog, index: number) => ReactNode;
    }
  > = {
    index: {
      label: t("shared.table.rowNumber"),
      thClass: "hn-inbound-col-index",
      tdClass: "hn-inbound-index",
      cell: (_row, index) => (page - 1) * perPage + index + 1,
    },
    created_at: {
      label: t("audit.colTime"),
      thClass: "hn-audit-col-time",
      tdClass: "hn-inbound-posting-cell",
      cell: (row) => (
        <>
          <time dateTime={row.created_at}>{formatDate(row.created_at)}</time>
          <span className="hn-inbound-posting-by">
            {formatDateTime(row.created_at)
              .replace(formatDate(row.created_at), "")
              .trim()}
          </span>
        </>
      ),
    },
    action: {
      label: t("audit.colAction"),
      thClass: "hn-audit-col-action",
      tdClass: "hn-audit-action-cell",
      cell: (row) => {
        const tone = auditResultTone(row.result);
        return (
          <>
            <strong>{auditActionLabel(row.action)}</strong>
            <div className="hn-inbound-code-status">
              <span
                className={`hn-inbound-status hn-audit-row-result${RESULT_CLASS[tone] ?? ""}`}
                data-audit-result={row.result || "UNKNOWN"}
                data-settings-tone={tone}
              >
                <i />
                {auditResultLabel(row.result) || t("audit.resultUnknown")}
              </span>
            </div>
          </>
        );
      },
    },
    actor: {
      label: t("audit.colActor"),
      thClass: "hn-audit-col-actor",
      cell: (row) => {
        const name =
          row.actor?.display_name || row.actor?.email || t("audit.system");
        return (
          <div className="hn-audit-actor">
            <AuditActorAvatar log={row} />
            <div className="hn-audit-cell-lines">
              <strong title={name}>{name}</strong>
              {row.actor?.email && row.actor.display_name ? (
                <span title={row.actor.email}>{row.actor.email}</span>
              ) : null}
            </div>
          </div>
        );
      },
    },
    object: {
      label: t("audit.colObject"),
      thClass: "hn-audit-col-object",
      cell: (row) => {
        const code = auditObjectCode(row);
        return (
          <div className="hn-audit-cell-lines">
            <span title={row.object_type}>
              {auditObjectTypeLabel(row.object_type)}
            </span>
            {code ? (
              <span className="hn-audit-object-code" title={code}>
                {code}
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
        );
      },
    },
    module: {
      label: t("audit.colModule"),
      thClass: "hn-audit-col-module",
      cell: (row) => AUDIT_MODULE_LABELS[row.module] || t("audit.moduleOther"),
    },
  };
  const order = pins.order as (typeof COLUMN_KEYS)[number][];

  return (
    <div
      className={`hn-inbound-table-region${loading ? " is-loading" : ""}`}
      aria-busy={loading}
    >
      {loading ? (
        <div
          className="hn-inbound-loading"
          role="status"
          {...uiStateProps(UI_STATE.LOADING, "ui-state-loading-table")}
        >
          {t("shared.table.loading")}
        </div>
      ) : null}
      <table className="hn-inbound-table" ref={tableRef}>
        <thead>
          <tr>
            <th
              className={`hn-audit-col-select ${selectPin.className}`}
              style={selectPin.style}
              data-col={SELECT_KEY}
            >
              <MvpSelectionCheckbox
                checked={selection.isAllSelected}
                indeterminate={selection.isIndeterminate}
                onChange={selection.toggleAll}
                ariaLabel={t("audit.selectAllAria")}
              />
            </th>
            {order.map((key) => (
              <ColumnMenuTh
                key={key}
                colKey={key}
                label={columns[key].label}
                className={columns[key].thClass}
                sortable={SORTABLE_KEYS.includes(key)}
                sortState={{ key: sortBy, direction: sortOrder }}
                onSort={(field, direction) =>
                  onSortChange(direction ? field : undefined, direction)
                }
                pinned={pins.isPinned(key)}
                pinEdge={pins.lastPinned === key}
                onPin={pins.pin}
                onUnpin={pins.unpin}
              />
            ))}
            <th className="hn-inbound-col-actions hn-col-pinned-right">
              {t("shared.table.actionsColumn")}
            </th>
          </tr>
        </thead>
        <tbody>
          {data.map((row, index) => (
            <tr key={row.id} {...rowActivationProps(() => onView(row))}>
              <td
                className={`hn-audit-select-cell ${selectPin.className}`}
                style={selectPin.style}
                data-col={SELECT_KEY}
                // Tick chọn dòng không được mở luôn khung chi tiết.
                onClick={(event) => event.stopPropagation()}
              >
                <MvpSelectionCheckbox
                  checked={selection.isSelected(row.id)}
                  onChange={(checked) => selection.toggleOne(row.id, checked)}
                  ariaLabel={t("audit.selectRowAria", {
                    time: formatDateTime(row.created_at),
                  })}
                />
              </td>
              {order.map((key) => {
                const pin = pinnedCellProps(
                  key,
                  pins.isPinned(key),
                  pins.lastPinned === key,
                );
                return (
                  <td
                    key={key}
                    data-col={pin["data-col"]}
                    data-label={columns[key].label}
                    style={pin.style}
                    className={
                      [columns[key].tdClass, pin.className]
                        .filter(Boolean)
                        .join(" ") || undefined
                    }
                  >
                    {columns[key].cell(row, index)}
                  </td>
                );
              })}
              <td className="hn-inbound-actions-cell hn-col-pinned-right">
                <div className="hn-inbound-row-view">
                  <button
                    type="button"
                    aria-label={t("audit.rowDetailAria")}
                    onClick={() => onView(row)}
                  >
                    {t("audit.viewRow")}
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!loading && !error && !data.length ? (
        <div
          className="hn-inbound-empty"
          {...uiStateProps(UI_STATE.EMPTY, "ui-state-empty-table")}
        >
          <UiIcon name="document" size="lg" />
          <strong>{t("audit.empty")}</strong>
        </div>
      ) : null}
    </div>
  );
}
