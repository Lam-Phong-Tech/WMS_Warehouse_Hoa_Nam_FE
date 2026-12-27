/**
 * PV-ORD-01 — Đơn hàng App PV (Zalo mini app PV).
 *
 * Dùng nguyên khung danh sách của Phiếu nhập kho IN-01 (inbound-list.css): bộ lọc
 * một hàng, menu tiêu đề cột, ghim cột, cột Chức năng ghim phải, danh sách vừa một
 * màn hình. Trạng thái đơn là cột riêng. Danh sách tự làm mới mỗi phút (usePvOrders).
 */
import { useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import type { Dayjs } from "dayjs";
import {
  UiIcon,
  UiPagination,
  UiSelect,
  UiTextField,
  UiVuexyDateField,
} from "@/shared/ui";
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
import { FilterOutlined } from "@/shared/components/icons";
import { MVP_PAGE_SIZE_OPTIONS } from "@/shared/components/mvp/mvp-pagination";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { UI_STATE, uiStateProps } from "@/shared/constants/ui-state";
import { useFitPageToViewport } from "@/shared/hooks/useFitPageToViewport";
import { useT } from "@/shared/i18n/useT";
import { businessToday } from "@/shared/utils/date-time";
import {
  usePvOrders,
  usePvPickupPoints,
} from "@/modules/pv-orders/hooks/use-pv-orders";
import type {
  PvFulfillmentMethod,
  PvOrderRow,
  PvOrderStatus,
} from "@/modules/pv-orders/types/pv-orders.types";
import { PvOrderDrawer } from "./PvOrderDrawer";
import {
  ORDER_STATUSES,
  STATUS_TONE,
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
  "total",
  "receive",
  "requested",
  "created",
] as const;
type ColumnKey = (typeof COLUMN_KEYS)[number];
const DEFAULT_PINNED: readonly ColumnKey[] = ["index", "code"];

const SORT_ACCESSORS = {
  code: (row: PvOrderRow) => row.code,
  status: (row: PvOrderRow) => ORDER_STATUSES.indexOf(row.status),
  customer: (row: PvOrderRow) => row.customer_name ?? "",
  total: (row: PvOrderRow) => row.total,
  requested: (row: PvOrderRow) => row.requested_date ?? "",
  created: (row: PvOrderRow) => row.created_at ?? "",
};

const METHODS: PvFulfillmentMethod[] = ["DELIVERY", "PICKUP"];

export function PvOrdersPage() {
  const t = useT();
  const fmt = useFormatters();
  const perms = usePvOrderPermissions();
  const [search, setSearch] = useState("");
  const q = useDebounced(search.trim());
  const [status, setStatus] = useState<PvOrderStatus | "">("");
  const [method, setMethod] = useState<PvFulfillmentMethod | "">("");
  // Trang Điểm nhận hàng mở danh sách này đã lọc sẵn theo cửa hàng.
  const [params] = useSearchParams();
  const [pickupPoint, setPickupPoint] = useState(
    () => params.get("pickup_point_id") ?? "",
  );
  const [createdFrom, setCreatedFrom] = useState<Dayjs | null>(null);
  const [createdTo, setCreatedTo] = useState<Dayjs | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState<number>(MVP_PAGE_SIZE_OPTIONS[0]);
  const [openId, setOpenId] = useState<string | null>(null);

  const query = usePvOrders({
    q,
    status,
    fulfillment_method: method,
    pickup_point_id: pickupPoint,
    created_from: createdFrom?.format("YYYY-MM-DD") ?? "",
    created_to: createdTo?.format("YYYY-MM-DD") ?? "",
    page,
    per_page: perPage,
  });
  const points = usePvPickupPoints();
  const rows = query.data?.data ?? [];
  const total = query.data?.meta.total ?? 0;
  const { sortedRows, sortState, setSort } = useClientSort(
    rows,
    SORT_ACCESSORS,
  );
  const pins = usePinnedColumns(
    "hn.pvOrders.list.pinnedColumns",
    COLUMN_KEYS,
    DEFAULT_PINNED,
  );
  const tableRef = useRef<HTMLTableElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  useFitPageToViewport(pageRef);
  usePinnedOffsets(tableRef, pins.pinned);

  const hasFilters = Boolean(
    search || status || method || pickupPoint || createdFrom || createdTo,
  );
  const resetFilters = () => {
    setSearch("");
    setStatus("");
    setMethod("");
    setPickupPoint("");
    setCreatedFrom(null);
    setCreatedTo(null);
    setPage(1);
  };

  const itemsText = (row: PvOrderRow) =>
    row.item_count > 1
      ? t("pvOrders.orders.itemsSummary", {
          name: row.first_item_name ?? "",
          more: row.item_count - 1,
        })
      : (row.first_item_name ?? EMPTY_TEXT);
  const placeText = (row: PvOrderRow) =>
    [row.pickup_point?.name ?? row.province_name, row.warehouse.name]
      .filter(Boolean)
      .join(" · ") || EMPTY_TEXT;
  /** Còn bước tiếp theo và người xem được xử lý thì mời xử lý, còn lại chỉ xem. */
  const actionText = (row: PvOrderRow) =>
    perms.canProcess && row.next_status
      ? t("pvOrders.orders.process")
      : t("pvOrders.orders.view");

  const columns: Record<
    ColumnKey,
    {
      label: string;
      thClass: string;
      tdClass?: string;
      sortable?: boolean;
      cell: (row: PvOrderRow, index: number) => ReactNode;
    }
  > = {
    index: {
      label: "#",
      thClass: "hn-inbound-col-index",
      tdClass: "hn-inbound-index",
      cell: (_row, index) => (page - 1) * perPage + index + 1,
    },
    code: {
      label: t("pvOrders.orders.colCode"),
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
      label: t("pvOrders.orders.colStatus"),
      thClass: "hn-pvo-col-status",
      tdClass: "hn-pvo-status-cell",
      sortable: true,
      cell: (row) => (
        <span
          className="hn-inbound-status hn-pvo-status"
          data-tone={STATUS_TONE[row.status]}
        >
          <i />
          {t(key(`pvOrders.status.${row.status}`))}
        </span>
      ),
    },
    customer: {
      label: t("pvOrders.orders.colCustomer"),
      thClass: "hn-pvo-col-customer",
      tdClass: "hn-pvo-customer-cell",
      sortable: true,
      cell: (row) => (
        <>
          <span className="hn-pvo-main">
            {row.customer_name ?? row.zalo_name ?? EMPTY_TEXT}
          </span>
          <span className="hn-pvo-sub">{row.phone ?? EMPTY_TEXT}</span>
        </>
      ),
    },
    items: {
      label: t("pvOrders.orders.colItems"),
      thClass: "hn-pvo-col-items",
      tdClass: "hn-pvo-items-cell",
      cell: (row) => (
        <>
          <span className="hn-pvo-main" title={itemsText(row)}>
            {itemsText(row)}
          </span>
          <span className="hn-pvo-sub">
            {t("pvOrders.drawer.summaryItems", {
              count: row.item_count,
              qty: row.quantity_total,
            })}
          </span>
        </>
      ),
    },
    total: {
      label: t("pvOrders.orders.colTotal"),
      thClass: "hn-inbound-col-amount hn-pvo-col-total",
      tdClass: "hn-inbound-amount-cell hn-pvo-total-cell",
      sortable: true,
      cell: (row) => (
        <>
          {fmt.money(row.total)}
          {row.has_unpriced_items ? (
            <span className="hn-pvo-unpriced">
              {t("pvOrders.orders.unpricedBadge")}
            </span>
          ) : null}
        </>
      ),
    },
    receive: {
      label: t("pvOrders.orders.colReceive"),
      thClass: "hn-pvo-col-receive",
      tdClass: "hn-pvo-receive-cell",
      cell: (row) => (
        <>
          <span className="hn-pvo-main">
            {t(key(`pvOrders.method.${row.fulfillment_method}`))}
          </span>
          <span className="hn-pvo-sub" title={placeText(row)}>
            {placeText(row)}
          </span>
        </>
      ),
    },
    requested: {
      label: t("pvOrders.orders.colRequested"),
      thClass: "hn-pvo-col-date",
      tdClass: "hn-pvo-requested-cell",
      sortable: true,
      cell: (row) => (
        <>
          <span className="hn-pvo-main">{fmt.date(row.requested_date)}</span>
          <span className="hn-pvo-sub">{row.time_slot}</span>
        </>
      ),
    },
    created: {
      label: t("pvOrders.orders.colCreated"),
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
      className="inbound-page hn-mvp-source-screen hn-inbound-list hn-pvo-list"
      data-screen="PV-ORD-01"
      data-testid="pv-orders-page"
    >
      <header className="hn-inbound-header">
        <div>
          <h1>{t("pvOrders.orders.title")}</h1>
        </div>
      </header>
      <section
        className="hn-inbound-search-panel"
        aria-label={t("pvOrders.orders.filterAria")}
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
                placeholder={t("pvOrders.orders.searchPlaceholder")}
                fullWidth
                slotProps={{
                  htmlInput: { "aria-label": t("pvOrders.orders.searchAria") },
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
              aria-label={t("pvOrders.orders.colStatus")}
              filterLabel={t("pvOrders.orders.colStatus")}
              placeholder={t("shared.table.filterAll")}
              menuClassName="hn-inbound-menu"
              options={ORDER_STATUSES.map((value) => ({
                value,
                label: t(key(`pvOrders.status.${value}`)),
              }))}
              onChange={(value) => {
                setStatus(value as PvOrderStatus | "");
                setPage(1);
              }}
            />
          </div>
          <div className="hn-inbound-filter">
            <UiSelect
              fullWidth
              value={method}
              aria-label={t("pvOrders.orders.colMethod")}
              filterLabel={t("pvOrders.orders.colMethod")}
              placeholder={t("shared.table.filterAll")}
              menuClassName="hn-inbound-menu"
              options={METHODS.map((value) => ({
                value,
                label: t(key(`pvOrders.method.${value}`)),
              }))}
              onChange={(value) => {
                setMethod(value as PvFulfillmentMethod | "");
                setPage(1);
              }}
            />
          </div>
          <div className="hn-inbound-filter">
            <UiSelect
              fullWidth
              value={pickupPoint}
              aria-label={t("pvOrders.orders.filterStore")}
              filterLabel={t("pvOrders.orders.filterStore")}
              placeholder={t("shared.table.filterAll")}
              menuClassName="hn-inbound-menu"
              options={(points.data ?? []).map((point) => ({
                value: point.id,
                label: point.name,
              }))}
              onChange={(value) => {
                setPickupPoint(value);
                setPage(1);
              }}
            />
          </div>
          <button
            type="button"
            className="hn-inbound-more-filters"
            aria-expanded={filtersOpen}
            aria-controls="hn-pvo-extra-filters"
            onClick={() => setFiltersOpen((current) => !current)}
          >
            <FilterOutlined aria-hidden="true" />
            {t("inbound.list.filterButton")}
          </button>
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
        <div
          id="hn-pvo-extra-filters"
          className="hn-inbound-extra-filters"
          hidden={!filtersOpen}
        >
          <div className="hn-inbound-date-filter">
            <UiVuexyDateField
              id="hn-pvo-created-from"
              field="pvo-created-from"
              filterLabel={t("pvOrders.orders.createdFrom")}
              aria-label={t("pvOrders.orders.createdFrom")}
              value={createdFrom}
              maxDate={createdTo ?? businessToday()}
              onChange={(next) => {
                setCreatedFrom(next);
                if (next && createdTo && next.isAfter(createdTo, "day"))
                  setCreatedTo(next);
                setPage(1);
              }}
            />
          </div>
          <div className="hn-inbound-date-filter">
            <UiVuexyDateField
              id="hn-pvo-created-to"
              field="pvo-created-to"
              filterLabel={t("pvOrders.orders.createdTo")}
              aria-label={t("pvOrders.orders.createdTo")}
              value={createdTo}
              minDate={createdFrom}
              maxDate={businessToday()}
              onChange={(next) => {
                setCreatedTo(next);
                if (next && createdFrom && next.isBefore(createdFrom, "day"))
                  setCreatedFrom(next);
                setPage(1);
              }}
            />
          </div>
        </div>
      </section>
      <section
        className="hn-inbound-list-card"
        aria-label={t("pvOrders.orders.listAria")}
      >
        {query.isError ? (
          <div className="hn-inbound-error">
            <ApiErrorAlert
              error={query.error}
              title={t("pvOrders.orders.loadError")}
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
              {t("pvOrders.orders.loading")}
            </div>
          ) : null}
          <table
            className="hn-inbound-table"
            ref={tableRef}
            data-testid="pvo-orders-table"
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
                        style={pin.style}
                        className={
                          [columns[column].tdClass, pin.className]
                            .filter(Boolean)
                            .join(" ") || undefined
                        }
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
                  ? t("pvOrders.orders.emptyFiltered")
                  : t("pvOrders.orders.empty")}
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
              {t("pvOrders.orders.range", { first, last, total })}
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

      <PvOrderDrawer orderId={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}
