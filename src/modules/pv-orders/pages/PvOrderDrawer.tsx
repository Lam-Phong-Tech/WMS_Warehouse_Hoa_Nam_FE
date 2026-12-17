/**
 * Chi tiết đơn App PV — phương án D đã chốt: timeline các bước bên trái, khối
 * "Việc cần làm" (đánh dấu đủ mới mở nút chuyển bước), các phần thu gọn
 * Sản phẩm / Người nhận / Giao-nhận / Ghi chú nội bộ / Lịch sử.
 */
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { UiButton, UiDialog, UiSelect, UiTextField } from "@/shared/ui";
import { ActionButton } from "@/shared/components/actions";
import { useT } from "@/shared/i18n/useT";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { getMutationErrorMessage } from "@/shared/api/api-error";
import {
  useAddPvOrderNote,
  useCancelPvOrder,
  usePvOrder,
  useTransitionPvOrder,
} from "@/modules/pv-orders/hooks/use-pv-orders";
import type {
  PvCancelReason,
  PvOrderDetail,
} from "@/modules/pv-orders/types/pv-orders.types";
import { PvDrawer, StatusChip, Chip } from "./pv-orders-ui";
import {
  FLOW_STEPS,
  isStale,
  key,
  useFormatters,
  usePvOrderPermissions,
} from "./pv-orders-utils";

const CANCEL_REASONS: PvCancelReason[] = [
  "CUSTOMER_REQUEST",
  "OUT_OF_STOCK",
  "CANNOT_CONTACT",
  "WRONG_INFO",
  "DUPLICATE",
  "OTHER",
];

/** Việc cần làm ở mỗi bước (đơn đang ở trạng thái X, cần làm gì để sang bước sau). */
function tasksFor(order: PvOrderDetail): string[] {
  switch (order.status) {
    case "NEW":
      return [
        "callCustomer",
        "checkStock",
        ...(order.has_unpriced_items ? ["quotePrice"] : []),
      ];
    case "CONFIRMED":
      return ["pickItems", "checkQuality"];
    case "PREPARING":
      return order.fulfillment_method === "PICKUP"
        ? ["packOrder", "notifyCustomer"]
        : ["packOrder", "handOver"];
    case "SHIPPING":
      return ["confirmDelivered", "collectPayment"];
    case "READY":
      return ["customerPicked", "collectPayment"];
    default:
      return [];
  }
}

export function PvOrderDrawer({
  orderId,
  onClose,
}: {
  orderId: string | null;
  onClose: () => void;
}) {
  const t = useT();
  const fmt = useFormatters();
  const perms = usePvOrderPermissions();
  const query = usePvOrder(orderId);
  const order = query.data;
  const transition = useTransitionPvOrder();
  const cancel = useCancelPvOrder();
  const addNote = useAddPvOrderNote();
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [note, setNote] = useState("");
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState<PvCancelReason | "">("");
  const [cancelNote, setCancelNote] = useState("");

  // Mỗi khi đơn đổi bước thì danh sách việc làm lại từ đầu.
  useEffect(() => {
    setChecked({});
  }, [order?.id, order?.status]);

  const tasks = order ? tasksFor(order) : [];
  const allChecked = tasks.length > 0 && tasks.every((task) => checked[task]);
  const steps = order ? FLOW_STEPS[order.fulfillment_method] : [];
  const currentIndex = order ? steps.indexOf(order.status) : -1;

  const onError = (error: unknown) => {
    if (isStale(error)) {
      toast.error(t("pvOrders.common.stale"));
      void query.refetch();
      return;
    }
    toast.error(getMutationErrorMessage(error));
  };

  const goNext = () => {
    if (!order?.next_status) return;
    const next = order.next_status;
    transition.mutate(
      { id: order.id, version: order.version, toStatus: next },
      {
        onSuccess: () =>
          toast.success(
            t("pvOrders.drawer.moved", {
              status: t(key(`pvOrders.status.${next}`)),
            }),
          ),
        onError,
      },
    );
  };

  const submitCancel = () => {
    if (!order || !cancelReason) return;
    cancel.mutate(
      {
        id: order.id,
        version: order.version,
        reason: cancelReason,
        note: cancelNote.trim() || undefined,
      },
      {
        onSuccess: () => {
          toast.success(t("pvOrders.drawer.cancelled"));
          setCancelOpen(false);
          setCancelReason("");
          setCancelNote("");
        },
        onError,
      },
    );
  };

  const submitNote = () => {
    if (!order || !note.trim()) return;
    addNote.mutate(
      { id: order.id, note: note.trim() },
      {
        onSuccess: () => {
          toast.success(t("pvOrders.drawer.noteAdded"));
          setNote("");
        },
        onError,
      },
    );
  };

  const notes = useMemo(
    () => (order?.events ?? []).filter((event) => event.type === "NOTE"),
    [order?.events],
  );

  const eventText = (event: PvOrderDetail["events"][number]) => {
    if (event.type === "CREATED") return t("pvOrders.drawer.evCreated");
    if (event.type === "CANCELLED") return t("pvOrders.drawer.evCancelled");
    if (event.type === "NOTE") return t("pvOrders.drawer.evNote");
    return t("pvOrders.drawer.evStatus", {
      status: event.to_status
        ? t(key(`pvOrders.status.${event.to_status}`))
        : "",
    });
  };

  const busy = transition.isPending || cancel.isPending;

  return (
    <>
      <PvDrawer
        open={orderId !== null}
        onClose={onClose}
        dmode
        ariaLabel={t("pvOrders.drawer.title", { code: order?.code ?? "" })}
        title={t("pvOrders.drawer.title", { code: order?.code ?? "" })}
        meta={
          order ? (
            <>
              <StatusChip status={order.status} />
              <Chip>
                {t(key(`pvOrders.method.${order.fulfillment_method}`))}
              </Chip>
              <span>{fmt.dateTime(order.created_at)}</span>
            </>
          ) : null
        }
        footer={
          order ? (
            <>
              {perms.canCancel && order.cancellable ? (
                <UiButton
                  appearance="outlined"
                  color="error"
                  onClick={() => setCancelOpen(true)}
                  disabled={busy}
                >
                  {t("pvOrders.drawer.cancelOrder")}
                </UiButton>
              ) : null}
              <span className="pvo-spacer" />
              <UiButton appearance="outlined" onClick={onClose}>
                {t("pvOrders.common.close")}
              </UiButton>
              {perms.canProcess && order.next_status ? (
                <UiButton
                  appearance="filled"
                  onClick={goNext}
                  disabled={!allChecked || busy}
                  loading={transition.isPending}
                  data-testid="pvo-next"
                >
                  {t(key(`pvOrders.next.${order.next_status}`))}
                </UiButton>
              ) : null}
            </>
          ) : null
        }
      >
        {!order ? (
          <p className="pvo-empty">
            {query.isError
              ? t("pvOrders.common.loadError")
              : t("pvOrders.common.empty")}
          </p>
        ) : (
          <>
            <ol
              className="pvo-steps"
              aria-label={t("pvOrders.drawer.stepsAria")}
            >
              {steps.map((step, index) => {
                const state =
                  order.status === "CANCELLED"
                    ? "cancelled"
                    : index < currentIndex || order.status === "DONE"
                      ? "done"
                      : index === currentIndex
                        ? "current"
                        : "todo";
                return (
                  <li key={step} className="pvo-step" data-state={state}>
                    <span className="pvo-step-dot">{index + 1}</span>
                    <div>
                      <strong>{t(key(`pvOrders.status.${step}`))}</strong>
                      {index === currentIndex && order.status !== "DONE" ? (
                        <span>{fmt.dateTime(order.updated_at)}</span>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>

            <div>
              {order.status === "CANCELLED" ? (
                <p className="pvo-note">
                  {t("pvOrders.drawer.cancelledInfo", {
                    reason: order.cancel_reason
                      ? t(key(`pvOrders.cancelReason.${order.cancel_reason}`))
                      : "",
                  })}
                </p>
              ) : (
                <section className="pvo-task">
                  <h3>
                    {tasks.length > 0
                      ? t("pvOrders.task.heading", {
                          step: Math.max(1, currentIndex + 1),
                          total: steps.length,
                        })
                      : t("pvOrders.task.doneHint")}
                  </h3>
                  {tasks.map((task) => (
                    <label key={task}>
                      <input
                        type="checkbox"
                        checked={Boolean(checked[task])}
                        disabled={!perms.canProcess}
                        onChange={(event) =>
                          setChecked((current) => ({
                            ...current,
                            [task]: event.target.checked,
                          }))
                        }
                      />
                      {t(key(`pvOrders.task.${task}`))}
                    </label>
                  ))}
                  {tasks.length > 0 ? <p>{t("pvOrders.task.hint")}</p> : null}
                </section>
              )}

              {order.has_unpriced_items ? (
                <p className="pvo-note">
                  {t("pvOrders.drawer.unpricedWarning")}
                </p>
              ) : null}
              {order.pii_masked ? (
                <p className="pvo-note">{t("pvOrders.common.piiMasked")}</p>
              ) : null}

              <details className="pvo-acc" open>
                <summary>
                  {t("pvOrders.drawer.products")}
                  <span>
                    {t("pvOrders.drawer.summaryItems", {
                      count: order.item_count,
                      qty: order.quantity_total,
                    })}
                  </span>
                </summary>
                <div className="pvo-acc-body">
                  <table className="pvo-lines">
                    <thead>
                      <tr>
                        <th>{t("pvOrders.drawer.colProduct")}</th>
                        <th className="num">{t("pvOrders.drawer.colQty")}</th>
                        <th className="num">{t("pvOrders.drawer.colPrice")}</th>
                        <th className="num">
                          {t("pvOrders.drawer.colLineTotal")}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {order.items.map((item) => (
                        <tr key={item.id}>
                          <td>
                            {item.product_name}
                            <span className="pvo-sub">{item.sku_code}</span>
                          </td>
                          <td className="num">{item.quantity}</td>
                          <td className="num">{fmt.money(item.unit_price)}</td>
                          <td className="num">{fmt.money(item.line_total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="pvo-totals">
                    <span>{t("pvOrders.drawer.subtotal")}</span>
                    <span>{fmt.money(order.subtotal)}</span>
                    <span>{t("pvOrders.drawer.shipping")}</span>
                    <span>{fmt.money(order.shipping_fee)}</span>
                    <span className="grand">{t("pvOrders.drawer.total")}</span>
                    <span className="grand">{fmt.money(order.total)}</span>
                  </div>
                </div>
              </details>

              <details className="pvo-acc">
                <summary>
                  {t("pvOrders.drawer.receiver")}
                  <span>{order.customer_name}</span>
                </summary>
                <div className="pvo-acc-body">
                  <dl className="pvo-kv">
                    <div>
                      <dt>{t("pvOrders.drawer.name")}</dt>
                      <dd>{order.customer_name}</dd>
                    </div>
                    <div>
                      <dt>{t("pvOrders.drawer.phone")}</dt>
                      <dd>{order.phone}</dd>
                    </div>
                    <div>
                      <dt>{t("pvOrders.drawer.zalo")}</dt>
                      <dd>{order.zalo_name ?? EMPTY_TEXT}</dd>
                    </div>
                    <div>
                      <dt>{t("pvOrders.drawer.customerOrders")}</dt>
                      <dd>{order.customer?.orders_count ?? 0}</dd>
                    </div>
                  </dl>
                </div>
              </details>

              <details className="pvo-acc">
                <summary>
                  {t("pvOrders.drawer.fulfillment")}
                  <span>
                    {fmt.date(order.requested_date)} · {order.time_slot}
                  </span>
                </summary>
                <div className="pvo-acc-body">
                  <dl className="pvo-kv">
                    {order.fulfillment_method === "PICKUP" ? (
                      <div>
                        <dt>{t("pvOrders.drawer.store")}</dt>
                        <dd>
                          {order.pickup_point_detail?.name}
                          <span className="pvo-sub">
                            {order.pickup_point_detail?.address}
                          </span>
                          {order.pickup_point_detail ? (
                            <span className="pvo-sub">
                              {t("pvOrders.drawer.storeHours", {
                                open: order.pickup_point_detail.open_time,
                                close: order.pickup_point_detail.close_time,
                              })}
                            </span>
                          ) : null}
                        </dd>
                      </div>
                    ) : (
                      <>
                        <div>
                          <dt>{t("pvOrders.drawer.address")}</dt>
                          <dd>{order.address ?? EMPTY_TEXT}</dd>
                        </div>
                        <div>
                          <dt>{t("pvOrders.drawer.area")}</dt>
                          <dd>
                            {[order.district_name, order.province_name]
                              .filter(Boolean)
                              .join(", ") || EMPTY_TEXT}
                          </dd>
                        </div>
                      </>
                    )}
                    <div>
                      <dt>{t("pvOrders.drawer.requested")}</dt>
                      <dd>
                        {fmt.date(order.requested_date)} · {order.time_slot}
                      </dd>
                    </div>
                    <div>
                      <dt>{t("pvOrders.drawer.warehouse")}</dt>
                      <dd>{order.warehouse.name ?? EMPTY_TEXT}</dd>
                    </div>
                    <div>
                      <dt>{t("pvOrders.drawer.customerNote")}</dt>
                      <dd>{order.customer_note ?? EMPTY_TEXT}</dd>
                    </div>
                  </dl>
                </div>
              </details>

              <details className="pvo-acc">
                <summary>
                  {t("pvOrders.drawer.notes")}
                  <span>{notes.length}</span>
                </summary>
                <div className="pvo-acc-body">
                  {notes.length === 0 ? (
                    <p className="pvo-hint">{t("pvOrders.drawer.noNotes")}</p>
                  ) : (
                    <ul className="pvo-events">
                      {notes.map((event) => (
                        <li key={event.id}>
                          {event.note}
                          <span className="pvo-sub">
                            {event.actor_name ?? t("pvOrders.drawer.system")}
                            {" · "}
                            <time>{fmt.dateTime(event.created_at)}</time>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {perms.canProcess ? (
                    <div className="pvo-note-form">
                      <textarea
                        value={note}
                        maxLength={1000}
                        placeholder={t("pvOrders.drawer.notePlaceholder")}
                        aria-label={t("pvOrders.drawer.notes")}
                        onChange={(event) => setNote(event.target.value)}
                      />
                      <div>
                        <UiButton
                          appearance="outlined"
                          onClick={submitNote}
                          disabled={!note.trim() || addNote.isPending}
                        >
                          {t("pvOrders.drawer.addNote")}
                        </UiButton>
                      </div>
                    </div>
                  ) : null}
                </div>
              </details>

              <details className="pvo-acc">
                <summary>{t("pvOrders.drawer.history")}</summary>
                <div className="pvo-acc-body">
                  <ul className="pvo-events">
                    {order.events.map((event) => (
                      <li key={event.id}>
                        <strong>{eventText(event)}</strong>
                        {event.note && event.type !== "NOTE" ? (
                          <span className="pvo-sub">{event.note}</span>
                        ) : null}
                        <span className="pvo-sub">
                          {event.actor_name ?? t("pvOrders.drawer.system")}
                          {" · "}
                          <time>{fmt.dateTime(event.created_at)}</time>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </details>
            </div>
          </>
        )}
      </PvDrawer>

      <UiDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        className="pvo-dialog"
        maxWidth="xs"
        fullWidth
        title={t("pvOrders.drawer.cancelTitle", { code: order?.code ?? "" })}
        actions={
          <>
            <ActionButton kind="cancel" onClick={() => setCancelOpen(false)}>
              {t("pvOrders.common.close")}
            </ActionButton>
            <UiButton
              appearance="filled"
              color="error"
              onClick={submitCancel}
              disabled={
                !cancelReason ||
                (cancelReason === "OTHER" && !cancelNote.trim()) ||
                cancel.isPending
              }
              loading={cancel.isPending}
            >
              {t("pvOrders.drawer.cancelConfirm")}
            </UiButton>
          </>
        }
      >
        <div className="pvo-form">
          <div className="full">
            <UiSelect
              label={t("pvOrders.drawer.cancelReason")}
              value={cancelReason}
              onChange={(value) => setCancelReason(value as PvCancelReason)}
              fullWidth
              options={CANCEL_REASONS.map((reason) => ({
                value: reason,
                label: t(key(`pvOrders.cancelReason.${reason}`)),
              }))}
            />
          </div>
          <div className="full">
            <UiTextField
              label={t("pvOrders.drawer.cancelNote")}
              value={cancelNote}
              onChange={(event) => setCancelNote(event.target.value)}
              multiline
              minRows={2}
              fullWidth
              required={cancelReason === "OTHER"}
            />
          </div>
        </div>
      </UiDialog>
    </>
  );
}
