/**
 * PV-ORD-01 — Đơn hàng App PV (Zalo mini app PV).
 *
 * Bám mockup quan_ly_zalo_miniapp_PV.html: KPI, bộ lọc (UiSelect tùy biến,
 * không dùng select mặc định), tab trạng thái có số đếm, bảng ghim cột trái
 * (#, mã đơn, khách hàng) và cột nút mở chi tiết bên phải, phần giữa cuộn ngang.
 */
import { useMemo, useState } from "react";
import { UiButton, UiPagination, UiSelect, UiTextField } from "@/shared/ui";
import { SearchInput } from "@/shared/components";
import { EditOutlined, ReloadOutlined } from "@/shared/components/icons";
import { MVP_PAGE_SIZE_OPTIONS } from "@/shared/components/mvp/mvp-pagination";
import { useT } from "@/shared/i18n/useT";
import { EMPTY_TEXT } from "@/shared/constants/display";
import {
  usePvOrders,
  usePvOrdersSummary,
  usePvPickupPoints,
} from "@/modules/pv-orders/hooks/use-pv-orders";
import type {
  PvFulfillmentMethod,
  PvOrderFilters,
  PvOrderRow,
  PvOrderStatus,
} from "@/modules/pv-orders/types/pv-orders.types";
import { PvOrderDrawer } from "./PvOrderDrawer";
import { StatusChip, StatusTabs, Chip } from "./pv-orders-ui";
import {
  ORDER_STATUSES,
  key,
  useDebounced,
  useFormatters,
} from "./pv-orders-utils";
import "./pv-orders.css";

const ALL = "ALL";

export function PvOrdersPage() {
  const t = useT();
  const fmt = useFormatters();
  const [search, setSearch] = useState("");
  const q = useDebounced(search.trim());
  const [status, setStatus] = useState<PvOrderStatus | "">("");
  const [method, setMethod] = useState<string>(ALL);
  const [pickupPoint, setPickupPoint] = useState<string>(ALL);
  const [createdFrom, setCreatedFrom] = useState("");
  const [createdTo, setCreatedTo] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(MVP_PAGE_SIZE_OPTIONS[0]);
  const [openId, setOpenId] = useState<string | null>(null);

  const baseFilters = useMemo(
    (): Omit<PvOrderFilters, "status" | "page" | "per_page"> => ({
      q,
      fulfillment_method: method === ALL ? "" : (method as PvFulfillmentMethod),
      pickup_point_id: pickupPoint === ALL ? "" : pickupPoint,
      created_from: createdFrom,
      created_to: createdTo,
    }),
    [q, method, pickupPoint, createdFrom, createdTo],
  );
  const orders = usePvOrders({
    ...baseFilters,
    status,
    page,
    per_page: pageSize,
  });
  const summary = usePvOrdersSummary(baseFilters);
  const points = usePvPickupPoints();

  const resetPage =
    <T,>(setter: (value: T) => void) =>
    (value: T) => {
      setter(value);
      setPage(1);
    };

  const rows = orders.data?.data ?? [];
  const total = orders.data?.meta.total ?? 0;
  const counts = summary.data?.by_status;

  const tabs = [
    {
      value: "",
      label: t("pvOrders.common.all"),
      count: summary.data?.total,
    },
    ...ORDER_STATUSES.map((value) => ({
      value,
      label: t(key(`pvOrders.status.${value}`)),
      count: counts?.[value],
    })),
  ];

  const kpis = [
    {
      label: t("pvOrders.orders.kpiNew"),
      value: fmt.number(summary.data?.pending_action ?? 0),
      tone: (summary.data?.pending_action ?? 0) > 0 ? "warning" : undefined,
    },
    {
      label: t("pvOrders.orders.kpiDueToday"),
      value: fmt.number(summary.data?.due_today ?? 0),
    },
    {
      label: t("pvOrders.orders.kpiTodayNew"),
      value: fmt.number(summary.data?.today_new ?? 0),
    },
    {
      label: t("pvOrders.orders.kpiTodayRevenue"),
      value: fmt.money(summary.data?.today_revenue ?? 0),
    },
  ];

  const itemsText = (row: PvOrderRow) =>
    row.item_count > 1
      ? t("pvOrders.orders.itemsSummary", {
          name: row.first_item_name ?? "",
          more: row.item_count - 1,
        })
      : (row.first_item_name ?? EMPTY_TEXT);

  const hasFilters =
    search !== "" ||
    method !== ALL ||
    pickupPoint !== ALL ||
    createdFrom !== "" ||
    createdTo !== "";

  return (
    <div className="pvo-page" data-testid="pv-orders-page">
      <header className="pvo-heading">
        <div>
          <h1>{t("pvOrders.orders.title")}</h1>
          <p>{t("pvOrders.orders.subtitle")}</p>
        </div>
        <div className="pvo-heading-actions">
          <UiButton
            appearance="outlined"
            startIcon={<ReloadOutlined />}
            onClick={() => {
              void orders.refetch();
              void summary.refetch();
            }}
          >
            {t("pvOrders.common.refresh")}
          </UiButton>
        </div>
      </header>

      <section className="pvo-kpis" aria-busy={summary.isFetching}>
        {kpis.map((kpi) => (
          <div key={kpi.label} className="pvo-kpi" data-tone={kpi.tone}>
            <strong>{kpi.value}</strong>
            <span>{kpi.label}</span>
          </div>
        ))}
      </section>

      <section className="pvo-panel">
        <div className="pvo-filters">
          <SearchInput
            width="100%"
            value={search}
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
            placeholder={t("pvOrders.orders.searchPlaceholder")}
            data-testid="pvo-search"
          />
          <UiSelect
            value={method}
            onChange={resetPage(setMethod)}
            aria-label={t("pvOrders.orders.colMethod")}
            minWidth={0}
            fullWidth
            options={[
              { value: ALL, label: t("pvOrders.method.filterAll") },
              { value: "DELIVERY", label: t("pvOrders.method.DELIVERY") },
              { value: "PICKUP", label: t("pvOrders.method.PICKUP") },
            ]}
          />
          <UiSelect
            value={pickupPoint}
            onChange={resetPage(setPickupPoint)}
            aria-label={t("pvOrders.orders.colPlace")}
            minWidth={0}
            fullWidth
            options={[
              { value: ALL, label: t("pvOrders.orders.pickupFilterAll") },
              ...(points.data ?? []).map((point) => ({
                value: point.id,
                label: point.name,
              })),
            ]}
          />
          <div style={{ display: "flex", gap: 8 }}>
            <UiTextField
              type="date"
              size="small"
              label={t("pvOrders.orders.createdFrom")}
              value={createdFrom}
              onChange={(event) =>
                resetPage(setCreatedFrom)(event.target.value)
              }
              slotProps={{ inputLabel: { shrink: true } }}
              fullWidth
            />
            <UiTextField
              type="date"
              size="small"
              label={t("pvOrders.orders.createdTo")}
              value={createdTo}
              onChange={(event) => resetPage(setCreatedTo)(event.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
              fullWidth
            />
          </div>
          <UiButton
            appearance="text"
            disabled={!hasFilters}
            onClick={() => {
              setSearch("");
              setMethod(ALL);
              setPickupPoint(ALL);
              setCreatedFrom("");
              setCreatedTo("");
              setPage(1);
            }}
          >
            {t("pvOrders.orders.resetFilters")}
          </UiButton>
        </div>

        <StatusTabs
          tabs={tabs}
          value={status}
          ariaLabel={t("pvOrders.orders.tabsAria")}
          onChange={(value) => {
            setStatus(value as PvOrderStatus | "");
            setPage(1);
          }}
        />

        <div className="pvo-table-wrap" aria-busy={orders.isFetching}>
          <table className="pvo-table" data-testid="pvo-orders-table">
            <colgroup>
              <col style={{ width: 56 }} />
              <col style={{ width: 170 }} />
              <col style={{ width: 210 }} />
              <col style={{ width: 130 }} />
              <col style={{ width: 260 }} />
              <col style={{ width: 140 }} />
              <col style={{ width: 150 }} />
              <col style={{ width: 200 }} />
              <col style={{ width: 160 }} />
              <col style={{ width: 150 }} />
              <col style={{ width: 150 }} />
              <col style={{ width: 72 }} />
            </colgroup>
            <thead>
              <tr>
                <th className="pin-l1">{t("pvOrders.common.rowNumber")}</th>
                <th className="pin-l2">{t("pvOrders.orders.colCode")}</th>
                <th className="pin-l3">{t("pvOrders.orders.colCustomer")}</th>
                <th>{t("pvOrders.orders.colPhone")}</th>
                <th>{t("pvOrders.orders.colItems")}</th>
                <th>{t("pvOrders.orders.colTotal")}</th>
                <th>{t("pvOrders.orders.colMethod")}</th>
                <th>{t("pvOrders.orders.colPlace")}</th>
                <th>{t("pvOrders.orders.colRequested")}</th>
                <th>{t("pvOrders.orders.colStatus")}</th>
                <th>{t("pvOrders.orders.colCreated")}</th>
                <th className="pin-r" aria-label={t("pvOrders.common.edit")} />
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={row.id} onClick={() => setOpenId(row.id)}>
                  <td className="pin-l1">
                    {(page - 1) * pageSize + index + 1}
                  </td>
                  <td className="pin-l2">
                    <span className="pvo-code">{row.code}</span>
                  </td>
                  <td className="pin-l3">
                    {row.customer_name ?? EMPTY_TEXT}
                    {row.zalo_name ? (
                      <span className="pvo-sub">{row.zalo_name}</span>
                    ) : null}
                  </td>
                  <td>{row.phone ?? EMPTY_TEXT}</td>
                  <td title={itemsText(row)}>
                    {itemsText(row)}
                    <span className="pvo-sub">
                      {t("pvOrders.drawer.summaryItems", {
                        count: row.item_count,
                        qty: row.quantity_total,
                      })}
                    </span>
                  </td>
                  <td>
                    <span className="pvo-money">{fmt.money(row.total)}</span>
                    {row.has_unpriced_items ? (
                      <span className="pvo-sub">
                        <Chip tone="warning">
                          {t("pvOrders.orders.unpricedBadge")}
                        </Chip>
                      </span>
                    ) : null}
                  </td>
                  <td>
                    <Chip
                      tone={
                        row.fulfillment_method === "PICKUP"
                          ? "primary"
                          : undefined
                      }
                    >
                      {t(key(`pvOrders.method.${row.fulfillment_method}`))}
                    </Chip>
                  </td>
                  <td>
                    {row.pickup_point?.name ?? row.province_name ?? EMPTY_TEXT}
                    <span className="pvo-sub">{row.warehouse.name}</span>
                  </td>
                  <td>
                    {fmt.date(row.requested_date)}
                    <span className="pvo-sub">{row.time_slot}</span>
                  </td>
                  <td>
                    <StatusChip status={row.status} />
                  </td>
                  <td>{fmt.dateTime(row.created_at)}</td>
                  <td className="pin-r">
                    <button
                      type="button"
                      className="pvo-edit"
                      aria-label={t("pvOrders.common.edit")}
                      title={t("pvOrders.common.edit")}
                      onClick={(event) => {
                        event.stopPropagation();
                        setOpenId(row.id);
                      }}
                    >
                      <EditOutlined />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!orders.isLoading && rows.length === 0 ? (
            <p className="pvo-empty">
              {orders.isError
                ? t("pvOrders.common.loadError")
                : t("pvOrders.orders.empty")}
            </p>
          ) : null}
        </div>

        {total > 0 ? (
          <div className="pvo-pagination">
            <UiPagination
              page={page}
              pageSize={pageSize}
              total={total}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
              pageSizeOptions={[...MVP_PAGE_SIZE_OPTIONS]}
              disabled={orders.isFetching}
            />
          </div>
        ) : null}
      </section>

      <PvOrderDrawer orderId={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}
