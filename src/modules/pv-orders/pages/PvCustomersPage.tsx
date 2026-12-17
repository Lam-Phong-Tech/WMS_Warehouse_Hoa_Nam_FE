/**
 * PV-CUS-01 — Khách hàng App PV: gộp theo số điện thoại (BE dùng chỉ mục mù,
 * SĐT lưu mã hóa), kèm đơn gần đây của khách.
 */
import { useState } from "react";
import { UiPagination } from "@/shared/ui";
import { SearchInput } from "@/shared/components";
import { EditOutlined } from "@/shared/components/icons";
import { MVP_PAGE_SIZE_OPTIONS } from "@/shared/components/mvp/mvp-pagination";
import { useT } from "@/shared/i18n/useT";
import { EMPTY_TEXT } from "@/shared/constants/display";
import {
  usePvCustomer,
  usePvCustomers,
} from "@/modules/pv-orders/hooks/use-pv-orders";
import { PvOrderDrawer } from "./PvOrderDrawer";
import { PvDrawer, StatusChip } from "./pv-orders-ui";
import { useDebounced, useFormatters } from "./pv-orders-utils";
import "./pv-orders.css";

export function PvCustomersPage() {
  const t = useT();
  const fmt = useFormatters();
  const [search, setSearch] = useState("");
  const q = useDebounced(search.trim());
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(MVP_PAGE_SIZE_OPTIONS[0]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);
  const customers = usePvCustomers({ q, page, per_page: pageSize });
  const detail = usePvCustomer(openId);
  const rows = customers.data?.data ?? [];
  const total = customers.data?.meta.total ?? 0;
  const customer = detail.data;

  return (
    <div className="pvo-page" data-testid="pv-customers-page">
      <header className="pvo-heading">
        <div>
          <h1>{t("pvOrders.customers.title")}</h1>
          <p>{t("pvOrders.customers.subtitle")}</p>
        </div>
      </header>

      <section className="pvo-kpis">
        <div className="pvo-kpi">
          <strong>{fmt.number(total)}</strong>
          <span>{t("pvOrders.customers.kpiCustomers")}</span>
        </div>
      </section>

      <section className="pvo-panel">
        <div
          className="pvo-filters"
          style={{ gridTemplateColumns: "minmax(220px, 420px)" }}
        >
          <SearchInput
            width="100%"
            value={search}
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
            placeholder={t("pvOrders.customers.searchPlaceholder")}
          />
        </div>
        <div className="pvo-table-wrap" aria-busy={customers.isFetching}>
          <table className="pvo-table" style={{ minWidth: 1100 }}>
            <colgroup>
              <col style={{ width: 56 }} />
              <col style={{ width: 170 }} />
              <col style={{ width: 210 }} />
              <col style={{ width: 160 }} />
              <col style={{ width: 120 }} />
              <col style={{ width: 160 }} />
              <col style={{ width: 170 }} />
              <col style={{ width: 72 }} />
            </colgroup>
            <thead>
              <tr>
                <th className="pin-l1">{t("pvOrders.common.rowNumber")}</th>
                <th className="pin-l2">{t("pvOrders.customers.colPhone")}</th>
                <th className="pin-l3">{t("pvOrders.customers.colName")}</th>
                <th>{t("pvOrders.customers.colProvince")}</th>
                <th>{t("pvOrders.customers.colOrders")}</th>
                <th>{t("pvOrders.customers.colValue")}</th>
                <th>{t("pvOrders.customers.colLastOrder")}</th>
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
                    <span className="pvo-code">{row.phone ?? EMPTY_TEXT}</span>
                  </td>
                  <td className="pin-l3">
                    {row.full_name ?? EMPTY_TEXT}
                    {row.zalo_name ? (
                      <span className="pvo-sub">{row.zalo_name}</span>
                    ) : null}
                  </td>
                  <td>{row.province_name ?? EMPTY_TEXT}</td>
                  <td>{fmt.number(row.orders_count)}</td>
                  <td className="pvo-money">{fmt.money(row.total_value)}</td>
                  <td>{fmt.dateTime(row.last_order_at)}</td>
                  <td className="pin-r">
                    <button
                      type="button"
                      className="pvo-edit"
                      aria-label={t("pvOrders.common.edit")}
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
          {!customers.isLoading && rows.length === 0 ? (
            <p className="pvo-empty">
              {customers.isError
                ? t("pvOrders.common.loadError")
                : t("pvOrders.customers.empty")}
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
            />
          </div>
        ) : null}
      </section>

      <PvDrawer
        open={openId !== null}
        onClose={() => setOpenId(null)}
        ariaLabel={t("pvOrders.customers.title")}
        title={customer?.full_name ?? EMPTY_TEXT}
        meta={customer ? <span>{customer.phone}</span> : null}
      >
        {customer ? (
          <>
            {customer.pii_masked ? (
              <p className="pvo-note">{t("pvOrders.common.piiMasked")}</p>
            ) : null}
            <dl className="pvo-kv" style={{ marginBottom: 16 }}>
              <div>
                <dt>{t("pvOrders.drawer.zalo")}</dt>
                <dd>{customer.zalo_name ?? EMPTY_TEXT}</dd>
              </div>
              <div>
                <dt>{t("pvOrders.customers.colProvince")}</dt>
                <dd>{customer.province_name ?? EMPTY_TEXT}</dd>
              </div>
              <div>
                <dt>{t("pvOrders.customers.colOrders")}</dt>
                <dd>{fmt.number(customer.orders_count)}</dd>
              </div>
              <div>
                <dt>{t("pvOrders.customers.colValue")}</dt>
                <dd>{fmt.money(customer.total_value)}</dd>
              </div>
            </dl>
            <h3 className="pvo-section-title">
              {t("pvOrders.customers.recentOrders")}
            </h3>
            {customer.orders.length === 0 ? (
              <p className="pvo-hint">{t("pvOrders.customers.noOrders")}</p>
            ) : (
              <table className="pvo-lines">
                <tbody>
                  {customer.orders.map((order) => (
                    <tr
                      key={order.id}
                      style={{ cursor: "pointer" }}
                      onClick={() => setOrderId(order.id)}
                    >
                      <td>
                        <span className="pvo-code">{order.code}</span>
                        <span className="pvo-sub">
                          {fmt.dateTime(order.created_at)}
                        </span>
                      </td>
                      <td>{order.first_item_name}</td>
                      <td className="num">{fmt.money(order.total)}</td>
                      <td>
                        <StatusChip status={order.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        ) : (
          <p className="pvo-empty">
            {detail.isError
              ? t("pvOrders.common.loadError")
              : t("pvOrders.common.empty")}
          </p>
        )}
      </PvDrawer>
      <PvOrderDrawer orderId={orderId} onClose={() => setOrderId(null)} />
    </div>
  );
}
