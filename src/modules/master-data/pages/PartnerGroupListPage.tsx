/** GRP-01: danh sách dạng cây của nhóm khách hàng, nhà cung cấp. */
import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ActionButton } from "@/shared/components/actions";
import { rowActivationProps } from "@/shared/components/data-display/row-activation";
import { ApiErrorAlert } from "@/shared/components/feedback/ApiErrorAlert";
import { UiIcon, UiPagination, UiSelect, UiTextField } from "@/shared/ui";
import { usePageVisible } from "@/shared/ui/page-visibility";
import { useFitPageToViewport } from "@/shared/hooks/useFitPageToViewport";
import { removeAccents } from "@/shared/hooks/use-autocomplete";
import { TABLE_PAGE_SIZE_OPTIONS } from "@/shared/constants/table-pagination";
import { UI_STATE, uiStateProps } from "@/shared/constants/ui-state";
import { useAuthStore } from "@/shared/store/auth.store";
import {
  hasAnyWmsPermission,
  WMS_PERMISSION_CATALOG as P,
} from "@/shared/constants/wms-permissions";
import { useT } from "@/shared/i18n/useT";
import { PartnerGroupDialog } from "../components/partner-group/PartnerGroupDialog";
import {
  groupAncestors,
  groupTree,
} from "../components/partner-group/partner-group-tree";
import {
  listPartnerGroups,
  type PartnerGroupRecord,
} from "../services/partner-group.service";
import { usePartnerGroupCopy } from "./partner-group-copy";
import "@/modules/inbound/pages/inbound-list.css";
import "./directory-list.css";
import "./partner-group-list.css";

const partnerGroupKey = ["mvp-master", "partner-groups", "all"] as const;
const NO_GROUPS: PartnerGroupRecord[] = [];
/** Thụt mỗi cấp của cây. */
const INDENT = 24;

const searchable = (text: string) => removeAccents(text.toLowerCase());

export default function PartnerGroupListPage() {
  const t = useT();
  const visible = usePageVisible();
  const { copy, locale } = usePartnerGroupCopy();
  const permissionCodes = useAuthStore((state) => state.permissionCodes);
  const isSuperAdmin = useAuthStore((state) => state.isSuperAdmin);
  const canManage = hasAnyWmsPermission(
    permissionCodes,
    [P.AGENCY_MANAGE],
    isSuperAdmin,
  );
  const canRead = hasAnyWmsPermission(
    permissionCodes,
    [P.AGENCY_VIEW],
    isSuperAdmin,
  );
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState("");
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [form, setForm] = useState<{ group?: PartnerGroupRecord } | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const client = useQueryClient();
  const query = useQuery({
    queryKey: partnerGroupKey,
    queryFn: ({ signal }) => listPartnerGroups(signal),
    enabled: visible && canRead,
    staleTime: 0,
  });
  const groups = query.data ?? NO_GROUPS;
  const names = useMemo(
    () => new Map(groups.map((group) => [group.id, group.group_name])),
    [groups],
  );
  const search = searchable(keyword.trim());
  const hasFilters = keyword !== "" || status !== "";
  // Khi lọc thì hiện danh sách phẳng: nhóm cha có thể không khớp nên không dựng được cây.
  const flat = search !== "" || status !== "";
  const rows = useMemo(() => {
    if (!flat) return groupTree(groups, collapsed);
    return groupTree(groups)
      .filter(
        ({ group }) =>
          (!status || group.status === status) &&
          (!search ||
            searchable(
              `${group.group_code} ${group.group_name} ${group.description ?? ""}`,
            ).includes(search)),
      )
      .map(({ group }) => ({ group, depth: 0, hasChildren: false }));
  }, [flat, groups, collapsed, status, search]);
  const current = Math.min(page, Math.max(1, Math.ceil(rows.length / perPage)));
  const offset = (current - 1) * perPage;
  const pageRows = rows.slice(offset, offset + perPage);
  const pageRef = useRef<HTMLDivElement>(null);
  useFitPageToViewport(pageRef, canRead);

  const clearFilters = () => {
    setKeyword("");
    setStatus("");
    setPage(1);
  };
  const toggle = (id: string) => {
    const next = new Set(collapsed);
    if (!next.delete(id)) next.add(id);
    setCollapsed(next);
  };
  /** Cập nhật ngay dữ liệu đang xem rồi đưa người dùng tới dòng vừa lưu. */
  const onSaved = (saved: PartnerGroupRecord) => {
    const next = [...groups.filter((group) => group.id !== saved.id), saved];
    client.setQueryData(partnerGroupKey, next);
    const open = new Set(collapsed);
    for (const id of groupAncestors(next, saved.id)) open.delete(id);
    setCollapsed(open);
    setKeyword("");
    setStatus("");
    const index = groupTree(next, open).findIndex(
      ({ group }) => group.id === saved.id,
    );
    setPage(Math.floor(index / perPage) + 1);
    setSavedId(saved.id);
  };

  if (!canRead)
    return (
      <div role="alert" className="hn-grp-notice">
        {copy.denied}
      </div>
    );

  const loading = query.isPending && !query.error;
  const createButton = (
    <ActionButton
      kind="create"
      icon={<UiIcon name="plus" />}
      className="hn-inbound-create"
      onClick={() => setForm({})}
      disabled={!query.data}
    >
      {copy.create}
    </ActionButton>
  );
  return (
    <div
      ref={pageRef}
      className="hn-mvp-source-screen hn-inbound-list hn-directory-list hn-group-list"
      data-screen="GRP-01"
    >
      <header className="hn-inbound-header">
        <div>
          <h1>{copy.title}</h1>
        </div>
        {canManage ? (
          <div className="hn-inbound-header-actions">{createButton}</div>
        ) : null}
      </header>
      <section className="hn-inbound-search-panel" aria-label={copy.filters}>
        <div className="hn-inbound-filters">
          <div className="hn-inbound-filter hn-inbound-search">
            <div className="hn-inbound-search-field">
              <UiIcon name="search" />
              <UiTextField
                fullWidth
                value={keyword}
                placeholder={copy.searchPlaceholder}
                slotProps={{
                  htmlInput: { "aria-label": copy.search, maxLength: 200 },
                }}
                onChange={(event) => {
                  setKeyword(event.target.value);
                  setPage(1);
                }}
              />
              {keyword ? (
                <button
                  type="button"
                  className="hn-inbound-search-clear"
                  aria-label={t("shared.table.clearSearch")}
                  onClick={() => {
                    setKeyword("");
                    setPage(1);
                  }}
                >
                  <UiIcon name="cross-small" size="sm" />
                </button>
              ) : null}
            </div>
          </div>
          <div className="hn-inbound-filter">
            <UiSelect
              fullWidth
              aria-label={copy.status}
              filterLabel={copy.status}
              placeholder={copy.all}
              menuClassName="hn-inbound-menu"
              value={status}
              onChange={(value) => {
                setStatus(String(value));
                setPage(1);
              }}
              options={[
                { value: "", label: copy.all },
                { value: "ACTIVE", label: copy.active },
                { value: "INACTIVE", label: copy.inactive },
              ]}
            />
          </div>
          {hasFilters ? (
            <button
              type="button"
              className="hn-inbound-clear-filters"
              onClick={clearFilters}
            >
              {copy.clearFilters}
            </button>
          ) : null}
        </div>
      </section>
      <section className="hn-inbound-list-card" aria-label={copy.list}>
        {query.error ? (
          <div className="hn-inbound-error">
            <ApiErrorAlert
              error={query.error}
              title={copy.error}
              onRetry={() => {
                void query.refetch();
              }}
            />
          </div>
        ) : null}
        <div
          className={`hn-inbound-table-region${loading ? " is-loading" : ""}`}
          aria-busy={query.isFetching}
        >
          {loading ? (
            <div
              className="hn-inbound-loading"
              role="status"
              {...uiStateProps(UI_STATE.LOADING, "ui-state-loading-table")}
            >
              {copy.loading}
            </div>
          ) : null}
          <table className="hn-inbound-table">
            <thead>
              <tr>
                <th className="hn-inbound-col-index">#</th>
                <th className="hn-grp-col-code">{copy.groupCode}</th>
                <th className="hn-grp-col-name">{copy.groupName}</th>
                <th className="hn-grp-col-parent">{copy.parentColumn}</th>
                <th className="hn-grp-col-description">{copy.description}</th>
                <th className="hn-grp-col-status">{copy.status}</th>
                {canManage ? (
                  <th className="hn-inbound-col-actions hn-col-pinned-right">
                    {t("shared.table.actionsColumn")}
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {pageRows.map(({ group, depth, hasChildren }, index) => {
                const open = !collapsed.has(group.id);
                const edit = () => setForm({ group });
                return (
                  <tr
                    key={group.id}
                    data-saved={group.id === savedId || undefined}
                    {...rowActivationProps(edit, canManage)}
                  >
                    <td className="hn-inbound-index">{offset + index + 1}</td>
                    <td className="hn-inbound-code">
                      {canManage ? (
                        <button
                          type="button"
                          title={group.group_code}
                          onClick={edit}
                        >
                          {group.group_code}
                        </button>
                      ) : (
                        <strong>{group.group_code}</strong>
                      )}
                    </td>
                    <td>
                      <div
                        className="hn-grp-name"
                        data-root={!group.parent_id || undefined}
                        style={{ paddingLeft: depth * INDENT }}
                      >
                        {hasChildren ? (
                          <button
                            type="button"
                            className="hn-grp-toggle"
                            aria-expanded={open}
                            aria-label={`${open ? copy.collapse : copy.expand} ${group.group_name}`}
                            onClick={() => toggle(group.id)}
                          >
                            <UiIcon name="angle-small-down" />
                          </button>
                        ) : flat ? null : (
                          <span className="hn-grp-toggle" aria-hidden="true" />
                        )}
                        <span>{group.group_name}</span>
                      </div>
                    </td>
                    <td data-label={copy.parentColumn}>
                      {(group.parent_id && names.get(group.parent_id)) || "—"}
                    </td>
                    <td data-label={copy.description}>
                      <span
                        className="hn-grp-description"
                        title={group.description ?? undefined}
                      >
                        {group.description || "—"}
                      </span>
                    </td>
                    <td className="hn-grp-status-cell">
                      <span
                        className={`hn-inbound-status${group.status === "ACTIVE" ? " hn-inbound-status--posted" : ""}`}
                      >
                        <i />
                        {group.status === "ACTIVE"
                          ? copy.active
                          : copy.inactive}
                      </span>
                    </td>
                    {canManage ? (
                      <td className="hn-inbound-actions-cell hn-col-pinned-right">
                        <div className="hn-inbound-row-view">
                          <button
                            type="button"
                            aria-label={`${copy.editAction} ${group.group_code}`}
                            onClick={edit}
                          >
                            {copy.editAction}
                          </button>
                        </div>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {query.data && !pageRows.length ? (
            <div
              className="hn-inbound-empty"
              role="status"
              {...uiStateProps(UI_STATE.EMPTY, "ui-state-empty-table")}
            >
              <UiIcon name="document" size="lg" />
              <strong>{groups.length ? copy.noResults : copy.empty}</strong>
              <span>{groups.length ? copy.noResultsHelp : copy.emptyHelp}</span>
            </div>
          ) : null}
        </div>
        <footer className="hn-inbound-pagination">
          <div className="hn-inbound-page-info">
            <span aria-live="polite">
              {copy.showing} {rows.length ? offset + 1 : 0} –{" "}
              {offset + pageRows.length} / {rows.length.toLocaleString(locale)}{" "}
              {copy.unit}
            </span>
            <UiSelect
              kind="page-size"
              aria-label={copy.pageSize}
              menuClassName="hn-inbound-menu"
              value={perPage}
              onChange={(value) => {
                setPerPage(Number(value));
                setPage(1);
              }}
              options={TABLE_PAGE_SIZE_OPTIONS.map((size) => ({
                value: size,
                label: t("shared.table.perPage", { size }),
              }))}
            />
          </div>
          <div className="hn-inbound-pagination-controls">
            <UiPagination
              page={current}
              pageSize={perPage}
              total={rows.length}
              onPageChange={setPage}
              showTotal={false}
            />
          </div>
        </footer>
      </section>
      {form && canManage ? (
        <PartnerGroupDialog
          key={form.group?.id ?? "new"}
          group={form.group}
          groups={groups}
          allowMore={!form.group}
          onClose={() => setForm(null)}
          onSaved={onSaved}
        />
      ) : null}
    </div>
  );
}
