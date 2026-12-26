import { useRef, type ReactNode } from "react";
import { IamUserAvatar } from "@/modules/iam/components/IamUserAvatar";
import type { IamUser } from "@/modules/iam/types/iam.types";
import { ColumnMenuTh } from "@/shared/components/data-display/ColumnMenuTh";
import { rowActivationProps } from "@/shared/components/data-display/row-activation";
import { useClientSort } from "@/shared/components/data-display/useClientSort";
import {
  pinnedCellProps,
  usePinnedColumns,
  usePinnedOffsets,
} from "@/shared/components/data-display/usePinnedColumns";
import { mvpRowNumber } from "@/shared/components/mvp/MvpSelectionCell";
import {
  IAM_USER_STATUS_LABELS,
  businessLabel,
} from "@/shared/constants/business-labels";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { TABLE_PAGE_SIZE_OPTIONS } from "@/shared/constants/table-pagination";
import { UI_STATE, uiStateProps } from "@/shared/constants/ui-state";
import { useT } from "@/shared/i18n/useT";
import { UiIcon, UiPagination, UiSelect } from "@/shared/ui";

const COLUMN_KEYS = [
  "index",
  "name",
  "department",
  "role",
  "scope",
  "lastLogin",
  "status",
] as const;
const DEFAULT_PINNED = ["index", "name"] as const;

const STATUS_CLASS: Record<string, string> = {
  ACTIVE: " hn-inbound-status--posted",
  LOCKED: " hn-inbound-status--cancelled",
};

export interface IamUserTableProps {
  users: IamUser[];
  total: number;
  page: number;
  perPage: number;
  loading: boolean;
  fetching: boolean;
  failed: boolean;
  canManage: boolean;
  departmentLabel: (user: IamUser) => string;
  scopeLabel: (user: IamUser) => string;
  lastLoginLabel: (user: IamUser) => string;
  /** Thời hạn vai trò chính: chữ ngắn trong ô và đủ khoảng ngày khi rê chuột. */
  roleTerm: (user: IamUser) => { short: string; full: string } | null;
  onView: (user: IamUser) => void;
  onEdit: (user: IamUser) => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}

/** Bảng người dùng theo khung danh sách IN-01 (inbound-list.css). */
export function IamUserTable({
  users,
  total,
  page,
  perPage,
  loading,
  fetching,
  failed,
  canManage,
  departmentLabel,
  scopeLabel,
  lastLoginLabel,
  roleTerm,
  onView,
  onEdit,
  onPageChange,
  onPageSizeChange,
}: IamUserTableProps) {
  const t = useT();
  const tableRef = useRef<HTMLTableElement>(null);
  const pins = usePinnedColumns(
    "hn.iam.user.list.pinnedColumns",
    COLUMN_KEYS,
    DEFAULT_PINNED,
  );
  usePinnedOffsets(tableRef, pins.pinned);
  /** Sắp xếp các dòng của trang đang xem, như danh sách phiếu nhập. */
  const { sortedRows, sortState, setSort, originalIndexOf } = useClientSort(
    users,
    {
      name: (user) => user.display_name,
      department: departmentLabel,
      role: (user) => user.roles?.[0]?.role_name,
      scope: scopeLabel,
      status: (user) => user.status,
      lastLogin: (user) => user.last_login_at ?? undefined,
    },
  );

  const columns: Record<
    (typeof COLUMN_KEYS)[number],
    {
      label: string;
      thClass: string;
      tdClass?: string;
      cell: (user: IamUser) => ReactNode;
    }
  > = {
    index: {
      label: "#",
      thClass: "hn-inbound-col-index",
      tdClass: "hn-inbound-index",
      cell: (user) => mvpRowNumber(page, perPage, originalIndexOf(user)),
    },
    name: {
      label: t("iam.user.colUser"),
      thClass: "hn-iam-col-user",
      tdClass: "hn-inbound-code",
      cell: (user) => (
        <div className="hn-iam-identity">
          <IamUserAvatar user={user} />
          <div>
            <span className="hn-iam-user-name" title={user.display_name}>
              {user.display_name}
            </span>
            {user.email ? (
              <span className="hn-iam-user-sub" title={user.email}>
                {user.email}
              </span>
            ) : null}
          </div>
        </div>
      ),
    },
    department: {
      label: t("iam.user.colDepartment"),
      thClass: "hn-iam-col-department",
      cell: departmentLabel,
    },
    role: {
      label: t("iam.user.colRole"),
      thClass: "hn-iam-col-role",
      cell: (user) => {
        const extra = (user.roles?.length ?? 0) - 1;
        const term = roleTerm(user);
        const notes = [
          extra > 0 ? t("iam.userUi.extraRoleShort", { count: extra }) : "",
          term?.short ?? "",
        ].filter(Boolean);
        return (
          <>
            {user.roles?.[0]?.role_name ?? t("iam.user.unassigned")}
            {notes.length ? (
              <span className="hn-iam-user-sub" title={term?.full}>
                {notes.join(" · ")}
              </span>
            ) : null}
          </>
        );
      },
    },
    scope: {
      label: t("iam.user.colScope"),
      thClass: "hn-iam-col-scope",
      cell: scopeLabel,
    },
    lastLogin: {
      label: t("iam.user.colLastLogin"),
      thClass: "hn-iam-col-last-login",
      cell: lastLoginLabel,
    },
    status: {
      label: t("iam.user.colStatus"),
      thClass: "hn-iam-col-status",
      cell: (user) => (
        <span className={`hn-inbound-status${STATUS_CLASS[user.status] ?? ""}`}>
          <i />
          {businessLabel(IAM_USER_STATUS_LABELS, user.status)}
        </span>
      ),
    },
  };
  const orderedKeys = pins.order as (typeof COLUMN_KEYS)[number][];
  const offset = (page - 1) * perPage;

  return (
    <>
      <div
        className={`hn-inbound-table-region${loading ? " is-loading" : ""}`}
        role="region"
        aria-label={t("iam.tab.users")}
        tabIndex={0}
        aria-busy={loading || fetching}
      >
        {loading ? (
          <div
            className="hn-inbound-loading"
            role="status"
            {...uiStateProps(UI_STATE.LOADING, "ui-state-loading-table")}
          >
            {t("iam.user.loadingData")}
          </div>
        ) : null}
        <table className="hn-inbound-table" ref={tableRef}>
          <thead>
            <tr>
              {orderedKeys.map((key) => (
                <ColumnMenuTh
                  key={key}
                  colKey={key}
                  label={columns[key].label}
                  className={columns[key].thClass}
                  sortable={key !== "index"}
                  sortState={sortState}
                  onSort={setSort}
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
            {sortedRows.map((user) => (
              <tr
                key={user.user_id}
                {...rowActivationProps(() => onView(user))}
              >
                {orderedKeys.map((key) => {
                  const pin = pinnedCellProps(
                    key,
                    pins.isPinned(key),
                    pins.lastPinned === key,
                  );
                  return (
                    <td
                      key={key}
                      data-col={pin["data-col"]}
                      data-label={
                        key === "index" || key === "name"
                          ? undefined
                          : columns[key].label
                      }
                      style={pin.style}
                      className={
                        [columns[key].tdClass, pin.className]
                          .filter(Boolean)
                          .join(" ") || undefined
                      }
                    >
                      {columns[key].cell(user) || EMPTY_TEXT}
                    </td>
                  );
                })}
                <td className="hn-inbound-actions-cell hn-col-pinned-right">
                  <div className="hn-inbound-row-view">
                    <button
                      type="button"
                      aria-label={`${t(canManage ? "iam.user.edit" : "iam.userUi.view")} ${user.display_name}`}
                      onClick={() => (canManage ? onEdit(user) : onView(user))}
                    >
                      {t(canManage ? "iam.user.edit" : "iam.userUi.view")}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!loading && !failed && !sortedRows.length ? (
          <div
            className="hn-inbound-empty"
            role="status"
            {...uiStateProps(UI_STATE.EMPTY, "ui-state-empty-table")}
          >
            <UiIcon name="search" size="lg" />
            <strong>{t("iam.user.empty")}</strong>
            <span>{t("iam.userUi.emptyHint")}</span>
          </div>
        ) : null}
      </div>
      <footer className="hn-inbound-pagination">
        <div className="hn-inbound-page-info">
          <span aria-live="polite">
            {t("iam.userUi.range", {
              from: sortedRows.length ? offset + 1 : 0,
              to: sortedRows.length ? offset + sortedRows.length : 0,
              total,
            })}
          </span>
          <UiSelect
            kind="page-size"
            aria-label={t("iam.user.pageSizeAria")}
            menuClassName="hn-inbound-menu"
            value={perPage}
            onChange={(value) => onPageSizeChange(Number(value))}
            options={TABLE_PAGE_SIZE_OPTIONS.map((size) => ({
              value: size,
              label: t("shared.table.perPage", { size }),
            }))}
          />
        </div>
        <div className="hn-inbound-pagination-controls">
          <UiPagination
            page={page}
            pageSize={perPage}
            total={total}
            onPageChange={onPageChange}
            showTotal={false}
          />
        </div>
      </footer>
    </>
  );
}
