import { useT } from "@/shared/i18n/useT";
import { Pill } from "@/modules/reports/kit/report-kit";
import type { WarrantyRow, WarrantyStage } from "./warranty-report-model";
import { partText, STAGE } from "./warranty-labels";

/** Viên hạn của phiếu còn mở: quá hạn đỏ, hôm nay vàng, còn hạn xám. */
export function DuePill({ row }: { row: WarrantyRow }) {
  const t = useT();
  if (row.due === null) return null;
  const days = Math.abs(row.daysLeft ?? 0);
  switch (row.due) {
    case "overdue":
      return <Pill tone="bad">{t("rpt.warranty.overdueDays", { days })}</Pill>;
    case "today":
      return <Pill tone="warn">{t("rpt.warranty.dueToday")}</Pill>;
    case "none":
      return <Pill>{t("rpt.warranty.dueNone")}</Pill>;
    default:
      return <Pill>{t("rpt.warranty.daysLeft", { days })}</Pill>;
  }
}

export function StagePill({ stage }: { stage: WarrantyStage }) {
  const t = useT();
  const { label, tone } = STAGE[stage];
  return <Pill tone={tone}>{t(label)}</Pill>;
}

/** Mỗi linh kiện một dòng. */
export function UsedParts({ row }: { row: WarrantyRow }) {
  const t = useT();
  if (row.parts.length === 0)
    return <span data-tone="muted">{t("rpt.warranty.noParts")}</span>;
  return row.parts.map((part) => (
    <div key={part.code}>{partText(part, t)}</div>
  ));
}
