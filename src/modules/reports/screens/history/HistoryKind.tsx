import { UiIcon } from "@/shared/ui";
import { useT } from "@/shared/i18n/useT";
import { EVENT_KINDS } from "./history-labels";
import type { EventKind } from "./item-journey-model";

/** Loại sự kiện: biểu tượng kèm chữ, không chỉ phân biệt bằng màu. */
export function HistoryKind({ kind }: { kind: EventKind }) {
  const t = useT();
  const { label, icon, tone } = EVENT_KINDS[kind];
  return (
    <span className="hn-rkh-kind" data-tone={tone}>
      <UiIcon name={icon} size="sm" />
      {t(label)}
    </span>
  );
}
