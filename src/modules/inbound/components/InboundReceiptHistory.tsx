import { useMemo, useState, type ReactNode } from "react";
import {
  CheckOutlined,
  CloseCircleOutlined,
  DeleteOutlined,
  DownOutlined,
  FileTextOutlined,
  HistoryOutlined,
  PlayCircleOutlined,
  ScanOutlined,
  UserOutlined,
} from "@/shared/components/icons";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { useT, type TranslateFn } from "@/shared/i18n/useT";
import { parseDateTime } from "@/shared/utils/date-time";
import type { InboundOperationEvent, InboundScanEntry } from "../types";
import {
  groupInboundHistory,
  inboundScanRows,
  inboundScanTotals,
  inboundTime,
  type InboundHistoryStep,
  type InboundScanRow,
} from "./inbound-receipt-history";
import { InboundSectionHeading } from "./InboundReceiptPresentation";
import { LinesPager } from "./LinesPager";
import "./inbound-lines-editor.css";
import "./inbound-receipt-history.css";

const STEP_LIMIT = 20;
const SKU_LIMIT = 8;
const PAGE_SIZES = [10, 20, 50, 100];

function actionLabel(action: string, t: TranslateFn) {
  switch (action) {
    case "CREATE":
      return t("inbound.detail.actionCreate");
    case "SCAN_START":
      return t("inbound.detail.actionScanStart");
    case "SCAN":
      return t("inbound.detail.actionScan");
    case "REMOVE":
      return t("inbound.detail.actionRemove");
    case "EDIT":
      return t("inbound.detail.actionEdit");
    case "POST":
      return t("inbound.detail.actionPost");
    case "CANCEL":
      return t("inbound.detail.actionCancel");
    case "CARTON_COMPLETE":
      return t("inbound.detail.actionCarton");
    case "SKU_INFO":
      return t("inbound.detail.actionSkuInfo");
    default:
      return t("inbound.detail.actionStatus");
  }
}

const MARKERS: Record<string, { icon: ReactNode; tone?: string }> = {
  CREATE: { icon: <FileTextOutlined /> },
  SCAN_START: { icon: <PlayCircleOutlined /> },
  SCAN: { icon: <ScanOutlined /> },
  REMOVE: { icon: <DeleteOutlined />, tone: "is-cancelled" },
  POST: { icon: <CheckOutlined />, tone: "is-posted" },
  CANCEL: { icon: <CloseCircleOutlined />, tone: "is-cancelled" },
};

/** "25/12/2026 11:53 → 11:58"; khác ngày thì ghi đủ cả hai đầu. */
function StepTime({ events }: { events: InboundOperationEvent[] }) {
  const start = events[0].occurredAt;
  const end = events.at(-1)?.occurredAt;
  const from = inboundTime(start);
  const to = inboundTime(end);
  const sameDay = from.slice(0, 10) === to.slice(0, 10);
  return (
    <span className="hn-inbound-history__time">
      <time dateTime={start}>{from}</time>
      {start && end && from !== to ? (
        <>
          {" → "}
          <time dateTime={end}>{sameDay ? to.slice(11) : to}</time>
        </>
      ) : null}
    </span>
  );
}

function ScanTable({
  rows,
  removed,
  label,
}: {
  rows: InboundScanRow[];
  removed: boolean;
  label: string;
}) {
  const t = useT();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0]);
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(page, pageCount);
  const offset = (current - 1) * pageSize;
  const hasUnit = rows.some((row) => row.unitCode);
  const hasCarton = rows.some((row) => row.cartonCode);
  const hasActors = new Set(rows.map((row) => row.actorName)).size > 1;
  const days = new Set(
    rows.map((row) => inboundTime(row.occurredAt).slice(0, 10)),
  );
  const format = days.size > 1 ? "DD/MM HH:mm:ss" : "HH:mm:ss";
  return (
    <div className="hn-inbound-lines hn-inbound-scans">
      <div className="hn-inbound-scans__scroll" key={`${current}-${pageSize}`}>
        <table aria-label={label}>
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">
                {t(
                  removed
                    ? "inbound.detail.historyColRemoveTime"
                    : "inbound.detail.historyColScanTime",
                )}
              </th>
              <th scope="col">{t("inbound.detail.historyColSku")}</th>
              {hasUnit ? (
                <th scope="col">{t("inbound.detail.historyColUnitCode")}</th>
              ) : null}
              {hasCarton ? (
                <th scope="col">{t("inbound.detail.historyColCarton")}</th>
              ) : null}
              {hasActors ? (
                <th scope="col">{t("inbound.detail.historyColActor")}</th>
              ) : null}
              <th scope="col" className="num">
                {t("inbound.detail.infoQuantity")}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(offset, offset + pageSize).map((row, index) => (
              <tr key={row.id}>
                <td>{offset + index + 1}</td>
                <td>
                  {row.occurredAt
                    ? parseDateTime(row.occurredAt).format(format)
                    : EMPTY_TEXT}
                </td>
                <td>
                  <strong>{row.sku || EMPTY_TEXT}</strong>
                </td>
                {hasUnit ? <td>{row.unitCode}</td> : null}
                {hasCarton ? <td>{row.cartonCode}</td> : null}
                {hasActors ? <td>{row.actorName || EMPTY_TEXT}</td> : null}
                <td className="num">{row.quantity.toLocaleString("vi-VN")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <LinesPager
        summary={
          <>
            {t("inbound.detail.historyTotal")} <b>{rows.length}</b>
          </>
        }
        page={current}
        pageCount={pageCount}
        pageSize={pageSize}
        pageSizes={PAGE_SIZES}
        onPage={setPage}
        onPageSize={setPageSize}
      />
    </div>
  );
}

function ScanStep({
  step,
  entries,
}: {
  step: InboundHistoryStep;
  entries: ReadonlyMap<string, InboundScanEntry>;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const rows = useMemo(
    () => inboundScanRows(step.events, entries),
    [step.events, entries],
  );
  const totals = inboundScanTotals(rows);
  const removed = step.action === "REMOVE";
  const showLabel = t(
    removed
      ? "inbound.detail.historyShowRemoved"
      : "inbound.detail.historyShowScans",
  );
  return (
    <>
      <ul className="hn-inbound-history__skus">
        {totals.slice(0, SKU_LIMIT).map(({ sku, quantity }) => (
          <li key={sku}>
            <strong>{sku || EMPTY_TEXT}</strong> ×{" "}
            {quantity.toLocaleString("vi-VN")}
          </li>
        ))}
        {totals.length > SKU_LIMIT ? (
          <li>
            {t("inbound.detail.historyMoreSkus", {
              count: totals.length - SKU_LIMIT,
            })}
          </li>
        ) : null}
      </ul>
      <button
        type="button"
        className="hn-inbound-history__toggle"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? t("inbound.detail.noteLess") : showLabel}
        <DownOutlined />
      </button>
      {open ? (
        <ScanTable rows={rows} removed={removed} label={showLabel} />
      ) : null}
    </>
  );
}

const NO_ENTRIES: InboundScanEntry[] = [];

/** Lịch sử thao tác (mẫu 1): gộp lượt quét liền nhau, mở ra bảng từng lượt có phân trang. */
export function InboundReceiptHistory({
  events,
  entries = NO_ENTRIES,
  labels,
}: {
  events: InboundOperationEvent[];
  entries?: InboundScanEntry[];
  /** Tên việc thay cho câu chữ của phiếu nhập (phiếu xuất dùng chung bảng này). */
  labels?: Record<string, string>;
}) {
  const t = useT();
  const [limit, setLimit] = useState(STEP_LIMIT);
  const steps = useMemo(() => groupInboundHistory(events), [events]);
  const entryById = useMemo(
    () => new Map(entries.map((entry) => [entry.id, entry])),
    [entries],
  );
  return (
    <section className="hn-inbound-section">
      <InboundSectionHeading icon={<HistoryOutlined />} count={events.length}>
        {t("inbound.detail.historyTitle")}
      </InboundSectionHeading>
      <div className="hn-inbound-info-panel">
        {!steps.length ? (
          <p className="hn-inbound-history-empty">
            {t("inbound.detail.historyEmpty")}
          </p>
        ) : (
          <ol className="hn-inbound-history">
            {steps.slice(0, limit).map((step) => {
              const marker = MARKERS[step.action] ?? MARKERS.CREATE;
              const scans = step.action === "SCAN" || step.action === "REMOVE";
              const actors = [
                ...new Set(step.events.map((event) => event.actorName)),
              ].filter(Boolean);
              return (
                <li key={step.id}>
                  <span
                    className={`hn-inbound-history__marker ${marker.tone ?? ""}`}
                    aria-hidden="true"
                  >
                    {marker.icon}
                  </span>
                  <div className="hn-inbound-history__entry">
                    <div className="hn-inbound-history__title">
                      <span>
                        <strong>
                          {labels?.[step.action] ?? actionLabel(step.action, t)}
                        </strong>
                        {step.events.length > 1 ? (
                          <span className="hn-inbound-history__count">
                            {t("inbound.detail.historyCount", {
                              count: step.events.length,
                            })}
                          </span>
                        ) : null}
                      </span>
                      <StepTime events={step.events} />
                    </div>
                    <div className="hn-inbound-history__actor">
                      <UserOutlined />
                      {actors.join(", ") || EMPTY_TEXT}
                    </div>
                    {scans ? (
                      <ScanStep step={step} entries={entryById} />
                    ) : step.events[0].note ? (
                      <p className="hn-inbound-history-note">
                        {step.events[0].note}
                      </p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        {steps.length > limit ? (
          <button
            type="button"
            className="hn-inbound-note__toggle"
            onClick={() => setLimit((value) => value + STEP_LIMIT)}
          >
            {t("inbound.detail.historyMore")}
          </button>
        ) : null}
      </div>
    </section>
  );
}
