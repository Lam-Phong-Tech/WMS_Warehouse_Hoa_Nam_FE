/**
 * PV-QUO-01 — Yêu cầu tư vấn từ App PV, cùng khung danh sách với Đơn hàng App PV
 * (pv-orders-list.css). BE chỉ tra được khi gõ đủ số điện thoại, nên ô tìm chỉ
 * gửi đi khi đủ chữ số. Số lượng theo trạng thái hiện ngay trong ô lọc.
 */
import { useRef, useState, type ReactNode } from "react";
import { UiIcon, UiPagination, UiSelect, UiTextField } from "@/shared/ui";
import { ActionButton } from "@/shared/components/actions";
import { ApiErrorAlert } from "@/shared/components/feedback/ApiErrorAlert";
import { ColumnMenuTh } from "@/shared/components/data-display/ColumnMenuTh";
import {
  pinnedCellProps,
  usePinnedColumns,
  usePinnedOffsets,
} from "@/shared/components/data-display/usePinnedColumns";
import { rowActivationProps } from "@/shared/components/data-display/row-activation";
import { useClientSort } from "@/shared/components/data-display/useClientSort";
import { MVP_PAGE_SIZE_OPTIONS } from "@/shared/components/mvp/mvp-pagination";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { UI_STATE, uiStateProps } from "@/shared/constants/ui-state";
import { useFitPageToViewport } from "@/shared/hooks/useFitPageToViewport";
import { useT } from "@/shared/i18n/useT";
import {
  usePvQuoteRequests,
  usePvQuoteSummary,
} from "@/modules/pv-orders/hooks/use-pv-orders";
import type {
  PvQuoteRequest,
  PvQuoteStatus,
} from "@/modules/pv-orders/types/pv-orders.types";
import { PvQuoteDrawer } from "./PvQuoteDrawer";
import { QuoteStatusChip } from "./pv-orders-ui";
import {
  QUOTE_STATUSES,
  isFullPhone,
  isQuoteOpen,
  key,
  useDebounced,
  useFormatters,
  usePvOrderPermissions,
} from "./pv-orders-utils";
import "@/modules/inbound/pages/inbound-list.css";
import "./pv-orders-list.css";

/** Thứ tự gốc các cột (cột Chức năng luôn ghim phải, không nằm trong danh sách). */
const COLUMN_KEYS = [
  "index",
  "code",
  "status",
  "customer",
  "items",
  "assignee",
  "created",
] as const;
type ColumnKey = (typeof COLUMN_KEYS)[number];
const DEFAULT_PINNED: readonly ColumnKey[] = ["index", "code"];

const SORT_ACCESSORS = {
  code: (row: PvQuoteRequest) => row.code,
  status: (row: PvQuoteRequest) => QUOTE_STATUSES.indexOf(row.status),
  customer: (row: PvQuoteRequest) => row.full_name ?? "",
  assignee: (row: PvQuoteRequest) => row.assignee_name ?? "",
  created: (row: PvQuoteRequest) => row.created_at ?? "",
};

export function PvQuoteRequestsPage() {
  const t = useT();
  const fmt = useFormatters();
  const perms = usePvOrderPermissions();
  const [search, setSearch] = useState("");
  const typed = useDebounced(search.trim());
  const [status, setStatus] = useState<PvQuoteStatus | "">("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState<number>(MVP_PAGE_SIZE_OPTIONS[0]);
  const [openId, setOpenId] = useState<string | null>(null);

  const query = usePvQuoteRequests({
    q: isFullPhone(typed) ? typed : "",
    status,
    page,
    per_page: perPage,
  });
  const rows = query.data?.data ?? [];
  const total = query.data?.meta.total ?? 0;
  const summary = usePvQuoteSummary().data;
  const { sortedRows, sortState, setSort } = useClientSort(
    rows,
    SORT_ACCESSORS,
  );
  const pins = usePinnedColumns(
    "hn.pvQuotes.list.pinnedColumns",
    COLUMN_KEYS,
    DEFAULT_PINNED,
  );
  const tableRef = useRef<HTMLTableElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  useFitPageToViewport(pageRef);
  usePinnedOffsets(tableRef, pins.pinned);

  const hasFilters = Boolean(search || status);
  const resetFilters = () => {
    setSearch("");
    setStatus("");
    setPage(1);
  };

  const productsText = (row: PvQuoteRequest) =>
    row.items
      .map((item) => item.product_name ?? item.sku_code)
      .filter(Boolean)
      .join(", ") || EMPTY_TEXT;
  /** Bản App PV cũ không gửi số lượng; khi đó chỉ hiện số sản phẩm. */
  const quantityText = (row: PvQuoteRequest) =>
    row.items.some((item) => item.quantity === null)
      ? t("pvOrders.quotes.itemsCount", { count: row.item_count })
      : t("pvOrders.drawer.summaryItems", {
          count: row.item_count,
          qty: row.items.reduce((sum, item) => sum + (item.quantity ?? 0), 0),
        });
  const actionText = (row: PvQuoteRequest) =>
    perms.canProcessQuote && isQuoteOpen(row.status)
      ? t("pvOrders.orders.process")
      : t("pvOrders.orders.view");
  const withCount = (label: string, count: number | undefined) =>
    count === undefined
      ? label
      : t("pvOrders.quotes.statusCount", { label, count: fmt.number(count) });

  const columns: Record<
    ColumnKey,
    {
      label: string;
      thClass: string;
      tdClass: string;
      sortable?: boolean;
      cell: (row: PvQuoteRequest, index: number) => ReactNode;
    }
  > = {
    index: {
      label: "#",
      thClass: "hn-inbound-col-index",
      tdClass: "hn-inbound-index",
      cell: (_row, index) => (page - 1) * perPage + index + 1,
    },
    code: {
      label: t("pvOrders.quotes.colCode"),
      thClass: "hn-pvo-col-code",
      tdClass: "hn-inbound-code",
      sortable: true,
      cell: (row) => (
        <button type="button" onClick={() => setOpenId(row.id)}>
          {row.code}
        </button>
      ),
    },
    status: {
      label: t("pvOrders.quotes.colStatus"),
      thClass: "hn-pvo-col-status",
      tdClass: "hn-pvo-status-cell",
      sortable: true,
      cell: (row) => <QuoteStatusChip status={row.status} />,
    },
    customer: {
      label: t("pvOrders.quotes.colCustomer"),
      thClass: "hn-pvo-col-customer",
      tdClass: "hn-pvo-customer-cell",
      sortable: true,
      cell: (row) => (
        <>
          <span className="hn-pvo-main">{row.full_name ?? EMPTY_TEXT}</span>
          <span className="hn-pvo-sub">{row.phone ?? EMPTY_TEXT}</span>
        </>
      ),
    },
    items: {
      label: t("pvOrders.quotes.colProducts"),
      thClass: "hn-pvo-col-items",
      tdClass: "hn-pvo-items-cell",
      cell: (row) => (
        <>
          <span className="hn-pvo-main" title={productsText(row)}>
            {productsText(row)}
          </span>
          <span className="hn-pvo-sub">{quantityText(row)}</span>
        </>
      ),
    },
    assignee: {
      label: t("pvOrders.quotes.colAssignee"),
      thClass: "hn-pvo-col-customer",
      tdClass: "hn-pvo-assignee-cell",
      sortable: true,
      cell: (row) =>
        row.assignee_name ? (
          <span className="hn-pvo-main" title={row.assignee_name}>
            {row.assignee_name}
          </span>
        ) : (
          <span className="hn-pvo-unassigned">
            {t("pvOrders.quotes.unassigned")}
          </span>
        ),
    },
    created: {
      label: t("pvOrders.quotes.colCreated"),
      thClass: "hn-pvo-col-date",
      tdClass: "hn-pvo-created-cell",
      sortable: true,
      cell: (row) => fmt.dateTime(row.created_at),
    },
  };
  const order = pins.order as ColumnKey[];
  const first = rows.length ? (page - 1) * perPage + 1 : 0;
  const last = rows.length ? first + rows.length - 1 : 0;

  return (
    <div
      ref={pageRef}
      className="inbound-page hn-mvp-source-screen hn-inbound-list hn-pvo-list hn-pvo-quotes"
      data-screen="PV-QUO-01"
      data-testid="pv-quotes-page"
    >
      <header className="hn-inbound-header">
        <div>
          <h1>{t("pvOrders.quotes.title")}</h1>
        </div>
      </header>
      <section
        className="hn-inbound-search-panel"
        aria-label={t("pvOrders.quotes.filterAria")}
      >
        <form
          className="hn-inbound-filters"
          onSubmit={(event) => event.preventDefault()}
        >
          <div className="hn-inbound-filter hn-inbound-search">
            <div className="hn-inbound-search-field">
              <UiIcon name="search" />
              <UiTextField
                value={search}
                placeholder={t("pvOrders.quotes.searchPlaceholder")}
                fullWidth
                slotProps={{
                  htmlInput: {
                    "aria-label": t("pvOrders.quotes.searchAria"),
                    inputMode: "tel",
                  },
                }}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
              />
              {search ? (
                <button
                  type="button"
                  className="hn-inbound-search-clear"
                  aria-label={t("shared.table.clearSearch")}
                  onClick={() => {
                    setSearch("");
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
              value={status}
              aria-label={t("pvOrders.quotes.colStatus")}
              filterLabel={t("pvOrders.quotes.colStatus")}
              placeholder={withCount(
                t("shared.table.filterAll"),
                summary?.total,
              )}
              menuClassName="hn-inbound-menu"
              options={QUOTE_STATUSES.map((value) => ({
                value,
                label: withCount(
                  t(key(`pvOrders.quotes.${value}`)),
                  summary?.by_status[value],
                ),
              }))}
              onChange={(value) => {
                setStatus(value as PvQuoteStatus | "");
                setPage(1);
              }}
            />
          </div>
          {hasFilters ? (
            <button
              type="button"
              className="hn-inbound-clear-filters"
              onClick={resetFilters}
            >
              {t("inbound.list.clearFilters")}
            </button>
          ) : null}
        </form>
      </section>
      <section
        className="hn-inbound-list-card"
        aria-label={t("pvOrders.quotes.listAria")}
      >
        {query.isError ? (
          <div className="hn-inbound-error">
            <ApiErrorAlert
              error={query.error}
              title={t("pvOrders.quotes.loadError")}
              hideDetails
              onRetry={() => query.refetch()}
            />
          </div>
        ) : null}
        <div className="hn-inbound-table-region" aria-busy={query.isFetching}>
          {query.isLoading ? (
            <div
              className="hn-inbound-loading"
              role="status"
              {...uiStateProps(UI_STATE.LOADING, "ui-state-loading-table")}
            >
              {t("pvOrders.quotes.loading")}
            </div>
          ) : null}
          <table
            className="hn-inbound-table"
            ref={tableRef}
            data-testid="pvo-quotes-table"
          >
            <thead>
              <tr>
                {order.map((column) => (
                  <ColumnMenuTh
                    key={column}
                    colKey={column}
                    label={columns[column].label}
                    className={columns[column].thClass}
                    sortable={columns[column].sortable}
                    sortState={sortState}
                    onSort={setSort}
                    pinned={pins.isPinned(column)}
                    pinEdge={pins.lastPinned === column}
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
              {sortedRows.map((row, index) => (
                <tr
                  key={row.id}
                  {...rowActivationProps(() => setOpenId(row.id))}
                >
                  {order.map((column) => {
                    const pin = pinnedCellProps(
                      column,
                      pins.isPinned(column),
                      pins.lastPinned === column,
                    );
                    return (
                      <td
                        key={column}
                        data-col={pin["data-col"]}
                        data-label={columns[column].label}
                        style={pin.style}
                        className={[columns[column].tdClass, pin.className]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        {columns[column].cell(row, index)}
                      </td>
                    );
                  })}
                  <td className="hn-inbound-actions-cell hn-col-pinned-right">
                    <div className="hn-inbound-row-view">
                      <button
                        type="button"
                        aria-label={`${actionText(row)} ${row.code}`}
                        onClick={() => setOpenId(row.id)}
                      >
                        {actionText(row)}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && !query.isLoading && !query.isError ? (
            <div
              className="hn-inbound-empty"
              role="status"
              {...uiStateProps(UI_STATE.EMPTY, "ui-state-empty-table")}
            >
              <UiIcon name="document" size="lg" />
              <strong>
                {hasFilters
                  ? t("pvOrders.quotes.emptyFiltered")
                  : t("pvOrders.quotes.empty")}
              </strong>
              {hasFilters ? (
                <ActionButton kind="reset" onClick={resetFilters}>
                  {t("inbound.list.clearFilters")}
                </ActionButton>
              ) : null}
            </div>
          ) : null}
        </div>
        <footer className="hn-inbound-pagination">
          <div className="hn-inbound-page-info">
            <span aria-live="polite">
              {typed && !isFullPhone(typed)
                ? t("pvOrders.quotes.searchHint")
                : t("pvOrders.quotes.range", { first, last, total })}
            </span>
            <UiSelect
              kind="page-size"
              value={perPage}
              aria-label={t("shared.table.rowsPerPageAria")}
              menuClassName="hn-inbound-menu"
              options={MVP_PAGE_SIZE_OPTIONS.map((size) => ({
                value: size,
                label: t("shared.table.perPage", { size }),
              }))}
              onChange={(value) => {
                setPerPage(Number(value));
                setPage(1);
              }}
            />
          </div>
          <div className="hn-inbound-pagination-controls">
            <UiPagination
              page={page}
              pageSize={perPage}
              total={total}
              showTotal={false}
              onPageChange={setPage}
            />
          </div>
        </footer>
      </section>

      <PvQuoteDrawer quoteId={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}
