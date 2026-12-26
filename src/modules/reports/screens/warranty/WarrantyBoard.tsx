import { useState } from "react";
import { UiIcon } from "@/shared/ui";
import { useT } from "@/shared/i18n/useT";
import { formatDate } from "@/shared/utils/format-date";
import { formatQuantity } from "@/shared/utils/format-number";
import { Pill } from "@/modules/reports/kit/report-kit";
import { DuePill } from "./WarrantyCells";
import { partText } from "./warranty-labels";
import type {
  buildWarrantyProgress,
  WarrantyRow,
} from "./warranty-report-model";

/** Số thẻ hiện thêm mỗi lần; kỳ dài có thể có hàng trăm phiếu một cột. */
const PAGE = 8;

/** Danh sách phiếu dạng cột theo trạng thái xử lý. */
export function WarrantyBoard({
  data,
  onOpen,
}: {
  data: ReturnType<typeof buildWarrantyProgress>;
  onOpen: (row: WarrantyRow) => void;
}) {
  const t = useT();
  const late = [
    data.processingOverdue > 0 &&
      t("rpt.warranty.processingOverdue", {
        count: formatQuantity(data.processingOverdue),
      }),
    data.processingToday > 0 &&
      t("rpt.warranty.processingToday", {
        count: formatQuantity(data.processingToday),
      }),
  ].filter(Boolean);
  return (
    <>
      <div className="hn-wr-board">
        <Lane
          title={t("rpt.warranty.stageWaiting")}
          note={t("rpt.warranty.waitingNote")}
          rows={data.waiting}
          onOpen={onOpen}
        />
        <Lane
          title={t("rpt.warranty.stageProcessing")}
          note={late.join(", ") || t("rpt.warranty.processingOnTime")}
          rows={data.processing}
          onOpen={onOpen}
        />
        <Lane
          title={t("rpt.warranty.stageDone")}
          note={t("rpt.warranty.doneNote")}
          rows={data.done}
          onOpen={onOpen}
        />
      </div>
      {data.cancelled > 0 ? (
        <p className="hn-rk-note">
          {t("rpt.warranty.cancelledNote", {
            count: formatQuantity(data.cancelled),
          })}
        </p>
      ) : null}
    </>
  );
}

function Lane({
  title,
  note,
  rows,
  onOpen,
}: {
  title: string;
  note: string;
  rows: WarrantyRow[];
  onOpen: (row: WarrantyRow) => void;
}) {
  const t = useT();
  const [shown, setShown] = useState(PAGE);
  const rest = rows.length - shown;
  return (
    <section className="hn-wr-lane" aria-label={title}>
      <div className="hn-wr-lane__head">
        <h3>{title}</h3>
        <b>{formatQuantity(rows.length)}</b>
      </div>
      {rows.length === 0 ? (
        <p className="hn-rk-note">{t("rpt.warranty.laneEmpty")}</p>
      ) : (
        <>
          <p className="hn-rk-note">{note}</p>
          <ul>
            {rows.slice(0, shown).map((row) => (
              <li key={row.id}>
                <Ticket row={row} onOpen={onOpen} />
              </li>
            ))}
          </ul>
        </>
      )}
      {rest > 0 ? (
        <button
          type="button"
          className="hn-rk-textbtn"
          onClick={() => setShown(shown + PAGE)}
        >
          {t("rpt.warranty.laneMore", {
            count: formatQuantity(Math.min(PAGE, rest)),
          })}
        </button>
      ) : null}
    </section>
  );
}

function Ticket({
  row,
  onOpen,
}: {
  row: WarrantyRow;
  onOpen: (row: WarrantyRow) => void;
}) {
  const t = useT();
  return (
    <button
      type="button"
      className="hn-wr-ticket"
      aria-haspopup="dialog"
      onClick={() => onOpen(row)}
    >
      <span className="hn-wr-ticket__head">
        <strong>{row.caseNo}</strong>
        {row.stage === "done" ? (
          row.dueDay ? (
            <Pill>
              {t("rpt.warranty.dueOn", { date: formatDate(row.dueDay) })}
            </Pill>
          ) : null
        ) : (
          <DuePill row={row} />
        )}
      </span>
      <span className="hn-wr-ticket__sku">
        {[row.sku, row.skuName].filter(Boolean).join(" · ")}
      </span>
      <span className="hn-rk-sub">
        {[
          row.serial && t("rpt.warranty.serial", { serial: row.serial }),
          row.customer,
        ]
          .filter(Boolean)
          .join(" · ")}
      </span>
      <span className="hn-wr-ticket__parts">
        <UiIcon name="wrench-simple" size="sm" />
        {row.parts.map((part) => partText(part, t)).join(", ") ||
          t("rpt.warranty.noParts")}
      </span>
    </button>
  );
}
