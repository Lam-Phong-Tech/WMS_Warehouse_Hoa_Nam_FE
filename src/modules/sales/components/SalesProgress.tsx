import { formatDateTime } from "@/shared/utils/format-date";
import { usePromotionCopy } from "@/modules/master-data/components/promotion-copy";
import type { SalesInvoice } from "@/modules/sales/services/sales-invoice.service";
import {
  logsByStep,
  logTone,
  timeInLogs,
  type SalesStepKey,
  type SalesStepState,
} from "./sales-progress-steps";

interface Step {
  key: SalesStepKey;
  title: string;
  state: SalesStepState;
  description?: string | null;
  time?: string | null;
}

/** Tab "Tiến trình và nhật ký": các bước của chứng từ, việc đã xảy ra nằm ngay dưới bước của nó. */
export function SalesProgress({ invoice }: { invoice: SalesInvoice }) {
  const copy = usePromotionCopy();
  const { misa, issue } = invoice;
  const wait = copy("Chưa tới bước này", "Not reached yet");
  const cancelled = invoice.status === "CANCELLED";
  const posted = issue?.status === "POSTED" || issue?.status === "SHORT";
  const steps: Step[] = [
    {
      key: "create",
      title: copy("Lập chứng từ", "Voucher created"),
      description: invoice.created_by_name,
      time: invoice.created_at,
      state: "done",
    },
  ];
  if (misa.status)
    steps.push({
      key: "misa",
      title: copy("MISA nhận đề nghị", "MISA accepts the request"),
      description:
        misa.error ||
        (misa.sent_at
          ? misa.pending_sync
            ? copy(
                "Đang chờ cập nhật lại sang MISA",
                "Update to MISA is pending",
              )
            : null
          : wait),
      time: misa.sent_at,
      state: misa.error ? "error" : misa.sent_at ? "done" : "wait",
    });
  if (invoice.with_outward)
    steps.push(
      {
        key: "scan",
        title: copy("Kho quét hàng", "Warehouse scans the goods"),
        description: issue
          ? `${issue.doc_no} · ${copy(
              `đã quét ${issue.scanned_qty}/${issue.ordered_qty}`,
              `scanned ${issue.scanned_qty}/${issue.ordered_qty}`,
            )}`
          : wait,
        state: posted ? "done" : "wait",
      },
      {
        key: "post",
        title: copy("Xác nhận xuất kho", "Goods issue confirmed"),
        description: issue?.shortage_reason
          ? copy(
              `Xuất thiếu: ${issue.shortage_reason}`,
              `Short issue: ${issue.shortage_reason}`,
            )
          : posted
            ? null
            : wait,
        time: issue?.posted_at,
        state: issue?.status === "SHORT" ? "warn" : posted ? "done" : "wait",
      },
    );
  if (misa.status)
    steps.push({
      key: "voucher",
      title: copy("MISA sinh chứng từ", "MISA creates the voucher"),
      description:
        misa.status === "DIFF"
          ? copy(
              "Số lượng trên MISA khác số thực xuất, kế toán cần sửa trên MISA.",
              "Quantity in MISA differs from the issued quantity; correct it in MISA.",
            )
          : misa.refno
            ? copy(`Số ${misa.refno}`, `No. ${misa.refno}`)
            : misa.created_at
              ? null
              : wait,
      time: misa.created_at,
      state:
        misa.status === "DIFF" ? "warn" : misa.created_at ? "done" : "wait",
    });
  if (cancelled)
    steps.push({
      key: "cancel",
      title: copy("Đã hủy", "Cancelled"),
      description: invoice.cancel_reason,
      state: "error",
    });
  // Bước đang tới lượt: chỉ đánh dấu khi không có bước nào lỗi cần xử lý trước.
  const next = steps.find((step) => step.state === "wait");
  if (next && !steps.some((step) => step.state === "error")) next.state = "now";

  /** Việc cần làm kế tiếp. Đã hủy hoặc lệch số thì cảnh báo đầu form đã nói, không nhắc lại. */
  const todo = (): { text: string; state?: SalesStepState } | null => {
    if (cancelled || misa.status === "DIFF" || misa.status === "REMOVED")
      return null;
    if (invoice.status === "DRAFT")
      return {
        text: misa.status
          ? copy(
              "Kiểm tra chứng từ rồi bấm “Lưu và gửi MISA”.",
              "Check the voucher, then click “Save and send to MISA”.",
            )
          : copy(
              "Kiểm tra chứng từ rồi bấm “Lưu và gửi kho”.",
              "Check the voucher, then click “Save and send to warehouse”.",
            ),
      };
    if (misa.status === "ERROR")
      return {
        text: copy(
          "Sửa lỗi MISA báo rồi bấm “Gửi lại MISA”.",
          "Fix the error MISA reported, then click “Resend to MISA”.",
        ),
        state: "error",
      };
    if (issue?.status === "WAITING" || issue?.status === "SCANNING")
      return {
        text:
          issue.scanned_qty >= issue.ordered_qty
            ? copy(
                "Kho đã quét đủ, cần xác nhận xuất kho.",
                "All goods are scanned; the warehouse must confirm the issue.",
              )
            : copy(
                "Kho quét hàng theo phiếu xuất.",
                "The warehouse scans the goods on the issue slip.",
              ),
      };
    if (misa.status === "SENT")
      return {
        text: misa.pending_sync
          ? copy(
              "Hệ thống tự gửi lại bản cập nhật sang MISA, bạn không cần thao tác.",
              "The update is sent to MISA automatically; no action is needed.",
            )
          : copy(
              "Kế toán sinh chứng từ từ đề nghị này trên MISA.",
              "The accountant creates the voucher from this request in MISA.",
            ),
      };
    if (steps.some((step) => step.state === "now")) return null;
    return {
      text: copy(
        "Đã xong, không còn việc cần làm.",
        "Completed. Nothing left to do.",
      ),
      state: "done",
    };
  };
  const task = todo();
  const logs = logsByStep(
    invoice.events,
    new Set(steps.map((step) => step.key)),
  );
  const stateLabels: Partial<Record<SalesStepState, string>> = {
    done: copy("Đã xong", "Done"),
    warn: copy("Cần chú ý", "Needs attention"),
    error: copy("Có lỗi", "Error"),
  };

  return (
    <div className="hn-sales-flow">
      {task ? (
        <p className={`hn-sales-flow__next is-${task.state ?? "now"}`}>
          <b>
            {task.state === "done"
              ? copy("Trạng thái", "Status")
              : copy("Việc tiếp theo", "Next step")}
          </b>
          <span>{task.text}</span>
        </p>
      ) : null}
      <ol className="hn-sales-flow__steps">
        {steps.map((step, index) => {
          const own = logs.get(step.key) ?? [];
          const label =
            step.key === "cancel" ? undefined : stateLabels[step.state];
          return (
            <li
              key={step.key}
              className={`is-${step.state}`}
              aria-current={step.state === "now" ? "step" : undefined}
            >
              <span
                className="hn-sales-flow__dot"
                {...(label
                  ? { role: "img", "aria-label": label }
                  : { "aria-hidden": true })}
              >
                {step.state === "done"
                  ? "✓"
                  : step.state === "warn" || step.state === "error"
                    ? "!"
                    : index + 1}
              </span>
              <div className="hn-sales-flow__body">
                <div className="hn-sales-flow__head">
                  <strong>{step.title}</strong>
                  {step.time && !timeInLogs(step.time, own) ? (
                    <time dateTime={step.time}>
                      {formatDateTime(step.time)}
                    </time>
                  ) : null}
                </div>
                {step.description ? (
                  <div className="hn-sales-flow__desc">{step.description}</div>
                ) : null}
                {own.length ? (
                  <ul
                    className="hn-sales-flow__log"
                    aria-label={copy("Nhật ký", "Activity log")}
                  >
                    {own.map((event, row) => (
                      <li
                        key={row}
                        className={
                          logTone(event.message) &&
                          `is-${logTone(event.message)}`
                        }
                      >
                        <time dateTime={event.occurred_at}>
                          {formatDateTime(event.occurred_at)}
                        </time>
                        <span>{event.message}</span>
                        <small>
                          {event.actor_name ?? copy("Hệ thống", "System")}
                        </small>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
