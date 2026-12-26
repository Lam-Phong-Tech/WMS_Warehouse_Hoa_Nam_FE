import { useState, type ReactNode } from "react";
import type { IamPermission, IamRole } from "@/modules/iam/types/iam.types";
import { rowActivationProps } from "@/shared/components/data-display/row-activation";
import { ApiErrorAlert } from "@/shared/components/feedback/ApiErrorAlert";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { TABLE_PAGE_SIZE_OPTIONS } from "@/shared/constants/table-pagination";
import { UI_STATE, uiStateProps } from "@/shared/constants/ui-state";
import { useT } from "@/shared/i18n/useT";
import { normalizeVietnamese } from "@/shared/lib/vn-address/vn-address.format";
import { Menu, MenuItem, UiIcon, UiPagination, UiSelect } from "@/shared/ui";
import {
  countGranted,
  grantedIds,
  isSystemRole,
  scopeLabel,
  sortRoles,
  STATUS_LABEL_KEYS,
  type IamRoleTab,
} from "./iam-role";
import { IamRoleSearch, IamRoleSegments } from "./IamRoleSearch";

export interface IamRoleFilters {
  keyword: string;
  status: "" | IamRole["status"];
  page: number;
  perPage: number;
}

interface Props {
  roles?: IamRole[];
  error: unknown;
  fetching: boolean;
  onRetry: () => void;
  permissions: IamPermission[];
  /** undefined = chưa có dữ liệu nhân viên hoặc không được xem. */
  memberCount: (role: IamRole) => number | undefined;
  canManage: boolean;
  filters: IamRoleFilters;
  onFiltersChange: (patch: Partial<IamRoleFilters>) => void;
  onOpen: (role: IamRole, tab: IamRoleTab) => void;
  onDuplicate: (role: IamRole) => void;
  onToggleStatus: (role: IamRole) => void;
  onDelete: (role: IamRole) => void;
}

export function IamRoleTable({
  roles,
  error,
  fetching,
  onRetry,
  permissions,
  memberCount,
  canManage,
  filters,
  onFiltersChange,
  onOpen,
  onDuplicate,
  onToggleStatus,
  onDelete,
}: Props) {
  const t = useT();
  const [menu, setMenu] = useState<{ anchor: HTMLElement; role: IamRole }>();
  const { keyword, status, perPage } = filters;
  const search = normalizeVietnamese(keyword);
  const rows = sortRoles(roles ?? []).filter(
    (role) =>
      (!status || role.status === status) &&
      normalizeVietnamese(`${role.role_name} ${role.role_code}`).includes(
        search,
      ),
  );
  const page = Math.min(
    filters.page,
    Math.max(1, Math.ceil(rows.length / perPage)),
  );
  const offset = (page - 1) * perPage;
  const pageRows = rows.slice(offset, offset + perPage);
  const loading = !roles && !error;

  const menuItem = (
    key: string,
    label: ReactNode,
    run: (role: IamRole) => void,
    disabled = false,
  ) => (
    <MenuItem
      key={key}
      className="hn-col-menu__item"
      disabled={disabled}
      onClick={() => {
        if (!menu) return;
        setMenu(undefined);
        run(menu.role);
      }}
    >
      {label}
    </MenuItem>
  );

  const menuItems = (role: IamRole) => [
    menuItem("permissions", t("iam.roleUi.menuPermissions"), (target) =>
      onOpen(target, "permissions"),
    ),
    menuItem("info", t("iam.roleUi.menuInfo"), (target) =>
      onOpen(target, "info"),
    ),
    menuItem("members", t("iam.roleUi.menuMembers"), (target) =>
      onOpen(target, "members"),
    ),
    menuItem("duplicate", t("iam.roleUi.menuDuplicate"), onDuplicate),
    menuItem(
      "status",
      t(
        role.status === "ACTIVE"
          ? "iam.roleUi.deactivate"
          : "iam.roleUi.activate",
      ),
      onToggleStatus,
    ),
    menuItem(
      "delete",
      t("iam.roleUi.deleteRole"),
      onDelete,
      Boolean(memberCount(role)),
    ),
  ];

  return (
    <>
      <div className="hn-iam-role-toolbar">
        <IamRoleSearch
          label={t("iam.role.searchAria")}
          value={keyword}
          onChange={(value) => onFiltersChange({ keyword: value, page: 1 })}
        />
        <IamRoleSegments
          label={t("iam.role.fieldStatus")}
          value={status}
          onChange={(value) => onFiltersChange({ status: value, page: 1 })}
          options={[
            { value: "", label: t("iam.userUi.all") },
            { value: "ACTIVE", label: t("iam.role.statusActive") },
            { value: "INACTIVE", label: t("iam.role.statusInactive") },
          ]}
        />
      </div>
      <section
        className="hn-inbound-list-card"
        aria-label={t("iam.role.listTitle")}
      >
        {error ? (
          <div className="hn-inbound-error">
            <ApiErrorAlert
              error={error}
              title={t("iam.roleUi.listLoadError")}
              onRetry={onRetry}
            />
          </div>
        ) : null}
        <div
          className={`hn-inbound-table-region${loading ? " is-loading" : ""}`}
          aria-busy={fetching}
        >
          {loading ? (
            <div
              className="hn-inbound-loading"
              role="status"
              {...uiStateProps(UI_STATE.LOADING, "ui-state-loading-table")}
            >
              {t("common.loadingData")}
            </div>
          ) : null}
          <table className="hn-inbound-table">
            <thead>
              <tr>
                <th className="hn-inbound-col-index">#</th>
                <th className="hn-iam-role-col-name">
                  {t("iam.user.colRole")}
                </th>
                <th className="hn-iam-role-col-optional">
                  {t("iam.role.fieldScope")}
                </th>
                <th className="hn-iam-role-col-grants">
                  {t("iam.roleUi.tabPermissions")}
                </th>
                <th>{t("iam.userUi.title")}</th>
                <th>{t("iam.role.fieldStatus")}</th>
                <th className="hn-inbound-col-actions">
                  {t("shared.table.actionsColumn")}
                </th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((role, index) => {
                const granted = countGranted(
                  grantedIds(role, permissions),
                  permissions,
                );
                const editable = canManage && !isSystemRole(role);
                const action = t(
                  editable ? "iam.user.edit" : "iam.userUi.view",
                );
                return (
                  <tr
                    key={role.role_id}
                    {...rowActivationProps(() => onOpen(role, "permissions"))}
                  >
                    <td className="hn-inbound-index">{offset + index + 1}</td>
                    <td className="hn-inbound-code">
                      <span className="hn-iam-user-name">{role.role_name}</span>
                      <span className="hn-iam-user-sub">{role.role_code}</span>
                    </td>
                    <td
                      className="hn-iam-role-col-optional"
                      data-label={t("iam.role.fieldScope")}
                    >
                      {scopeLabel(role, t)}
                    </td>
                    <td data-label={t("iam.roleUi.tabPermissions")}>
                      {permissions.length ? (
                        <span className="hn-iam-role-grants">
                          <progress
                            value={granted}
                            max={permissions.length}
                            aria-hidden="true"
                          />
                          {granted}/{permissions.length}
                        </span>
                      ) : (
                        EMPTY_TEXT
                      )}
                    </td>
                    <td data-label={t("iam.userUi.title")}>
                      {memberCount(role) ?? EMPTY_TEXT}
                    </td>
                    <td>
                      <span
                        className={`hn-inbound-status${role.status === "ACTIVE" ? " hn-inbound-status--posted" : ""}`}
                      >
                        <i />
                        {t(STATUS_LABEL_KEYS[role.status])}
                      </span>
                    </td>
                    <td className="hn-inbound-actions-cell">
                      <div className="hn-inbound-row-view">
                        <button
                          type="button"
                          aria-label={`${action} ${role.role_name}`}
                          onClick={() => onOpen(role, "permissions")}
                        >
                          {action}
                        </button>
                        {editable ? (
                          <button
                            type="button"
                            className="hn-inbound-row-more"
                            aria-label={t("iam.roleUi.moreAria", {
                              name: role.role_name,
                            })}
                            title={t("iam.roleUi.otherActions")}
                            aria-haspopup="menu"
                            aria-expanded={menu?.role.role_id === role.role_id}
                            onClick={(event) =>
                              setMenu({ anchor: event.currentTarget, role })
                            }
                          >
                            <UiIcon
                              name="angle-small-down"
                              aria-hidden="true"
                            />
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {roles && !pageRows.length ? (
            <div
              className="hn-inbound-empty"
              role="status"
              {...uiStateProps(UI_STATE.EMPTY, "ui-state-empty-table")}
            >
              <UiIcon name="search" size="lg" />
              <strong>
                {t(
                  roles.length
                    ? "iam.roleUi.roleSearchEmpty"
                    : "iam.role.listEmpty",
                )}
              </strong>
              {roles.length ? <span>{t("iam.userUi.emptyHint")}</span> : null}
            </div>
          ) : null}
        </div>
        <footer className="hn-inbound-pagination">
          <div className="hn-inbound-page-info">
            <span aria-live="polite">
              {t("iam.roleUi.range", {
                from: pageRows.length ? offset + 1 : 0,
                to: offset + pageRows.length,
                total: rows.length,
              })}
            </span>
            <UiSelect
              kind="page-size"
              aria-label={t("iam.user.pageSizeAria")}
              menuClassName="hn-inbound-menu"
              value={perPage}
              onChange={(value) =>
                onFiltersChange({ perPage: Number(value), page: 1 })
              }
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
              total={rows.length}
              onPageChange={(value) => onFiltersChange({ page: value })}
              showTotal={false}
            />
          </div>
        </footer>
      </section>
      <Menu
        anchorEl={menu?.anchor ?? null}
        open={Boolean(menu)}
        onClose={() => setMenu(undefined)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{
          paper: { className: "hn-col-menu" },
          list: { "aria-label": t("iam.roleUi.otherActions") },
        }}
      >
        {menu ? menuItems(menu.role) : null}
      </Menu>
    </>
  );
}
