/**
 * Chi tiết đơn App PV — khung drawer phiếu nhập/xuất (inbound-scan-drawer.css):
 * tiến trình ngang, ba tab Tổng quan / Sản phẩm / Lịch sử. Khối "Việc cần làm"
 * phải đánh dấu đủ mới mở nút chuyển bước ở chân drawer.
 */
import { useState } from "react";
import { toast } from "sonner";
import {
  UiButton,
  UiDialog,
  UiSelect,
  UiTabPanel,
  UiTabs,
  UiTextField,
} from "@/shared/ui";
import { ActionButton, ActionIconButton } from "@/shared/components/actions";
import { ApiErrorAlert } from "@/shared/components/feedback/ApiErrorAlert";
import { useT } from "@/shared/i18n/useT";
import { getMutationErrorMessage } from "@/shared/api/api-error";
import { checkNumber } from "@/shared/validation/number-rules";
import { ScanNotice } from "@/modules/inbound/components/InboundScanParts";
import {
  useAddPvOrderNote,
  useCancelPvOrder,
  usePvOrder,
  useQuotePvOrderPrices,
  useTransitionPvOrder,
} from "@/modules/pv-orders/hooks/use-pv-orders";
import type {
  PvCancelReason,
  PvOrderDetail,
  PvOrderStatus,
} from "@/modules/pv-orders/types/pv-orders.types";
import { PvDetailDrawer } from "./PvDetailDrawer";
import {
  OrderHistory,
  OrderItems,
  OrderNotes,
  OrderReceiving,
  OrderSteps,
  OrderTasks,
} from "./PvOrderDrawerSections";
import {
  QUOTE_PRICE_RULE,
  STATUS_TONE,
  isStale,
  key,
  useFormatters,
  usePvOrderPermissions,
} from "./pv-orders-utils";
import "./pv-orders.css";

const CANCEL_REASONS: PvCancelReason[] = [
  "CUSTOMER_REQUEST",
  "OUT_OF_STOCK",
  "CANNOT_CONTACT",
  "WRONG_INFO",
  "DUPLICATE",
  "OTHER",
];

/** Tự hoàn thành khi mọi sản phẩm đã có giá, không tích tay. */
const QUOTE_TASK = "quotePrice";

/** Việc cần làm ở mỗi bước (đơn đang ở trạng thái X, cần làm gì để sang bước sau). */
function tasksFor(order: PvOrderDetail): string[] {
  const tasks = stepTasks(order);
  // Còn hiện sau khi đã lưu giá để thấy việc này đã xong.
  const quoting =
    order.status === "NEW" &&
    (order.has_unpriced_items ||
      order.items.some((item) => item.price_quotable));
  return quoting ? [...tasks, QUOTE_TASK] : tasks;
}

function stepTasks(order: PvOrderDetail): string[] {
  switch (order.status) {
    case "NEW":
      return ["callCustomer", "checkStock"];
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

type DrawerTab = "overview" | "items" | "history";

export function PvOrderDrawer({
  orderId,
  onClose,
}: {
  orderId: string | null;
  onClose: () => void;
}) {
  return (
    <PvDetailDrawer openId={orderId} onClose={onClose}>
      {(shownId, titleId) => (
        <OrderDetail
          key={shownId}
          orderId={shownId}
          titleId={titleId}
          onClose={onClose}
        />
      )}
    </PvDetailDrawer>
  );
}

function OrderDetail({
  orderId,
  titleId,
  onClose,
}: {
  orderId: string;
  titleId: string;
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
  const quote = useQuotePvOrderPrices();
  const [tab, setTab] = useState<DrawerTab>("overview");
  // Gắn với bước đang đứng: đơn đổi bước thì danh sách việc làm lại từ đầu.
  const [progress, setProgress] = useState<{
    status: PvOrderStatus | null;
    done: string[];
  }>({ status: null, done: [] });
  const [note, setNote] = useState("");
  // Giá đang gõ theo id dòng hàng; giữ ở đây để đổi tab không mất.
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState<PvCancelReason | "">("");
  const [cancelNote, setCancelNote] = useState("");

  const tasks = order ? tasksFor(order) : [];
  const ticked = progress.status === order?.status ? progress.done : [];
  const doneTasks = tasks.filter((task) =>
    task === QUOTE_TASK ? !order?.has_unpriced_items : ticked.includes(task),
  );
  const allDone =
    tasks.length > 0 && tasks.every((task) => doneTasks.includes(task));

  const toggleTask = (task: string) => {
    if (!order) return;
    setProgress({
      status: order.status,
      done: ticked.includes(task)
        ? ticked.filter((item) => item !== task)
        : [...ticked, task],
    });
  };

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

  const submitPrices = () => {
    if (!order) return;
    const items = order.items.flatMap((item) => {
      const draft = item.price_quotable ? prices[item.id] : undefined;
      const check = checkNumber(draft, QUOTE_PRICE_RULE);
      return check.ok && check.value !== null && check.value !== item.unit_price
        ? [{ id: item.id, unit_price: check.value }]
        : [];
    });
    if (items.length === 0) return;
    quote.mutate(
      { id: order.id, version: order.version, items },
      {
        onSuccess: (saved) => {
          setPrices({});
          toast.success(
            t("pvOrders.drawer.pricesSaved", { total: fmt.money(saved.total) }),
          );
        },
        onError,
      },
    );
  };

  const busy = transition.isPending || cancel.isPending || quote.isPending;
  const title = order
    ? t("pvOrders.drawer.title", { code: order.code })
    : t("pvOrders.orders.title");

  return (
    <>
      <div className="hn-inbound-scan-shell">
        <header className="hn-inbound-scan-header">
          <h2>
            <span id={titleId}>{title}</span>
            {order ? (
              <small>
                {t("pvOrders.drawer.placedAt", {
                  time: fmt.dateTime(order.created_at),
                })}
              </small>
            ) : null}
          </h2>
          <div className="hn-inbound-scan-header-actions">
            {order ? (
              <span
                className="hn-inbound-status hn-pvo-status"
                data-tone={STATUS_TONE[order.status]}
              >
                <i aria-hidden="true" />
                {t(key(`pvOrders.status.${order.status}`))}
              </span>
            ) : null}
            <ActionIconButton
              kind="close"
              label={t("pvOrders.common.close")}
              onClick={onClose}
            />
          </div>
        </header>
        {order ? (
          <>
            <OrderSteps order={order} />
            <div className="hn-inbound-receipt-navigation">
              <UiTabs
                aria-label={t("pvOrders.drawer.tabsAria")}
                value={tab}
                onChange={(next) => setTab(next as DrawerTab)}
                items={[
                  {
                    key: "overview",
                    label: t("pvOrders.drawer.tabOverview"),
                  },
                  {
                    key: "items",
                    label: t("pvOrders.drawer.tabItems", {
                      count: order.item_count,
                    }),
                  },
                  {
                    key: "history",
                    label: t("pvOrders.drawer.tabHistory", {
                      count: order.events.length,
                    }),
                  },
                ]}
              />
            </div>
            {/* key: đổi tab thì vùng cuộn về đầu. */}
            <div key={tab} className="hn-inbound-scan-body">
              <UiTabPanel value={tab} className="hn-inbound-tab-panel">
                {tab === "overview" ? (
                  <>
                    {order.status === "CANCELLED" ? (
                      <ScanNotice tone="error">
                        {t("pvOrders.drawer.cancelledInfo", {
                          reason: order.cancel_reason
                            ? t(
                                key(
                                  `pvOrders.cancelReason.${order.cancel_reason}`,
                                ),
                              )
                            : "",
                        })}
                      </ScanNotice>
                    ) : null}
                    <OrderTasks
                      order={order}
                      tasks={tasks}
                      done={doneTasks}
                      disabled={!perms.canProcess || busy}
                      onToggle={toggleTask}
                      quoteTask={QUOTE_TASK}
                      onQuote={() => setTab("items")}
                    />
                    {order.pii_masked ? (
                      <ScanNotice tone="warning">
                        {t("pvOrders.common.piiMasked")}
                      </ScanNotice>
                    ) : null}
                    <OrderReceiving order={order} />
                    <OrderNotes
                      notes={order.events.filter(
                        (event) => event.type === "NOTE",
                      )}
                      draft={note}
                      canAdd={perms.canProcess}
                      saving={addNote.isPending}
                      onDraftChange={setNote}
                      onSubmit={submitNote}
                    />
                  </>
                ) : tab === "items" ? (
                  <OrderItems
                    order={order}
                    canQuote={perms.canProcess}
                    drafts={prices}
                    saving={quote.isPending}
                    onDraftChange={(id, value) =>
                      setPrices((current) => ({ ...current, [id]: value }))
                    }
                    onSubmit={submitPrices}
                  />
                ) : (
                  <OrderHistory events={order.events} />
                )}
              </UiTabPanel>
            </div>
            <footer className="hn-inbound-scan-footer">
              {perms.canProcess && order.next_status && !allDone ? (
                <span className="hn-inbound-scan-footer__note">
                  {t("pvOrders.task.hint")}
                </span>
              ) : null}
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
              <UiButton appearance="outlined" onClick={onClose}>
                {t("pvOrders.common.close")}
              </UiButton>
              {perms.canProcess && order.next_status ? (
                <UiButton
                  appearance="filled"
                  onClick={goNext}
                  disabled={!allDone || busy}
                  loading={transition.isPending}
                  data-testid="pvo-next"
                >
                  {t(key(`pvOrders.next.${order.next_status}`))}
                </UiButton>
              ) : null}
            </footer>
          </>
        ) : (
          <div className="hn-inbound-scan-body">
            <div className="hn-inbound-tab-panel">
              {query.isError ? (
                <ApiErrorAlert
                  error={query.error}
                  title={t("pvOrders.common.loadError")}
                  hideDetails
                  onRetry={() => query.refetch()}
                />
              ) : (
                <div role="status">{t("pvOrders.orders.loading")}</div>
              )}
            </div>
          </div>
        )}
      </div>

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
