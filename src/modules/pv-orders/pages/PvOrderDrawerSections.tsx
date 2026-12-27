/** Các phần nội dung của drawer chi tiết đơn App PV (PvOrderDrawer). */
import type { ReactNode } from "react";
import { UiButton, UiIcon, UiPriceField } from "@/shared/ui";
import {
  CheckOutlined,
  CloseCircleOutlined,
  TagOutlined,
  EditOutlined,
  FileTextOutlined,
} from "@/shared/components/icons";
import { useT } from "@/shared/i18n/useT";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { checkNumber } from "@/shared/validation/number-rules";
import type {
  PvOrderDetail,
  PvOrderEvent,
  PvOrderItem,
} from "@/modules/pv-orders/types/pv-orders.types";
import {
  FLOW_STEPS,
  QUOTE_PRICE_RULE,
  key,
  useFormatters,
} from "./pv-orders-utils";

export function SectionHeading({
  children,
  count,
  aside,
}: {
  children: ReactNode;
  count?: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <div className="hn-inbound-section-heading">
      <h2>{children}</h2>
      {count !== undefined ? (
        <span className="hn-inbound-count">{count}</span>
      ) : null}
      {aside ? <span className="hn-pvo-heading-aside">{aside}</span> : null}
    </div>
  );
}

export function Field({
  label,
  wide = false,
  children,
}: {
  label: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`hn-inbound-field${wide ? " is-wide" : ""}`}>
      <dt>{label}</dt>
      <dd>{children || EMPTY_TEXT}</dd>
    </div>
  );
}

/** Tiến trình ngang. `current` = -1 thì không đánh dấu bước nào (đơn hủy, yêu cầu đóng). */
export function StepBar({
  steps,
  current,
  ariaLabel,
}: {
  steps: { key: string; label: string }[];
  current: number;
  ariaLabel: string;
}) {
  return (
    <ol className="hn-pvo-steps" aria-label={ariaLabel}>
      {steps.map((step, index) => {
        // Bước cuối là đích: đứng ở đó nghĩa là đã xong hết.
        const done = index < current || current === steps.length - 1;
        const active = !done && index === current;
        return (
          <li
            key={step.key}
            data-state={done ? "done" : active ? "current" : "todo"}
            aria-current={active ? "step" : undefined}
          >
            <span className="hn-pvo-steps__dot">
              {done ? <UiIcon name="check" size="sm" /> : index + 1}
            </span>
            <span className="hn-pvo-steps__label">{step.label}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function OrderSteps({ order }: { order: PvOrderDetail }) {
  const t = useT();
  const steps = FLOW_STEPS[order.fulfillment_method];
  return (
    <StepBar
      ariaLabel={t("pvOrders.drawer.stepsAria")}
      steps={steps.map((step) => ({
        key: step,
        label: t(key(`pvOrders.status.${step}`)),
      }))}
      current={steps.indexOf(order.status)}
    />
  );
}

export function OrderTasks({
  order,
  tasks,
  done,
  disabled,
  onToggle,
  quoteTask,
  onQuote,
}: {
  order: PvOrderDetail;
  tasks: string[];
  done: string[];
  disabled: boolean;
  onToggle: (task: string) => void;
  /** Việc tự hoàn thành theo dữ liệu giá, kèm nút mở tab nhập giá. */
  quoteTask: string;
  onQuote: () => void;
}) {
  const t = useT();
  if (tasks.length === 0) return null;
  const steps = FLOW_STEPS[order.fulfillment_method];
  return (
    <section className="hn-inbound-section hn-pvo-tasks">
      <SectionHeading count={`${done.length}/${tasks.length}`}>
        {t("pvOrders.task.heading", {
          step: steps.indexOf(order.status) + 1,
          total: steps.length,
        })}
      </SectionHeading>
      {tasks.map((task) => {
        const auto = task === quoteTask;
        return (
          <div key={task} className="hn-pvo-tasks__row">
            <label>
              <input
                type="checkbox"
                checked={done.includes(task)}
                disabled={disabled || auto}
                onChange={() => onToggle(task)}
              />
              {t(key(`pvOrders.task.${task}`))}
            </label>
            {auto && !disabled ? (
              <button type="button" onClick={onQuote}>
                {t(
                  done.includes(task)
                    ? "pvOrders.drawer.reviewPrices"
                    : "pvOrders.drawer.enterPrices",
                )}
              </button>
            ) : null}
          </div>
        );
      })}
    </section>
  );
}

export function OrderReceiving({ order }: { order: PvOrderDetail }) {
  const t = useT();
  const fmt = useFormatters();
  const store = order.pickup_point_detail;
  return (
    <section className="hn-inbound-section">
      <SectionHeading>{t("pvOrders.drawer.receiving")}</SectionHeading>
      <div className="hn-inbound-info-panel">
        <dl className="hn-inbound-info-grid">
          <Field label={t("pvOrders.drawer.name")}>
            <strong>{order.customer_name || EMPTY_TEXT}</strong>
          </Field>
          <Field label={t("pvOrders.drawer.phone")}>
            <strong>{order.phone || EMPTY_TEXT}</strong>
          </Field>
          <Field label={t("pvOrders.drawer.zalo")}>{order.zalo_name}</Field>
          {order.fulfillment_method === "PICKUP" ? (
            <Field label={t("pvOrders.drawer.store")} wide>
              {store ? (
                <>
                  {store.name}
                  <span className="hn-pvo-field-sub">{store.address}</span>
                  <span className="hn-pvo-field-sub">
                    {t("pvOrders.drawer.storeHours", {
                      open: store.open_time,
                      close: store.close_time,
                    })}
                  </span>
                </>
              ) : (
                order.pickup_point?.name
              )}
            </Field>
          ) : (
            <Field label={t("pvOrders.drawer.address")} wide>
              {[order.address, order.district_name, order.province_name]
                .filter(Boolean)
                .join(", ")}
            </Field>
          )}
          <Field label={t("pvOrders.orders.colMethod")}>
            {t(key(`pvOrders.method.${order.fulfillment_method}`))}
          </Field>
          <Field label={t("pvOrders.drawer.requested")}>
            {[fmt.date(order.requested_date), order.time_slot]
              .filter(Boolean)
              .join(" · ")}
          </Field>
          <Field label={t("pvOrders.drawer.warehouse")}>
            {order.warehouse.name}
          </Field>
          <Field label={t("pvOrders.drawer.customerOrders")}>
            {fmt.number(order.customer?.orders_count ?? 0)}
          </Field>
        </dl>
        <div className="hn-inbound-note">
          <span>{t("pvOrders.drawer.customerNote")}</span>
          <div className="hn-inbound-note__body hn-pvo-customer-note">
            {order.customer_note || EMPTY_TEXT}
          </div>
        </div>
      </div>
    </section>
  );
}

export function OrderNotes({
  notes,
  draft,
  canAdd,
  saving,
  onDraftChange,
  onSubmit,
}: {
  notes: PvOrderEvent[];
  draft: string;
  canAdd: boolean;
  saving: boolean;
  onDraftChange: (value: string) => void;
  onSubmit: () => void;
}) {
  const t = useT();
  const fmt = useFormatters();
  return (
    <section className="hn-inbound-section">
      <SectionHeading count={notes.length}>
        {t("pvOrders.drawer.notes")}
      </SectionHeading>
      {notes.length > 0 ? (
        <ul className="hn-pvo-notes">
          {notes.map((event) => (
            <li key={event.id}>
              {event.note}
              <span className="hn-pvo-field-sub">
                {event.actor_name ?? t("pvOrders.drawer.system")}
                {" · "}
                <time>{fmt.dateTime(event.created_at)}</time>
              </span>
            </li>
          ))}
        </ul>
      ) : !canAdd ? (
        <p className="hn-inbound-history-empty">
          {t("pvOrders.drawer.noNotes")}
        </p>
      ) : null}
      {canAdd ? (
        <div className="hn-pvo-note-form">
          <textarea
            value={draft}
            maxLength={1000}
            placeholder={t("pvOrders.drawer.notePlaceholder")}
            aria-label={t("pvOrders.drawer.notes")}
            onChange={(event) => onDraftChange(event.target.value)}
          />
          <UiButton
            appearance="outlined"
            onClick={onSubmit}
            disabled={!draft.trim() || saving}
          >
            {t("pvOrders.drawer.addNote")}
          </UiButton>
        </div>
      ) : null}
    </section>
  );
}

export function OrderItems({
  order,
  canQuote,
  drafts,
  saving,
  onDraftChange,
  onSubmit,
}: {
  order: PvOrderDetail;
  canQuote: boolean;
  drafts: Record<string, string>;
  saving: boolean;
  onDraftChange: (itemId: string, value: string) => void;
  onSubmit: () => void;
}) {
  const t = useT();
  const fmt = useFormatters();
  const unpriced = order.items.filter((item) => item.unit_price === null);
  const quotable = canQuote
    ? order.items.filter((item) => item.price_quotable)
    : [];
  const draftOf = (item: PvOrderItem) =>
    drafts[item.id] ??
    (item.unit_price === null ? "" : String(item.unit_price));
  const errorOf = (item: PvOrderItem) => {
    const check = checkNumber(draftOf(item), QUOTE_PRICE_RULE);
    if (!check.ok) return check.message;
    // Giá đã lưu thì sửa được chứ không bỏ trống được.
    return check.value === null && item.unit_price !== null
      ? t("shared.validation.numberRequired")
      : undefined;
  };
  const changed = quotable.some(
    (item) => draftOf(item) !== "" && Number(draftOf(item)) !== item.unit_price,
  );
  const invalid = quotable.some((item) => errorOf(item));
  const labels = {
    qty: t("pvOrders.drawer.colQty"),
    price: t("pvOrders.drawer.colPrice"),
    total: t("pvOrders.drawer.colLineTotal"),
  };
  const price = (value: number | null) =>
    value === null ? (
      <span className="hn-pvo-no-price">{fmt.money(value)}</span>
    ) : (
      fmt.money(value)
    );
  return (
    <section className="hn-inbound-section">
      <SectionHeading
        aside={t("pvOrders.drawer.summaryItems", {
          count: order.item_count,
          qty: order.quantity_total,
        })}
      >
        {t("pvOrders.drawer.products")}
      </SectionHeading>
      <form
        className="hn-pvo-lines"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (changed && !invalid && !saving) onSubmit();
        }}
      >
        <table data-testid="pvo-order-items">
          <thead>
            <tr>
              <th>#</th>
              <th>{t("pvOrders.drawer.colProduct")}</th>
              <th className="is-num">{labels.qty}</th>
              <th className="is-num">{labels.price}</th>
              <th className="is-num">{labels.total}</th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item) => (
              <tr key={item.id}>
                <td className="hn-pvo-lines__no">{item.line_no}</td>
                <td className="hn-pvo-lines__product">
                  {item.product_name}
                  <span className="hn-pvo-field-sub">{item.sku_code}</span>
                </td>
                <td className="is-num" data-label={labels.qty}>
                  {fmt.number(item.quantity)}
                </td>
                <td className="is-num" data-label={labels.price}>
                  {quotable.includes(item) ? (
                    <UiPriceField
                      className="hn-pvo-price-input"
                      value={draftOf(item)}
                      onChange={(value) => onDraftChange(item.id, value)}
                      rule={QUOTE_PRICE_RULE}
                      disabled={saving}
                      error={Boolean(errorOf(item))}
                      helperText={errorOf(item)}
                      placeholder={t("pvOrders.common.noPrice")}
                      slotProps={{
                        htmlInput: {
                          "aria-label": t("pvOrders.drawer.priceOf", {
                            product: item.product_name,
                          }),
                        },
                      }}
                    />
                  ) : (
                    price(item.unit_price)
                  )}
                </td>
                <td className="is-num" data-label={labels.total}>
                  {price(item.line_total)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {quotable.length > 0 ? (
          <div className="hn-pvo-lines__quote">
            <span>{t("pvOrders.drawer.quoteHint")}</span>
            <UiButton
              type="submit"
              appearance="filled"
              disabled={!changed || invalid || saving}
              loading={saving}
            >
              {t("pvOrders.drawer.savePrices")}
            </UiButton>
          </div>
        ) : null}
        <div className="hn-pvo-lines__foot">
          {unpriced.length > 0 ? (
            <p>
              <UiIcon name="exclamation" size="sm" />
              {t("pvOrders.drawer.unpricedTotal", { count: unpriced.length })}
            </p>
          ) : null}
          <dl>
            <dt>{t("pvOrders.drawer.subtotal")}</dt>
            <dd>{fmt.money(order.subtotal)}</dd>
            <dt>{t("pvOrders.drawer.shipping")}</dt>
            <dd>{fmt.money(order.shipping_fee)}</dd>
            <dt className="is-grand">{t("pvOrders.drawer.total")}</dt>
            <dd className="is-grand">{fmt.money(order.total)}</dd>
          </dl>
        </div>
      </form>
    </section>
  );
}

const EVENT_MARKERS: Record<
  PvOrderEvent["type"],
  { icon: ReactNode; tone?: string }
> = {
  CREATED: { icon: <FileTextOutlined /> },
  STATUS: { icon: <CheckOutlined /> },
  NOTE: { icon: <EditOutlined /> },
  PRICE: { icon: <TagOutlined /> },
  CANCELLED: { icon: <CloseCircleOutlined />, tone: "is-cancelled" },
};

/** Lịch sử mới nhất ở trên (BE trả theo thứ tự cũ → mới). */
export function OrderHistory({ events }: { events: PvOrderEvent[] }) {
  const t = useT();
  const fmt = useFormatters();
  const titleOf = (event: PvOrderEvent) => {
    if (event.type === "CREATED") return t("pvOrders.drawer.evCreated");
    if (event.type === "CANCELLED") return t("pvOrders.drawer.evCancelled");
    if (event.type === "NOTE") return t("pvOrders.drawer.evNote");
    if (event.type === "PRICE") return t("pvOrders.drawer.evPrice");
    return t("pvOrders.drawer.evStatus", {
      status: event.to_status
        ? t(key(`pvOrders.status.${event.to_status}`))
        : "",
    });
  };
  return (
    <section className="hn-inbound-section">
      <SectionHeading count={events.length}>
        {t("pvOrders.drawer.history")}
      </SectionHeading>
      <ol className="hn-inbound-history">
        {[...events].reverse().map((event) => {
          const marker = EVENT_MARKERS[event.type];
          return (
            <li key={event.id}>
              <span
                aria-hidden="true"
                className={`hn-inbound-history__marker ${marker.tone ?? ""}`}
              >
                {marker.icon}
              </span>
              <div className="hn-inbound-history__entry">
                <div className="hn-inbound-history__title">
                  <strong>{titleOf(event)}</strong>
                </div>
                {event.note ? (
                  <p className="hn-inbound-history-note">{event.note}</p>
                ) : null}
                <span className="hn-pvo-field-sub">
                  {event.actor_name ?? t("pvOrders.drawer.system")}
                  {" · "}
                  <time>{fmt.dateTime(event.created_at)}</time>
                </span>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
