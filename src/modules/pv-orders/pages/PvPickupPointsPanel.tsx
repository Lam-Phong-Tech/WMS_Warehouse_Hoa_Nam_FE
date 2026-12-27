/**
 * Tab Điểm nhận hàng: bảng cửa hàng cùng khung với Đơn hàng App PV. BE trả cả danh
 * sách một lần nên tìm và lọc ngay trên máy.
 */
import { useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { UiIcon, UiSelect, UiTextField } from "@/shared/ui";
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
import { EMPTY_TEXT } from "@/shared/constants/display";
import { ROUTES } from "@/shared/constants/routes";
import { UI_STATE, uiStateProps } from "@/shared/constants/ui-state";
import { useT } from "@/shared/i18n/useT";
import { normalizeSearch } from "@/modules/inbound/utils/normalize-search";
import { usePvPickupPoints } from "@/modules/pv-orders/hooks/use-pv-orders";
import type { PvPickupPoint } from "@/modules/pv-orders/types/pv-orders.types";
import { NEW_POINT, PvPickupPointDrawer } from "./PvPickupPointDrawer";
import { openDaysText } from "./pv-fulfillment-form";
import { PointStatusChip } from "./pv-orders-ui";
import { key, usePvOrderPermissions } from "./pv-orders-utils";

const COLUMN_KEYS = [
  "index",
  "code",
  "status",
  "store",
  "hours",
  "warehouse",
  "orders",
] as const;
type ColumnKey = (typeof COLUMN_KEYS)[number];
const DEFAULT_PINNED: readonly ColumnKey[] = ["index", "code"];

const SORT_ACCESSORS = {
  code: (row: PvPickupPoint) => row.code,
  status: (row: PvPickupPoint) => (row.is_visible ? 0 : 1),
  store: (row: PvPickupPoint) => row.name,
  warehouse: (row: PvPickupPoint) => row.warehouse.name ?? "",
  orders: (row: PvPickupPoint) => row.open_orders,
};
const STATUSES = ["visible", "hidden"] as const;

export function PvPickupPointsPanel() {
  const t = useT();
  const perms = usePvOrderPermissions();
  const query = usePvPickupPoints();
  const points = query.data ?? [];
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const canEdit = perms.canManageFulfillment;

  const term = normalizeSearch(search.trim());
  const rows = points.filter(
    (row) =>
      (!status || row.is_visible === (status === "visible")) &&
      normalizeSearch(`${row.name} ${row.code} ${row.address}`).includes(term),
  );
  const { sortedRows, sortState, setSort } = useClientSort(
    rows,
    SORT_ACCESSORS,
  );
  const pins = usePinnedColumns(
    "hn.pvPoints.list.pinnedColumns",
    COLUMN_KEYS,
    DEFAULT_PINNED,
  );
  const tableRef = useRef<HTMLTableElement>(null);
  usePinnedOffsets(tableRef, pins.pinned);

  const hasFilters = Boolean(search || status);
  const resetFilters = () => {
    setSearch("");
    setStatus("");
  };
  const dayNames = [1, 2, 3, 4, 5, 6, 7].map((day) =>
    t(key(`pvOrders.fulfillment.day${day}`)),
  );
  const withCount = (label: string, count: number) =>
    query.data ? t("pvOrders.quotes.statusCount", { label, count }) : label;

  const columns: Record<
    ColumnKey,
    {
      label: string;
      thClass: string;
      tdClass: string;
      sortable?: boolean;
      cell: (row: PvPickupPoint, index: number) => ReactNode;
    }
  > = {
    index: {
      label: "#",
      thClass: "hn-inbound-col-index",
      tdClass: "hn-inbound-index",
      cell: (_row, index) => index + 1,
    },
    code: {
      label: t("pvOrders.fulfillment.code"),
      thClass: "hn-pvo-col-code",
      tdClass: "hn-inbound-code",
      sortable: true,
      cell: (row) =>
        canEdit ? (
          <button type="button" onClick={() => setOpenId(row.id)}>
            {row.code}
          </button>
        ) : (
          row.code
        ),
    },
    status: {
      label: t("pvOrders.quotes.colStatus"),
      thClass: "hn-pvo-col-status",
      tdClass: "hn-pvo-status-cell",
      sortable: true,
      cell: (row) => <PointStatusChip visible={row.is_visible} />,
    },
    store: {
      label: t("pvOrders.fulfillment.store"),
      thClass: "hn-pvo-col-store",
      tdClass: "hn-pvo-items-cell",
      sortable: true,
      cell: (row) => (
        <>
          <span className="hn-pvo-main" title={row.name}>
            {row.name}
          </span>
          <span className="hn-pvo-sub" title={row.address}>
            {row.address}
          </span>
        </>
      ),
    },
    hours: {
      label: t("pvOrders.fulfillment.sectionHours"),
      thClass: "hn-pvo-col-date",
      tdClass: "hn-pvo-hours-cell",
      cell: (row) => (
        <>
          <span className="hn-pvo-main">
            {t("pvOrders.fulfillment.hours", {
              open: row.open_time,
              close: row.close_time,
            })}
          </span>
          <span className="hn-pvo-sub">
            {openDaysText(
              row.open_days,
              dayNames,
              t("pvOrders.fulfillment.everyDay"),
            ) || EMPTY_TEXT}
          </span>
        </>
      ),
    },
    warehouse: {
      label: t("pvOrders.fulfillment.warehouse"),
      thClass: "hn-pvo-col-receive",
      tdClass: "hn-pvo-receive-cell",
      sortable: true,
      cell: (row) => (
        <>
          <span className="hn-pvo-main">
            {row.warehouse.name ?? EMPTY_TEXT}
          </span>
          <span className="hn-pvo-sub">
            {t("pvOrders.fulfillment.prepare", {
              time: t(key(`pvOrders.fulfillment.${row.ready_after}`)),
            })}
          </span>
        </>
      ),
    },
    orders: {
      label: t("pvOrders.fulfillment.colOrders"),
      thClass: "hn-pvo-col-status",
      tdClass: "hn-pvo-orders-cell",
      sortable: true,
      cell: (row) =>
        row.open_orders > 0 ? (
          <Link
            to={`${ROUTES.PV_ORDERS}?pickup_point_id=${encodeURIComponent(row.id)}`}
            title={t("pvOrders.fulfillment.viewOrders")}
          >
            {t("pvOrders.fulfillment.openOrders", { count: row.open_orders })}
          </Link>
        ) : (
          <span className="hn-pvo-unassigned">
            {t("pvOrders.fulfillment.noOpenOrders")}
          </span>
        ),
    },
  };
  const order = pins.order as ColumnKey[];

  return (
    <>
      <section
        className="hn-inbound-search-panel"
        aria-label={t("pvOrders.fulfillment.filterAria")}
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
                placeholder={t("pvOrders.fulfillment.searchPlaceholder")}
                fullWidth
                slotProps={{
                  htmlInput: {
                    "aria-label": t("pvOrders.fulfillment.searchPlaceholder"),
                  },
                }}
                onChange={(event) => setSearch(event.target.value)}
              />
              {search ? (
                <button
                  type="button"
                  className="hn-inbound-search-clear"
                  aria-label={t("shared.table.clearSearch")}
                  onClick={() => setSearch("")}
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
                points.length,
              )}
              menuClassName="hn-inbound-menu"
              options={STATUSES.map((value) => ({
                value,
                label: withCount(
                  t(key(`pvOrders.fulfillment.${value}`)),
                  points.filter(
                    (row) => row.is_visible === (value === "visible"),
                  ).length,
                ),
              }))}
              onChange={setStatus}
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
          {canEdit ? (
            <div className="hn-pvo-add">
              <ActionButton
                kind="create"
                icon={<UiIcon name="plus" />}
                className="hn-inbound-create"
                onClick={() => setOpenId(NEW_POINT)}
              >
                {t("pvOrders.fulfillment.addPoint")}
              </ActionButton>
            </div>
          ) : null}
        </form>
      </section>
      <section
        className="hn-inbound-list-card"
        aria-label={t("pvOrders.fulfillment.listAria")}
      >
        {query.isError ? (
          <div className="hn-inbound-error">
            <ApiErrorAlert
              error={query.error}
              title={t("pvOrders.fulfillment.loadError")}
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
              {t("pvOrders.fulfillment.loading")}
            </div>
          ) : null}
          <table
            className="hn-inbound-table"
            ref={tableRef}
            data-testid="pvo-points-table"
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
                  {...(canEdit
                    ? rowActivationProps(() => setOpenId(row.id))
                    : {})}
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
                  {canEdit ? (
                    <td className="hn-inbound-actions-cell hn-col-pinned-right">
                      <div className="hn-inbound-row-view">
                        <button
                          type="button"
                          aria-label={`${t("pvOrders.common.edit")} ${row.name}`}
                          onClick={() => setOpenId(row.id)}
                        >
                          {t("pvOrders.common.edit")}
                        </button>
                      </div>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && query.data ? (
            <div
              className="hn-inbound-empty"
              role="status"
              {...uiStateProps(UI_STATE.EMPTY, "ui-state-empty-table")}
            >
              <UiIcon name="document" size="lg" />
              <strong>
                {hasFilters
                  ? t("pvOrders.fulfillment.emptyFiltered")
                  : t("pvOrders.fulfillment.emptyPoints")}
              </strong>
            </div>
          ) : null}
        </div>
        <footer className="hn-inbound-pagination">
          <div className="hn-inbound-page-info">
            <span aria-live="polite">
              {t("pvOrders.fulfillment.range", {
                shown: rows.length,
                total: points.length,
              })}
            </span>
          </div>
        </footer>
      </section>
      <PvPickupPointDrawer
        openId={openId}
        points={points}
        onStale={() => void query.refetch()}
        onClose={() => setOpenId(null)}
      />
    </>
  );
}
