import type { UiStatusTone } from "@/shared/ui";
import { usePromotionCopy } from "@/modules/master-data/components/promotion-copy";
import type {
  OutboundDocumentRecord,
  OutboundStatus,
} from "@/modules/outbound/services/alignedOutboundService";

/** Tên trạng thái phiếu xuất theo việc của kho: Chờ quét → Đang quét → Đã xuất (hoặc Xuất thiếu). */
export function useIssueStatusLabels(): Record<OutboundStatus, string> {
  const copy = usePromotionCopy();
  return {
    DRAFT: copy("Chờ quét", "Waiting to scan"),
    SCANNING: copy("Đang quét", "Scanning"),
    POSTED: copy("Đã xuất", "Issued"),
    CANCELLED: copy("Đã hủy", "Cancelled"),
  };
}

const TONES: Record<OutboundStatus, UiStatusTone> = {
  DRAFT: "neutral",
  SCANNING: "info",
  POSTED: "success",
  CANCELLED: "error",
};

export function useIssueStatus() {
  const copy = usePromotionCopy();
  const labels = useIssueStatusLabels();
  return (
    doc: Pick<OutboundDocumentRecord, "status" | "shortageReason">,
  ): { label: string; tone: UiStatusTone } =>
    doc.status === "POSTED" && doc.shortageReason
      ? { label: copy("Xuất thiếu", "Issued short"), tone: "warning" }
      : { label: labels[doc.status], tone: TONES[doc.status] };
}
