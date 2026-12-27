/**
 * Chi tiết khách App PV, một trang: số liệu mua hàng, thông tin khách, đơn gần
 * đây. Bấm một đơn thì mở chi tiết đơn (onOpenOrder).
 */
import { UiButton, UiIcon } from "@/shared/ui";
import { ActionIconButton } from "@/shared/components/actions";
import { rowActivationProps } from "@/shared/components/data-display/row-activation";
import { ApiErrorAlert } from "@/shared/components/feedback/ApiErrorAlert";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { useT } from "@/shared/i18n/useT";
import { ScanNotice } from "@/modules/inbound/components/InboundScanParts";
import { usePvCustomer } from "@/modules/pv-orders/hooks/use-pv-orders";
import type {
  PvCustomerDetail,
  PvOrderRow,
} from "@/modules/pv-orders/types/pv-orders.types";
import { PvDetailDrawer } from "./PvDetailDrawer";
import { Field, SectionHeading } from "./PvOrderDrawerSections";
import { StatusChip } from "./pv-orders-ui";
import { key, useFormatters } from "./pv-orders-utils";

export function PvCustomerDrawer({
  customerId,
  onClose,
  onOpenOrder,
}: {
  customerId: string | null;
  onClose: () => void;
  onOpenOrder: (orderId: string) => void;
}) {
  return (
    <PvDetailDrawer openId={customerId} onClose={onClose}>
      {(shownId, titleId) => (
        <CustomerDetail
          key={shownId}
          customerId={shownId}
          titleId={titleId}
          onClose={onClose}
          onOpenOrder={onOpenOrder}
        />
      )}
    </PvDetailDrawer>
  );
}

function CustomerDetail({
  customerId,
  titleId,
  onClose,
  onOpenOrder,
}: {
  customerId: string;
  titleId: string;
  onClose: () => void;
  onOpenOrder: (orderId: string) => void;
}) {
  const t = useT();
  const query = usePvCustomer(customerId);
  const customer = query.data;

  return (
    <div className="hn-inbound-scan-shell">
      <header className="hn-inbound-scan-header hn-pvo-customer-header">
        <h2>
          <span id={titleId}>
            {customer
              ? (customer.full_name ?? customer.zalo_name ?? EMPTY_TEXT)
              : t("pvOrders.customers.colName")}
          </span>
          {customer?.phone ? <small>{customer.phone}</small> : null}
        </h2>
        <div className="hn-inbound-scan-header-actions">
          <ActionIconButton
            kind="close"
            label={t("pvOrders.common.close")}
            onClick={onClose}
          />
        </div>
      </header>
      <div className="hn-inbound-scan-body">
        <div className="hn-inbound-tab-panel">
          {customer ? (
            <>
              {customer.pii_masked ? (
                <ScanNotice tone="warning">
                  {t("pvOrders.common.piiMasked")}
                </ScanNotice>
              ) : null}
              <CustomerSummary customer={customer} />
              <CustomerInfo customer={customer} />
              <CustomerOrders customer={customer} onOpenOrder={onOpenOrder} />
            </>
          ) : query.isError ? (
            <ApiErrorAlert
              error={query.error}
              title={t("pvOrders.common.loadError")}
              hideDetails
              onRetry={() => query.refetch()}
            />
          ) : (
            <div role="status">{t("pvOrders.customers.loadingDetail")}</div>
          )}
        </div>
      </div>
      <footer className="hn-inbound-scan-footer">
        <UiButton appearance="outlined" onClick={onClose}>
          {t("pvOrders.common.close")}
        </UiButton>
      </footer>
    </div>
  );
}

/** Đơn hủy không tính vào số đơn và tổng giá trị (khớp refreshCustomerStats ở BE). */
const activeOrders = (orders: PvOrderRow[]) =>
  orders.filter((order) => order.status !== "CANCELLED");

function CustomerSummary({ customer }: { customer: PvCustomerDetail }) {
  const t = useT();
  const fmt = useFormatters();
  const active = activeOrders(customer.orders);
  const open = active.filter((order) => order.status !== "DONE").length;
  const unpriced = active.filter((order) => order.has_unpriced_items).length;
  return (
    <section className="hn-inbound-section">
      <dl className="hn-pvo-stats">
        <div>
          <dt>{t("pvOrders.customers.colOrders")}</dt>
          <dd>{fmt.number(customer.orders_count)}</dd>
        </div>
        <div>
          <dt>{t("pvOrders.customers.openOrders")}</dt>
          <dd>{fmt.number(open)}</dd>
        </div>
        <div>
          <dt>{t("pvOrders.customers.colValue")}</dt>
          <dd>{fmt.money(customer.total_value)}</dd>
        </div>
        <div>
          <dt>{t("pvOrders.customers.colLastOrder")}</dt>
          <dd>{fmt.dateTime(customer.last_order_at)}</dd>
        </div>
      </dl>
      {unpriced > 0 ? (
        <p className="hn-pvo-stats-note">
          <UiIcon name="exclamation" size="sm" />
          {t("pvOrders.customers.unpricedValue", { count: unpriced })}
        </p>
      ) : null}
    </section>
  );
}

function CustomerInfo({ customer }: { customer: PvCustomerDetail }) {
  const t = useT();
  const fmt = useFormatters();
  return (
    <section className="hn-inbound-section">
      <SectionHeading>{t("pvOrders.customers.info")}</SectionHeading>
      <div className="hn-inbound-info-panel">
        <dl className="hn-inbound-info-grid hn-pvo-customer-grid">
          <Field label={t("pvOrders.drawer.phone")}>
            <strong>{customer.phone || EMPTY_TEXT}</strong>
          </Field>
          <Field label={t("pvOrders.drawer.zalo")}>{customer.zalo_name}</Field>
          <Field label={t("pvOrders.customers.colProvince")}>
            {customer.province_name}
          </Field>
          <Field label={t("pvOrders.customers.since")}>
            {fmt.date(customer.created_at)}
          </Field>
        </dl>
      </div>
    </section>
  );
}

function CustomerOrders({
  customer,
  onOpenOrder,
}: {
  customer: PvCustomerDetail;
  onOpenOrder: (orderId: string) => void;
}) {
  const t = useT();
  const fmt = useFormatters();
  const { orders } = customer;
  // BE chỉ trả 20 đơn gần nhất và chỉ trong các kho người dùng được xem.
  const partial = activeOrders(orders).length < customer.orders_count;
  return (
    <section className="hn-inbound-section">
      <SectionHeading
        count={orders.length}
        aside={
          partial && orders.length > 0
            ? t("pvOrders.customers.ordersPartial")
            : undefined
        }
      >
        {t("pvOrders.customers.recentOrders")}
      </SectionHeading>
      {orders.length === 0 ? (
        <p className="hn-pvo-no-orders">{t("pvOrders.customers.noOrders")}</p>
      ) : (
        <div className="hn-pvo-lines hn-pvo-customer-orders">
          <table data-testid="pvo-customer-orders">
            <thead>
              <tr>
                <th>{t("pvOrders.orders.colCode")}</th>
                <th>{t("pvOrders.orders.colStatus")}</th>
                <th>{t("pvOrders.orders.colItems")}</th>
                <th>{t("pvOrders.orders.colReceive")}</th>
                <th className="is-num">{t("pvOrders.orders.colTotal")}</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr
                  key={order.id}
                  {...rowActivationProps(() => onOpenOrder(order.id))}
                >
                  <td className="hn-pvo-corder-code">
                    <button type="button" onClick={() => onOpenOrder(order.id)}>
                      {order.code}
                    </button>
                    <span className="hn-pvo-sub">
                      {fmt.dateTime(order.created_at)}
                    </span>
                  </td>
                  <td className="hn-pvo-corder-status">
                    <StatusChip status={order.status} />
                  </td>
                  <td className="hn-pvo-corder-items">
                    {order.first_item_name ?? EMPTY_TEXT}
                    {order.item_count > 1 ? (
                      <span className="hn-pvo-sub">
                        {t("pvOrders.customers.moreItems", {
                          more: order.item_count - 1,
                        })}
                      </span>
                    ) : null}
                  </td>
                  <td className="hn-pvo-corder-place">
                    {order.pickup_point?.name ??
                      t(key(`pvOrders.method.${order.fulfillment_method}`))}
                  </td>
                  <td className="is-num hn-pvo-corder-total">
                    <strong>{fmt.money(order.total)}</strong>
                    {order.has_unpriced_items ? (
                      <span className="hn-pvo-unpriced">
                        {t("pvOrders.orders.unpricedBadge")}
                      </span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
