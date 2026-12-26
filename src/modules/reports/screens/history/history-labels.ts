import type { MessageKey } from "@/shared/i18n/messages";
import { parseDateTime } from "@/shared/utils/date-time";
import type { EventKind, ItemState } from "./item-journey-model";

/** Tên, biểu tượng và màu của từng loại sự kiện, dùng cho cả hai tab. */
export const EVENT_KINDS: Record<
  EventKind,
  { label: MessageKey; icon: string; tone: "link" | "warn" | "muted" }
> = {
  RECEIPT: {
    label: "rpt.history.kindReceipt",
    icon: "download",
    tone: "link",
  },
  ISSUE: { label: "rpt.history.kindIssue", icon: "upload", tone: "muted" },
  COMPONENT_ISSUE: {
    label: "rpt.history.kindComponent",
    icon: "wrench-simple",
    tone: "muted",
  },
  RECEIPT_REVERSAL: {
    label: "rpt.history.kindReceiptReversal",
    icon: "undo",
    tone: "warn",
  },
  ISSUE_REVERSAL: {
    label: "rpt.history.kindIssueReversal",
    icon: "undo",
    tone: "warn",
  },
  REVERSAL: { label: "rpt.history.kindReversal", icon: "undo", tone: "warn" },
  OPENING: { label: "rpt.history.kindOpening", icon: "box-open", tone: "link" },
  WARRANTY_RECEIVED: {
    label: "rpt.history.kindWarrantyReceived",
    icon: "wrench-simple",
    tone: "muted",
  },
  WARRANTY_RETURNED: {
    label: "rpt.history.kindWarrantyReturned",
    icon: "check-circle",
    tone: "link",
  },
};

export const ITEM_STATE_LABEL: Partial<Record<ItemState, MessageKey>> = {
  IN_STOCK: "rpt.history.stateInStock",
  ISSUED: "rpt.history.stateIssued",
  REMOVED: "rpt.history.stateRemoved",
};

/** Giờ:phút theo múi giờ của tài khoản. */
export function clock(value: string): string {
  const parsed = parseDateTime(value);
  return parsed.isValid() ? parsed.format("HH:mm") : "";
}
