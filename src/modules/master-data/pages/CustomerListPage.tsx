/**
 * AGY-01 Khách hàng (trước là Đại lý & nơi nhận): danh sách theo khung IN-01, form theo MISA.
 * NCC-01 Nhà cung cấp dùng chung trang này qua PartnerPartyContext (SupplierListPage).
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { ActionButton } from "@/shared/components/actions";
import { ColumnMenuTh } from "@/shared/components/data-display/ColumnMenuTh";
import { rowActivationProps } from "@/shared/components/data-display/row-activation";
import { useClientSort } from "@/shared/components/data-display/useClientSort";
import {
  pinnedCellProps,
  usePinnedColumns,
  usePinnedOffsets,
} from "@/shared/components/data-display/usePinnedColumns";
import { ApiErrorAlert } from "@/shared/components/feedback/ApiErrorAlert";
import { UiIcon, UiPagination, UiSelect, UiTextField } from "@/shared/ui";
import { usePageVisible } from "@/shared/ui/page-visibility";
import { useFitPageToViewport } from "@/shared/hooks/useFitPageToViewport";
import { useT } from "@/shared/i18n/useT";
import { TABLE_PAGE_SIZE_OPTIONS } from "@/shared/constants/table-pagination";
import { UI_STATE, uiStateProps } from "@/shared/constants/ui-state";
import { useAuthStore } from "@/shared/store/auth.store";
import { hasAnyWmsPermission } from "@/shared/constants/wms-permissions";
import {
  useCustomerMisaStatus,
  useCustomers,
  useUnlinkedCount,
} from "@/modules/master-data/hooks/use-customers";
import { CustomerFormDialog } from "@/modules/master-data/components/customer/CustomerFormDialog";
import {
  CustomerMisaState,
  CustomerMisaSyncButton,
} from "@/modules/master-data/components/customer/CustomerMisa";
import { CustomerMisaUnlinked } from "@/modules/master-data/components/customer/CustomerMisaUnlinked";
import {
  contactOf,
  useOnline,
} from "@/modules/master-data/components/customer/customer-list-shared";
import { usePartnerParty } from "@/modules/master-data/components/customer/partner-party";
import type {
  CustomerListParams,
  CustomerRow,
} from "@/modules/master-data/services/customer.service";
import { useCustomerCopy } from "./customer-copy";
import { useCustomerMisaCopy } from "./customer-misa-copy";
import "@/modules/inbound/pages/inbound-list.css";
import "./directory-list.css";
import "./customer-list.css";

const COLUMN_KEYS = [
  "index",
  "code",
  "name",
  "group",
  "contact",
  "misa",
  "status",
] as const;
const NO_ROWS: CustomerRow[] = [];
const DEFAULT_PINNED = ["index", "code"] as const;
const NO_FILTERS = { misa: "", status: "" } as const;
type Filters = Pick<CustomerListParams, "misa" | "status">;

/** Sắp xếp các dòng của trang đang xem, như danh sách phiếu nhập. */
const SORT_ACCESSORS = {
  code: (row: CustomerRow) => row.code,
  name: (row: CustomerRow) => row.name,
  group: (row: CustomerRow) => row.group?.group_name ?? null,
  contact: (row: CustomerRow) => contactOf(row).main || null,
  misa: (row: CustomerRow) => row.misa[0]?.amis_code ?? null,
  status: (row: CustomerRow) => row.status,
};

function CustomerList({
  canRead,
  canCreate,
  canEdit,
  online,
  createRequested,
  onOpenUnlinked,
}: {
  canRead: boolean;
  canCreate: boolean;
  canEdit: boolean;
  online: boolean;
  createRequested: boolean;
  onOpenUnlinked: () => void;
}) {
  const t = useT();
  const visible = usePageVisible();
  const { copy, locale } = useCustomerCopy();
  const party = usePartnerParty();
  const canManage = canCreate || canEdit;
  const [keyword, setKeyword] = useState("");
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [form, setForm] = useState<{ id: string | null } | null>(
    createRequested && canCreate ? { id: null } : null,
  );
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(keyword.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [keyword]);
  const query = useCustomers(
    { keyword: search || undefined, ...filters, page, per_page: perPage },
    visible && canRead && online,
  );
  const result = query.data;
  const misa = useCustomerMisaCopy();
  const hasMisa = Boolean(useCustomerMisaStatus().data?.connections.length);
  const waiting = useUnlinkedCount(
    visible && canManage && online && hasMisa,
  ).data;
  useEffect(() => {
    if (result && page > result.lastPage) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Reconcile an out-of-range page after server mutations.
      setPage(result.lastPage);
    }
  }, [result, page]);
  const { sortedRows, sortState, setSort } = useClientSort(
    result?.rows ?? NO_ROWS,
    SORT_ACCESSORS,
  );
  const pageRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  useFitPageToViewport(pageRef, canRead);
  const pins = usePinnedColumns(
    `hn.${party.role}.list.pinnedColumns`,
    COLUMN_KEYS,
    DEFAULT_PINNED,
  );
  usePinnedOffsets(tableRef, pins.pinned);

  if (!canRead)
    return (
      <div role="alert" className="hn-kh-denied">
        {copy.denied}
      </div>
    );

  const busy = query.isFetching || keyword.trim() !== search;
  const canOpenEditor = canEdit && online;
  const hasFilters = keyword !== "" || Object.values(filters).some(Boolean);
  const setFilter = (patch: Partial<Filters>) => {
    setFilters((current) => ({ ...current, ...patch }));
    setPage(1);
  };
  const clearFilters = () => {
    setKeyword("");
    setFilters(NO_FILTERS);
    setPage(1);
  };
  const offset = result ? (result.page - 1) * result.perPage : 0;
  const total = result?.total ?? 0;
  const loading = online && query.isPending;
  const columns: Array<{
    key: (typeof COLUMN_KEYS)[number];
    label: string;
    thClass: string;
    tdClass?: string;
    cell: (row: CustomerRow, index: number) => ReactNode;
  }> = [
    {
      key: "index",
      label: "#",
      thClass: "hn-inbound-col-index",
      tdClass: "hn-inbound-index",
      cell: (_row, index) => offset + index + 1,
    },
    {
      key: "code",
      label: copy.colCode,
      thClass: "hn-kh-col-code",
      tdClass: "hn-inbound-code",
      cell: (row) =>
        !row.code ? (
          <span className="hn-kh-muted">{copy.noCode}</span>
        ) : canEdit ? (
          <button
            type="button"
            title={row.code}
            disabled={!canOpenEditor}
            onClick={() => setForm({ id: row.id })}
          >
            {row.code}
          </button>
        ) : (
          <strong>{row.code}</strong>
        ),
    },
    {
      key: "name",
      label: copy.colName,
      thClass: "hn-kh-col-name",
      cell: (row) => (
        <>
          <span className="hn-kh-name" title={row.name}>
            {row.name}
          </span>
          <span className="hn-kh-sub">
            {row.kind === "INDIVIDUAL"
              ? copy.individual
              : row.tax_code
                ? `${copy.taxShort} ${row.tax_code}`
                : copy.organization}
            {row[party.otherFlag] ? (
              <span className="hn-kh-tag" title={copy.otherTagHint}>
                {copy.otherTag}
              </span>
            ) : null}
          </span>
        </>
      ),
    },
    {
      key: "group",
      label: copy.colGroup,
      thClass: "hn-kh-col-group",
      cell: (row) =>
        row.group?.group_name ?? <span className="hn-kh-muted">—</span>,
    },
    {
      key: "contact",
      label: copy.colContact,
      thClass: "hn-kh-col-contact",
      cell: (row) => {
        const contact = contactOf(row);
        return contact.main ? (
          <>
            {contact.main}
            {contact.sub ? (
              <span className="hn-kh-sub">{contact.sub}</span>
            ) : null}
          </>
        ) : (
          <span className="hn-kh-muted">—</span>
        );
      },
    },
    {
      key: "misa",
      label: copy.misa,
      thClass: "hn-kh-col-misa",
      cell: (row) => <CustomerMisaState links={row.misa} />,
    },
    {
      key: "status",
      label: copy.status,
      thClass: "hn-kh-col-status",
      cell: (row) => (
        <span
          className={`hn-inbound-status${row.status === "ACTIVE" ? " hn-inbound-status--posted" : ""}`}
        >
          <i />
          {row.status === "ACTIVE" ? copy.active : copy.inactive}
        </span>
      ),
    },
  ];
  const orderedColumns = pins.order
    .map((key) => columns.find((column) => column.key === key))
    .filter((column): column is (typeof columns)[number] => Boolean(column));

  return (
    <div
      ref={pageRef}
      className="hn-mvp-source-screen hn-inbound-list hn-directory-list hn-customer-list"
      data-mvp-screen={party.screens.list}
    >
      <header className="hn-inbound-header">
        <div>
          <h1>{copy.title}</h1>
        </div>
        {canManage ? (
          <div className="hn-inbound-header-actions">
            {hasMisa ? (
              <ActionButton
                kind="import"
                className="hn-kh-sync"
                title={misa.openHint}
                onClick={onOpenUnlinked}
              >
                {misa.open}
                {waiting ? (
                  <span className="hn-kh-count">
                    {waiting.toLocaleString(locale)}
                  </span>
                ) : null}
              </ActionButton>
            ) : null}
            <CustomerMisaSyncButton online={online} />
            {canCreate ? (
              <ActionButton
                kind="create"
                icon={<UiIcon name="plus" />}
                className="hn-inbound-create"
                onClick={() => setForm({ id: null })}
                disabled={!online}
              >
                {copy.create}
              </ActionButton>
            ) : null}
          </div>
        ) : null}
      </header>
      {!online ? (
        <div role="status" className="hn-kh-notice">
          {copy.offline}
        </div>
      ) : null}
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
              aria-label={copy.misa}
              filterLabel={copy.misa}
              placeholder={copy.all}
              menuClassName="hn-inbound-menu"
              value={filters.misa ?? ""}
              onChange={(value) =>
                setFilter({ misa: value as Filters["misa"] })
              }
              options={[
                { value: "LINKED", label: copy.linked },
                { value: "UNLINKED", label: copy.unlinked },
              ]}
            />
          </div>
          <div className="hn-inbound-filter">
            <UiSelect
              fullWidth
              aria-label={copy.status}
              filterLabel={copy.status}
              placeholder={copy.all}
              menuClassName="hn-inbound-menu"
              value={filters.status ?? ""}
              onChange={(value) =>
                setFilter({ status: value as Filters["status"] })
              }
              options={[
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
      <section className="hn-inbound-list-card" aria-label={copy.title}>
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
          aria-busy={busy}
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
          <table className="hn-inbound-table" ref={tableRef}>
            <thead>
              <tr>
                {orderedColumns.map((column) => (
                  <ColumnMenuTh
                    key={column.key}
                    colKey={column.key}
                    label={column.label}
                    className={column.thClass}
                    sortable={column.key !== "index"}
                    sortState={sortState}
                    onSort={setSort}
                    pinned={pins.isPinned(column.key)}
                    pinEdge={pins.lastPinned === column.key}
                    onPin={pins.pin}
                    onUnpin={pins.unpin}
                  />
                ))}
                {canEdit ? (
                  <th className="hn-inbound-col-actions hn-col-pinned-right">
                    {t("shared.table.actionsColumn")}
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {sortedRows.map((row, index) => (
                <tr
                  key={row.id}
                  {...rowActivationProps(
                    () => setForm({ id: row.id }),
                    canOpenEditor,
                  )}
                >
                  {orderedColumns.map((column) => {
                    const pin = pinnedCellProps(
                      column.key,
                      pins.isPinned(column.key),
                      pins.lastPinned === column.key,
                    );
                    return (
                      <td
                        key={column.key}
                        data-col={pin["data-col"]}
                        data-label={
                          ["index", "code", "name"].includes(column.key)
                            ? undefined
                            : column.label
                        }
                        style={pin.style}
                        className={
                          [column.tdClass, pin.className]
                            .filter(Boolean)
                            .join(" ") || undefined
                        }
                      >
                        {column.cell(row, index)}
                      </td>
                    );
                  })}
                  {canEdit ? (
                    <td className="hn-inbound-actions-cell hn-col-pinned-right">
                      <div className="hn-inbound-row-view">
                        <button
                          type="button"
                          aria-label={`${copy.editAction} ${row.code || row.name}`}
                          disabled={!canOpenEditor}
                          onClick={() => setForm({ id: row.id })}
                        >
                          {copy.editAction}
                        </button>
                      </div>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
          {result && !sortedRows.length && !query.error ? (
            <div
              className="hn-inbound-empty"
              role="status"
              {...uiStateProps(UI_STATE.EMPTY, "ui-state-empty-table")}
            >
              <UiIcon name={hasFilters ? "search" : "document"} size="lg" />
              <strong>{hasFilters ? copy.noResults : copy.empty}</strong>
              <span>{hasFilters ? copy.noResultsHelp : copy.emptyHelp}</span>
            </div>
          ) : null}
        </div>
        <footer className="hn-inbound-pagination">
          <div className="hn-inbound-page-info">
            <span aria-live="polite">
              {copy.showing} {total ? offset + 1 : 0} –{" "}
              {offset + sortedRows.length} / {total.toLocaleString(locale)}{" "}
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
              page={page}
              pageSize={perPage}
              total={total}
              onPageChange={setPage}
              showTotal={false}
              disabled={busy || !online}
            />
          </div>
        </footer>
      </section>
      {form && (form.id ? canEdit : canCreate) ? (
        <CustomerFormDialog
          key={form.id ?? "new"}
          customerId={form.id}
          online={online}
          onClose={() => setForm(null)}
          onSaved={(customer, more) => {
            if (form.id || more) return;
            // Thêm mới: tìm đúng mã vừa lưu, vì khách mới có thể nằm ở trang khác.
            setFilters(NO_FILTERS);
            setKeyword(customer.code);
            setPage(1);
          }}
        />
      ) : null}
    </div>
  );
}

export default function CustomerListPage({
  openCreateOnMount = false,
}: {
  openCreateOnMount?: boolean;
}) {
  const permissionCodes = useAuthStore((state) => state.permissionCodes);
  const isSuperAdmin = useAuthStore((state) => state.isSuperAdmin);
  const allowed = (permission: string) =>
    hasAnyWmsPermission(permissionCodes, [permission], isSuperAdmin);
  const party = usePartnerParty();
  const canCreate = allowed(party.permissions.create);
  const canEdit = allowed(party.permissions.edit);
  const canManage = canCreate || canEdit;
  const online = useOnline();
  const [searchParams, setSearchParams] = useSearchParams();
  // Danh sách chưa đồng bộ nằm trên URL để nút Quay lại của trình duyệt về đúng danh sách.
  const openView = (view: string | null) =>
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (view) next.set("view", view);
      else next.delete("view");
      return next;
    });
  if (canManage && searchParams.get("view") === "misa")
    return (
      <CustomerMisaUnlinked
        online={online}
        canCreate={canCreate}
        canEdit={canEdit}
        onBack={() => openView(null)}
      />
    );
  return (
    <CustomerList
      canRead={canManage || allowed(party.permissions.view)}
      canCreate={canCreate}
      canEdit={canEdit}
      online={online}
      createRequested={
        openCreateOnMount || searchParams.get("screen") === party.screens.form
      }
      onOpenUnlinked={() => openView("misa")}
    />
  );
}
