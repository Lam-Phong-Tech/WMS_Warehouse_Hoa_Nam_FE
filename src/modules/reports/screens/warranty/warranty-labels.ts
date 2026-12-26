import type { useT } from "@/shared/i18n/useT";
import type { MessageKey } from "@/shared/i18n/messages";
import type { Tone } from "@/modules/reports/kit/report-values";
import type {
  DueGroup,
  UsedPart,
  WarrantyStage,
} from "./warranty-report-model";

type T = ReturnType<typeof useT>;

export const DUE_LABEL: Record<DueGroup, MessageKey> = {
  overdue: "rpt.warranty.dueOverdue",
  today: "rpt.warranty.dueToday",
  soon: "rpt.warranty.dueSoon",
  later: "rpt.warranty.dueLater",
  none: "rpt.warranty.dueNone",
};

export const STAGE: Record<WarrantyStage, { label: MessageKey; tone: Tone }> = {
  waiting: { label: "rpt.warranty.stageWaiting", tone: "warn" },
  processing: { label: "rpt.warranty.stageProcessing", tone: "info" },
  done: { label: "rpt.warranty.stageDone", tone: "ok" },
  cancelled: { label: "rpt.warranty.stageCancelled", tone: "idle" },
};

export const partText = (part: UsedPart, t: T) =>
  t("rpt.warranty.part", {
    name: part.name || t("rpt.warranty.unknownPart"),
    quantity: part.qty,
  });
