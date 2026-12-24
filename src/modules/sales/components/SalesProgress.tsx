import { UiTimeline, type UiTimelineItem } from "@/shared/ui";
import { formatDateTime } from "@/shared/utils/format-date";
import { usePromotionCopy } from "@/modules/master-data/components/promotion-copy";
import type { SalesInvoice } from "@/modules/sales/services/sales-invoice.service";

const at = (value: string | null | undefined) =>
  value ? formatDateTime(value) : undefined;

/** Tab "Tiến trình và nhật ký": năm bước từ lập chứng từ tới MISA sinh chứng từ, và nhật ký. */
export function SalesProgress({ invoice }: { invoice: SalesInvoice }) {
  const copy = usePromotionCopy();
  const { misa, issue } = invoice;
  const wait = copy("Chưa tới bước này", "Not reached yet");
  const cancelled = invoice.status === "CANCELLED";
  const steps: UiTimelineItem[] = [
    {
      title: copy("Lập chứng từ", "Voucher created"),
      description: invoice.created_by_name ?? undefined,
      time: at(invoice.created_at),
      tone: "success",
    },
  ];
  if (misa.status)
    steps.push({
      title: copy("MISA nhận đề nghị", "MISA accepts the request"),
      description:
        misa.error ||
        (misa.sent_at
          ? misa.pending_sync
            ? copy(
                "Đang chờ cập nhật lại sang MISA",
                "Update to MISA is pending",
              )
            : undefined
          : wait),
      time: at(misa.sent_at),
      tone: misa.error ? "error" : misa.sent_at ? "success" : "neutral",
    });
  if (invoice.with_outward) {
    const posted = issue?.status === "POSTED" || issue?.status === "SHORT";
    steps.push(
      {
        title: copy("Kho quét hàng", "Warehouse scans the goods"),
        description: issue
          ? `${issue.doc_no} · ${copy(
              `đã quét ${issue.scanned_qty}/${issue.ordered_qty}`,
              `scanned ${issue.scanned_qty}/${issue.ordered_qty}`,
            )}`
          : wait,
        tone: posted
          ? "success"
          : issue?.status === "SCANNING"
            ? "warning"
            : "neutral",
      },
      {
        title: copy("Xác nhận xuất kho", "Goods issue confirmed"),
        description: issue?.shortage_reason
          ? copy(
              `Xuất thiếu: ${issue.shortage_reason}`,
              `Short issue: ${issue.shortage_reason}`,
            )
          : posted
            ? undefined
            : wait,
        time: at(issue?.posted_at),
        tone:
          issue?.status === "SHORT"
            ? "warning"
            : posted
              ? "success"
              : "neutral",
      },
    );
  }
  if (misa.status)
    steps.push({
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
              ? undefined
              : wait,
      time: at(misa.created_at),
      tone:
        misa.status === "DIFF"
          ? "warning"
          : misa.created_at
            ? "success"
            : "neutral",
    });
  if (cancelled)
    steps.push({
      title: copy("Đã hủy", "Cancelled"),
      description: invoice.cancel_reason ?? undefined,
      tone: "error",
    });
  return (
    <div className="hn-sales__log">
      <section>
        <h3>{copy("Tiến trình", "Progress")}</h3>
        <UiTimeline items={steps} />
      </section>
      <section>
        <h3>{copy("Nhật ký", "Activity log")}</h3>
        {invoice.events.length ? (
          <UiTimeline
            items={invoice.events.map((event) => ({
              title: event.message,
              description: event.actor_name ?? copy("Hệ thống", "System"),
              time: at(event.occurred_at),
            }))}
          />
        ) : (
          copy("Chưa có nhật ký.", "No activity yet.")
        )}
      </section>
    </div>
  );
}
