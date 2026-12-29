/** Khách, nhà cung cấp có trên MISA mà chưa có trên WMS (`?view=misa` của trang danh sách): chọn rồi thêm, hoặc liên kết. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ActionButton } from "@/shared/components/actions";
import { ColumnMenuTh } from "@/shared/components/data-display/ColumnMenuTh";
import { isNestedControlTarget } from "@/shared/components/data-display/row-activation";
import { useClientSort } from "@/shared/components/data-display/useClientSort";
import {
  pinnedCellProps,
  usePinnedColumns,
  usePinnedOffsets,
} from "@/shared/components/data-display/usePinnedColumns";
import { ApiErrorAlert } from "@/shared/components/feedback/ApiErrorAlert";
import { getMutationErrorMessage } from "@/shared/api/api-error";
import {
  Checkbox,
  UiIcon,
  UiPagination,
  UiSelect,
  UiTextField,
} from "@/shared/ui";
import { usePageVisible } from "@/shared/ui/page-visibility";
import { useFitPageToViewport } from "@/shared/hooks/useFitPageToViewport";
import { useT } from "@/shared/i18n/useT";
import { TABLE_PAGE_SIZE_OPTIONS } from "@/shared/constants/table-pagination";
import { UI_STATE, uiStateProps } from "@/shared/constants/ui-state";
import { useCustomerCopy } from "@/modules/master-data/pages/customer-copy";
import { useCustomerMisaCopy } from "@/modules/master-data/pages/customer-misa-copy";
import {
  useCustomerMisaStatus,
  useUnlinkedPartners,
} from "@/modules/master-data/hooks/use-customers";
import type {
  UnlinkedFilters,
  UnlinkedPartner,
  UnlinkedPick,
} from "@/modules/master-data/services/customer.service";
import {
  listPartnerGroups,
  partnerGroupKey,
} from "@/modules/master-data/services/partner-group.service";
import { CustomerFormDialog } from "./CustomerFormDialog";
import {
  CustomerMisaImportDialog,
  CustomerMisaLinkDialog,
} from "./CustomerMisaDialogs";
import { CustomerMisaSyncButton } from "./CustomerMisa";
import { contactOf, sameCode } from "./customer-list-shared";
import { usePartnerParty } from "./partner-party";

/** Ô chọn luôn ghim đầu bảng nên không nằm trong danh sách cột ghim được. */
const SELECT_KEY = "select";
const COLUMN_KEYS = [
  "index",
  "code",
  "name",
  "group",
  "contact",
  "sources",
  "status",
] as const;
const DEFAULT_PINNED = ["index", "code"] as const;
const NO_ROWS: UnlinkedPartner[] = [];
const NO_FILTERS = { group: "", connection: "", status: "ACTIVE" } as const;
type Filters = Pick<UnlinkedFilters, "group" | "connection" | "status">;
const SORT_ACCESSORS = {
  code: (row: UnlinkedPartner) => row.code,
  name: (row: UnlinkedPartner) => row.name,
  group: (row: UnlinkedPartner) => row.group?.group_name ?? null,
  contact: (row: UnlinkedPartner) => contactOf(row).main || null,
  sources: (row: UnlinkedPartner) =>
    row.sources.map((source) => source.connection).join(", "),
  status: (row: UnlinkedPartner) => String(row.inactive),
};

export function CustomerMisaUnlinked({
  online,
  canCreate,
  canEdit,
  onBack,
}: {
  online: boolean;
  canCreate: boolean;
  canEdit: boolean;
  onBack: () => void;
}) {
  const t = useT();
  const visible = usePageVisible();
  const { copy: base, locale } = useCustomerCopy();
  const copy = useCustomerMisaCopy();
  const party = usePartnerParty();
  const [keyword, setKeyword] = useState("");
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [selected, setSelected] = useState<ReadonlyMap<string, UnlinkedPick>>(
    () => new Map(),
  );
  const [selectingAll, setSelectingAll] = useState(false);
  /** Vừa chọn hết các trang của bộ lọc này, nên thôi mời chọn tất cả lần nữa. */
  const [allOf, setAllOf] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [adding, setAdding] = useState<UnlinkedPartner | null>(null);
  const [linking, setLinking] = useState<UnlinkedPartner | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(keyword.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  const active = visible && online;
  const activeFilters: UnlinkedFilters = { ...filters, q: search };
  const filterKey = JSON.stringify(activeFilters);
  const query = useUnlinkedPartners(
    { ...activeFilters, page, per_page: perPage },
    active,
  );
  const connections = useCustomerMisaStatus().data?.connections ?? [];
  const groups = useQuery({
    queryKey: partnerGroupKey,
    queryFn: ({ signal }) => listPartnerGroups(signal),
    enabled: active,
    staleTime: 60_000,
    meta: { loading: "background" },
  });
  const result = query.data;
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
  useFitPageToViewport(pageRef, true);
  const pins = usePinnedColumns(
    `hn.${party.role}.misaUnlinked.pinnedColumns`,
    COLUMN_KEYS,
    DEFAULT_PINNED,
  );
  usePinnedOffsets(tableRef, [SELECT_KEY, ...pins.pinned]);
  const selectCell = pinnedCellProps(SELECT_KEY, true, !pins.pinned.length);
  const selectClass = `hn-kh-col-select ${selectCell.className ?? ""}`;

  const busy = query.isFetching || keyword.trim() !== search;
  const loading = online && query.isPending;
  const hasFilters =
    keyword !== "" ||
    filters.group !== "" ||
    filters.connection !== "" ||
    filters.status !== NO_FILTERS.status;
  const setFilter = (patch: Partial<Filters>) => {
    setFilters((current) => ({ ...current, ...patch }));
    setPage(1);
  };
  const clearFilters = () => {
    setKeyword("");
    setFilters(NO_FILTERS);
    setPage(1);
  };
  const clearKeyword = () => {
    setKeyword("");
    setPage(1);
  };

  /** Khách trùng mã trên WMS chỉ liên kết được, không thêm được. */
  const pickable = sortedRows.filter((row) => !row.customer);
  const allOnPage =
    pickable.length > 0 && pickable.every((row) => selected.has(row.code));
  const pick = (rows: readonly UnlinkedPick[], checked: boolean) => {
    setSelected((current) => {
      const next = new Map(current);
      for (const row of rows) {
        if (checked) next.set(row.code, row);
        else next.delete(row.code);
      }
      return next;
    });
    if (!checked) setAllOf(null);
  };
  const clearSelection = () => {
    setSelected(new Map());
    setAllOf(null);
  };
  const selectAll = async () => {
    setSelectingAll(true);
    try {
      pick(await party.api.unlinkedPicks(activeFilters), true);
      setAllOf(filterKey);
    } catch (error) {
      toast.error(getMutationErrorMessage(error));
    } finally {
      setSelectingAll(false);
    }
  };

  const offset = result ? (result.page - 1) * result.perPage : 0;
  const total = result?.total ?? 0;
  const count = (value: number) => value.toLocaleString(locale);
  const columns: Array<{
    key: (typeof COLUMN_KEYS)[number];
    label: string;
    thClass: string;
    tdClass?: string;
    cell: (row: UnlinkedPartner, index: number) => ReactNode;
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
      cell: (row) => <strong>{row.code}</strong>,
    },
    {
      key: "name",
      label: base.colName,
      thClass: "hn-kh-col-name",
      cell: (row) => (
        <>
          <span className="hn-kh-name" title={row.name}>
            {row.name}
          </span>
          <span className="hn-kh-sub">
            {row.kind === "INDIVIDUAL"
              ? base.individual
              : row.tax_code
                ? `${base.taxShort} ${row.tax_code}`
                : base.organization}
            {row[party.otherFlag] ? (
              <span className="hn-kh-tag" title={base.otherTagHint}>
                {base.otherTag}
              </span>
            ) : null}
          </span>
          {row.customer ? (
            <span className="hn-kh-sub is-warning">
              {copy.onWms}
              {sameCode(row.customer.code, row.code)
                ? ""
                : `: ${row.customer.code || row.customer.name}`}
            </span>
          ) : null}
        </>
      ),
    },
    {
      key: "group",
      label: copy.group,
      thClass: "hn-kh-col-group",
      cell: (row) =>
        row.group?.group_name ?? <span className="hn-kh-muted">—</span>,
    },
    {
      key: "contact",
      label: base.colContact,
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
      key: "sources",
      label: base.misa,
      thClass: "hn-kh-col-sources",
      cell: (row) => (
        <span className="hn-kh-sources">
          {row.sources.map((source) => (
            <span
              key={source.connection}
              className="hn-kh-tag"
              title={
                connections.find((item) => item.key === source.connection)?.name
              }
            >
              {source.connection}
            </span>
          ))}
        </span>
      ),
    },
    {
      key: "status",
      label: base.status,
      thClass: "hn-kh-col-status",
      cell: (row) => (
        <span
          className={`hn-inbound-status${row.inactive ? "" : " hn-inbound-status--posted"}`}
        >
          <i />
          {row.inactive ? copy.untracked : copy.tracked}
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
      className="hn-mvp-source-screen hn-inbound-list hn-directory-list hn-customer-list hn-customer-misa"
      data-mvp-screen={party.screens.list}
    >
      <header className="hn-inbound-header">
        <div>
          <h1>{copy.title}</h1>
        </div>
        <div className="hn-inbound-header-actions">
          <ActionButton kind="back" className="hn-kh-sync" onClick={onBack}>
            {copy.back}
          </ActionButton>
          <CustomerMisaSyncButton online={online} />
          <ActionButton
            kind="create"
            icon={<UiIcon name="plus" />}
            className={`hn-inbound-create${selected.size ? " is-floating" : ""}`}
            disabled={!online || !canCreate || !selected.size}
            onClick={() => setImporting(true)}
          >
            {copy.importButton}
            {selected.size ? ` (${count(selected.size)})` : ""}
          </ActionButton>
        </div>
      </header>
      {!online ? (
        <div role="status" className="hn-kh-notice">
          {base.offline}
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
                  htmlInput: { "aria-label": copy.search, maxLength: 255 },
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
                  onClick={clearKeyword}
                >
                  <UiIcon name="cross-small" size="sm" />
                </button>
              ) : null}
            </div>
          </div>
          <div className="hn-inbound-filter">
            <UiSelect
              fullWidth
              aria-label={copy.group}
              filterLabel={copy.group}
              placeholder={base.all}
              menuClassName="hn-inbound-menu"
              value={filters.group ?? ""}
              onChange={(value) => setFilter({ group: value })}
              options={[
                ...(groups.data ?? []).map((group) => ({
                  value: group.id,
                  label: group.group_name,
                })),
                { value: "NONE", label: copy.noGroup },
              ]}
            />
          </div>
          <div className="hn-inbound-filter">
            <UiSelect
              fullWidth
              aria-label={base.misa}
              filterLabel={base.misa}
              placeholder={base.all}
              menuClassName="hn-inbound-menu"
              value={filters.connection ?? ""}
              onChange={(value) => setFilter({ connection: value })}
              options={connections.map((connection) => ({
                value: connection.key,
                label: connection.key,
              }))}
            />
          </div>
          <div className="hn-inbound-filter">
            <UiSelect
              fullWidth
              aria-label={base.status}
              filterLabel={base.status}
              placeholder={base.all}
              menuClassName="hn-inbound-menu"
              value={filters.status ?? ""}
              onChange={(value) =>
                setFilter({ status: value as Filters["status"] })
              }
              options={[
                { value: "ACTIVE", label: copy.tracked },
                { value: "INACTIVE", label: copy.untracked },
              ]}
            />
          </div>
          {hasFilters ? (
            <button
              type="button"
              className="hn-inbound-clear-filters"
              onClick={clearFilters}
            >
              {base.clearFilters}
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
                <th {...selectCell} className={selectClass}>
                  <Checkbox
                    size="small"
                    checked={allOnPage}
                    indeterminate={
                      !allOnPage &&
                      pickable.some((row) => selected.has(row.code))
                    }
                    disabled={!pickable.length}
                    onChange={(event) => pick(pickable, event.target.checked)}
                    slotProps={{ input: { "aria-label": copy.selectPage } }}
                  />
                </th>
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
                <th className="hn-inbound-col-actions hn-col-pinned-right">
                  {t("shared.table.actionsColumn")}
                </th>
              </tr>
            </thead>
            <tbody>
              {sortedRows.map((row, index) => {
                const checked = selected.has(row.code);
                const action = row.customer ? copy.link : copy.add;
                return (
                  <tr
                    key={row.code}
                    className={checked ? "is-selected" : undefined}
                    data-clickable={row.customer ? undefined : "true"}
                    onClick={(event) => {
                      // Bàn phím dùng ô chọn của dòng nên dòng không cần nhận focus.
                      if (row.customer || isNestedControlTarget(event.target))
                        return;
                      pick([row], !checked);
                    }}
                  >
                    <td {...selectCell} className={selectClass}>
                      <Checkbox
                        size="small"
                        checked={checked}
                        disabled={Boolean(row.customer)}
                        onChange={(event) => pick([row], event.target.checked)}
                        slotProps={{
                          input: { "aria-label": `${copy.select} ${row.code}` },
                        }}
                      />
                    </td>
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
                    <td className="hn-inbound-actions-cell hn-col-pinned-right">
                      <div className="hn-inbound-row-view">
                        <button
                          type="button"
                          aria-label={`${action} ${row.code}`}
                          disabled={
                            !online || !(row.customer ? canEdit : canCreate)
                          }
                          onClick={() =>
                            row.customer ? setLinking(row) : setAdding(row)
                          }
                        >
                          {action}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {result && !sortedRows.length && !query.error ? (
            <div
              className="hn-inbound-empty"
              role="status"
              {...uiStateProps(UI_STATE.EMPTY, "ui-state-empty-table")}
            >
              <UiIcon name={hasFilters ? "search" : "document"} size="lg" />
              <strong>{hasFilters ? base.noResults : copy.empty}</strong>
              <span>{hasFilters ? base.noResultsHelp : copy.emptyHelp}</span>
            </div>
          ) : null}
        </div>
        <footer className="hn-inbound-pagination">
          <div className="hn-inbound-page-info">
            <span aria-live="polite">
              {base.showing} {total ? offset + 1 : 0} –{" "}
              {offset + sortedRows.length} / {count(total)} {copy.unit}
            </span>
            <UiSelect
              kind="page-size"
              aria-label={base.pageSize}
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
            {selected.size ? (
              <span className="hn-kh-selection">
                <strong role="status">
                  {copy.selected(count(selected.size))}
                </strong>
                {allOnPage && result && result.lastPage > 1 ? (
                  allOf === filterKey ? null : (
                    <button
                      type="button"
                      disabled={selectingAll || busy || !online}
                      onClick={() => {
                        void selectAll();
                      }}
                    >
                      {selectingAll ? copy.selectingAll : copy.selectAll}
                    </button>
                  )
                ) : null}
                <button type="button" onClick={clearSelection}>
                  {copy.clearSelection}
                </button>
              </span>
            ) : null}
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
      {importing ? (
        <CustomerMisaImportDialog
          picks={[...selected.values()]}
          online={online}
          onClose={() => setImporting(false)}
          onImported={(codes) => {
            const answered = new Set(codes);
            setSelected(
              (current) =>
                new Map([...current].filter(([code]) => !answered.has(code))),
            );
            setAllOf(null);
          }}
          onSeeCustomers={onBack}
        />
      ) : null}
      {adding ? (
        <CustomerFormDialog
          key={adding.code}
          customerId={null}
          partner={adding}
          online={online}
          onClose={() => setAdding(null)}
          onSaved={() => pick([adding], false)}
        />
      ) : null}
      {linking?.customer ? (
        <CustomerMisaLinkDialog
          key={linking.code}
          partner={linking}
          customerId={linking.customer.id}
          online={online}
          onClose={() => setLinking(null)}
        />
      ) : null}
    </div>
  );
}
