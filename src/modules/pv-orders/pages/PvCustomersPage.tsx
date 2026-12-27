/**
 * PV-CUS-01 — Khách hàng App PV: gộp theo số điện thoại, cùng khung danh sách với
 * Đơn hàng App PV (pv-orders-list.css). BE lưu SĐT mã hóa và chỉ tra được khi gõ
 * đủ số, nên ô tìm chỉ gửi đi khi đủ chữ số.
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
import { usePvCustomers } from "@/modules/pv-orders/hooks/use-pv-orders";
import type { PvCustomer } from "@/modules/pv-orders/types/pv-orders.types";
import { PvCustomerDrawer } from "./PvCustomerDrawer";
import { PvOrderDrawer } from "./PvOrderDrawer";
import { useDebounced, useFormatters } from "./pv-orders-utils";
import "@/modules/inbound/pages/inbound-list.css";
import "./pv-orders-list.css";

/** Thứ tự gốc các cột (cột Chức năng luôn ghim phải, không nằm trong danh sách). */
const COLUMN_KEYS = [
  "index",
  "customer",
  "phone",
  "province",
  "orders",
  "value",
  "lastOrder",
] as const;
type ColumnKey = (typeof COLUMN_KEYS)[number];
const DEFAULT_PINNED: readonly ColumnKey[] = ["index", "customer"];

const nameOf = (row: PvCustomer) => row.full_name ?? row.zalo_name ?? "";

const SORT_ACCESSORS = {
  customer: nameOf,
  province: (row: PvCustomer) => row.province_name ?? "",
  orders: (row: PvCustomer) => row.orders_count,
  value: (row: PvCustomer) => row.total_value,
  lastOrder: (row: PvCustomer) => row.last_order_at ?? "",
};

/** Số ngắn nhất gõ đủ: "912345678" (bỏ số 0 đầu). */
const FULL_PHONE_DIGITS = 9;
const isFullPhone = (value: string) =>
  value.replace(/\D/g, "").length >= FULL_PHONE_DIGITS;

export function PvCustomersPage() {
  const t = useT();
  const fmt = useFormatters();
  const [search, setSearch] = useState("");
  const typed = useDebounced(search.trim());
  const [province, setProvince] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState<number>(MVP_PAGE_SIZE_OPTIONS[0]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);

  const query = usePvCustomers({
    q: isFullPhone(typed) ? typed : "",
    province_code: province,
    page,
    per_page: perPage,
  });
  const rows = query.data?.data ?? [];
  const total = query.data?.meta.total ?? 0;
  const provinces = query.data?.meta.provinces ?? [];
  const { sortedRows, sortState, setSort } = useClientSort(
    rows,
    SORT_ACCESSORS,
  );
  const pins = usePinnedColumns(
    "hn.pvCustomers.list.pinnedColumns",
    COLUMN_KEYS,
    DEFAULT_PINNED,
  );
  const tableRef = useRef<HTMLTableElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  useFitPageToViewport(pageRef);
  usePinnedOffsets(tableRef, pins.pinned);

  const hasFilters = Boolean(search || province);
  const resetFilters = () => {
    setSearch("");
    setProvince("");
    setPage(1);
  };

  const columns: Record<
    ColumnKey,
    {
      label: string;
      thClass: string;
      tdClass: string;
      sortable?: boolean;
      cell: (row: PvCustomer, index: number) => ReactNode;
    }
  > = {
    index: {
      label: "#",
      thClass: "hn-inbound-col-index",
      tdClass: "hn-inbound-index",
      cell: (_row, index) => (page - 1) * perPage + index + 1,
    },
    customer: {
      label: t("pvOrders.customers.colName"),
      thClass: "hn-pvo-col-customer",
      tdClass: "hn-inbound-code",
      sortable: true,
      cell: (row) => (
        <>
          <button type="button" onClick={() => setOpenId(row.id)}>
            {nameOf(row) || EMPTY_TEXT}
          </button>
          {row.zalo_name ? (
            <span className="hn-pvo-sub">{row.zalo_name}</span>
          ) : null}
        </>
      ),
    },
    phone: {
      label: t("pvOrders.customers.colPhone"),
      thClass: "hn-pvo-col-date",
      tdClass: "hn-pvo-phone-cell",
      cell: (row) => row.phone ?? EMPTY_TEXT,
    },
    province: {
      label: t("pvOrders.customers.colProvince"),
      thClass: "hn-pvo-col-customer",
      tdClass: "hn-pvo-province-cell",
      sortable: true,
      cell: (row) => row.province_name ?? EMPTY_TEXT,
    },
    orders: {
      label: t("pvOrders.customers.colOrders"),
      thClass: "hn-pvo-col-count",
      tdClass: "hn-pvo-count-cell",
      sortable: true,
      cell: (row) => fmt.number(row.orders_count),
    },
    value: {
      label: t("pvOrders.customers.colValue"),
      thClass: "hn-inbound-col-amount hn-pvo-col-total",
      tdClass: "hn-inbound-amount-cell hn-pvo-value-cell",
      sortable: true,
      cell: (row) => fmt.money(row.total_value),
    },
    lastOrder: {
      label: t("pvOrders.customers.colLastOrder"),
      thClass: "hn-pvo-col-date",
      tdClass: "hn-pvo-created-cell",
      sortable: true,
      cell: (row) => fmt.dateTime(row.last_order_at),
    },
  };
  const order = pins.order as ColumnKey[];
  const first = rows.length ? (page - 1) * perPage + 1 : 0;
  const last = rows.length ? first + rows.length - 1 : 0;

  return (
    <div
      ref={pageRef}
      className="inbound-page hn-mvp-source-screen hn-inbound-list hn-pvo-list hn-pvo-customers"
      data-screen="PV-CUS-01"
      data-testid="pv-customers-page"
    >
      <header className="hn-inbound-header">
        <div>
          <h1>{t("pvOrders.customers.title")}</h1>
        </div>
      </header>
      <section
        className="hn-inbound-search-panel"
        aria-label={t("pvOrders.customers.filterAria")}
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
                placeholder={t("pvOrders.customers.searchPlaceholder")}
                fullWidth
                slotProps={{
                  htmlInput: {
                    "aria-label": t("pvOrders.customers.searchAria"),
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
          {provinces.length > 0 ? (
            <div className="hn-inbound-filter">
              <UiSelect
                fullWidth
                searchable={false}
                value={province}
                aria-label={t("pvOrders.customers.colProvince")}
                filterLabel={t("pvOrders.customers.colProvince")}
                placeholder={t("shared.table.filterAll")}
                menuClassName="hn-inbound-menu"
                options={provinces.map((item) => ({
                  value: item.code,
                  label: item.name,
                }))}
                onChange={(value) => {
                  setProvince(value);
                  setPage(1);
                }}
              />
            </div>
          ) : null}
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
        aria-label={t("pvOrders.customers.listAria")}
      >
        {query.isError ? (
          <div className="hn-inbound-error">
            <ApiErrorAlert
              error={query.error}
              title={t("pvOrders.customers.loadError")}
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
              {t("pvOrders.customers.loading")}
            </div>
          ) : null}
          <table
            className="hn-inbound-table"
            ref={tableRef}
            data-testid="pvo-customers-table"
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
                        aria-label={`${t("pvOrders.orders.view")} ${nameOf(row)}`}
                        onClick={() => setOpenId(row.id)}
                      >
                        {t("pvOrders.orders.view")}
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
                  ? t("pvOrders.customers.emptyFiltered")
                  : t("pvOrders.customers.empty")}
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
                ? t("pvOrders.customers.searchHint")
                : t("pvOrders.customers.range", { first, last, total })}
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

      <PvCustomerDrawer
        customerId={openId}
        onClose={() => setOpenId(null)}
        onOpenOrder={setOrderId}
      />
      <PvOrderDrawer orderId={orderId} onClose={() => setOrderId(null)} />
    </div>
  );
}
