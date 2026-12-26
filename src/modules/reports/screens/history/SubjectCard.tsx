import { useMemo, useState, type ReactNode, type RefObject } from "react";
import { UiIcon } from "@/shared/ui";
import { ApiErrorAlert } from "@/shared/components/feedback/ApiErrorAlert";
import { UnifiedLoading } from "@/shared/ui/loading/UnifiedLoading";
import {
  enumLabelOrText,
  ITEM_STATUS_LABELS,
} from "@/shared/constants/business-labels";
import { useT } from "@/shared/i18n/useT";
import { formatDateTime } from "@/shared/utils/format-date";
import { formatQuantity } from "@/shared/utils/format-number";
import type { MovementTraceRow } from "@/modules/reports/movement-trace/movement-trace-api";
import { signed, type Tone } from "@/modules/reports/kit/report-values";
import { Pill } from "@/modules/reports/kit/report-kit";
import { EVENT_KINDS } from "./history-labels";
import {
  ITEM_STATE_TONE,
  periodSteps,
  serialJourney,
  type DocumentInfo,
  type ItemRow,
  type ItemState,
  type JourneyStep,
  type Subject,
} from "./item-journey-model";
import type { useSerialLookup } from "./use-item-history";

const STEPS_SHOWN = 5;

const STATUS_TONE: Record<string, Tone> = {
  IN_STOCK: "ok",
  NEW: "info",
  IN_WARRANTY: "info",
  LOST: "bad",
};

/** Hành trình của serial, thùng hoặc mã hàng đang xem. */
export function SubjectCard({
  cardRef,
  subject,
  rows,
  inPeriod,
  lookup,
  documents,
  productName,
  closing,
  stateLabel,
  onEvidence,
}: {
  cardRef: RefObject<HTMLDivElement | null>;
  subject: Subject;
  rows: MovementTraceRow[];
  inPeriod: ItemRow | undefined;
  lookup: ReturnType<typeof useSerialLookup>;
  documents: Map<string, DocumentInfo>;
  productName: (sku: string) => string;
  closing: number | null;
  stateLabel: (state: ItemState) => string;
  onEvidence: (row: MovementTraceRow) => void;
}) {
  const t = useT();
  const bySerial = subject.by === "serial";
  const journey = useMemo(
    () => (lookup.trace ? serialJourney(lookup.trace, rows, documents) : null),
    [lookup.trace, rows, documents],
  );
  const local = useMemo(
    () =>
      periodSteps(
        rows.filter((row) =>
          bySerial
            ? row.physicalCode === subject.code
            : row.productCode === subject.code,
        ),
        documents,
      ),
    [rows, bySerial, subject.code, documents],
  );

  const wrap = (children: ReactNode, live = false) => (
    <section
      ref={cardRef}
      tabIndex={-1}
      className="hn-rk-card hn-rkh-subject"
      aria-label={t("rpt.history.journeyLabel", { code: subject.code })}
      role={live ? "status" : undefined}
    >
      {children}
    </section>
  );

  if (bySerial && lookup.loading)
    return wrap(<UnifiedLoading minHeight={160} />);
  if (bySerial && lookup.error)
    return (
      <ApiErrorAlert
        error={lookup.error}
        title={t("rpt.history.lookupFailed")}
        onRetry={lookup.refetch}
      />
    );
  const missing = bySerial
    ? lookup.notFound || (!lookup.allowed && !inPeriod)
    : false;
  if (missing)
    return wrap(
      <>
        <p>{t("rpt.history.notFound", { code: subject.code })}</p>
        {lookup.allowed ? null : (
          <p className="hn-rk-note">{t("rpt.history.serialLimited")}</p>
        )}
      </>,
      true,
    );

  const steps = journey?.steps ?? local;
  const sku = bySerial
    ? journey?.productCode || inPeriod?.productCode || ""
    : subject.code;
  const name = journey?.productName || productName(sku);
  const title = t(
    !bySerial || journey?.type === "SKU"
      ? "rpt.history.skuTitle"
      : journey?.type === "CONTAINER"
        ? "rpt.history.containerTitle"
        : "rpt.history.serialTitle",
    { code: subject.code },
  );
  const caption = bySerial ? [sku, name].filter(Boolean).join(" · ") : name;
  const state = inPeriod?.state ?? null;

  return wrap(
    <>
      <div className="hn-rkh-subject__head">
        <div>
          <h2>{title}</h2>
          {caption ? <p>{caption}</p> : null}
        </div>
        {bySerial && journey?.status ? (
          <Pill tone={STATUS_TONE[journey.status] ?? "idle"}>
            {enumLabelOrText(ITEM_STATUS_LABELS, journey.status)}
          </Pill>
        ) : bySerial && state ? (
          <Pill tone={ITEM_STATE_TONE[state]}>{stateLabel(state)}</Pill>
        ) : null}
        {bySerial && journey && journey.type === "ITEM" && steps.length > 0 ? (
          <Pill tone={journey.complete ? "ok" : "warn"}>
            {t(
              journey.complete
                ? "rpt.history.complete"
                : "rpt.history.incomplete",
            )}
          </Pill>
        ) : null}
        {!bySerial && closing !== null ? (
          <Pill tone={closing > 0 ? "ok" : "idle"}>
            {t("rpt.history.stockNow", { count: formatQuantity(closing) })}
          </Pill>
        ) : null}
      </div>
      {steps.length > 0 ? (
        <Journey
          key={`${subject.by}-${subject.code}`}
          steps={steps}
          showQuantity={!bySerial || journey?.type !== "ITEM"}
          onEvidence={onEvidence}
        />
      ) : (
        <p role="status">
          {bySerial
            ? t("rpt.history.noSteps")
            : t("rpt.history.notInPeriod", { code: subject.code })}
        </p>
      )}
    </>,
  );
}

function Journey({
  steps,
  showQuantity,
  onEvidence,
}: {
  steps: JourneyStep[];
  showQuantity: boolean;
  onEvidence: (row: MovementTraceRow) => void;
}) {
  const t = useT();
  const [all, setAll] = useState(false);
  const shown = all ? steps : steps.slice(-STEPS_SHOWN);
  const where = (step: JourneyStep) => {
    const party = step.party
      ? t(
          step.kind === "RECEIPT" || step.kind === "ISSUE_REVERSAL"
            ? "rpt.history.stepFrom"
            : "rpt.history.stepTo",
          { party: step.party },
        )
      : "";
    const original = step.original
      ? t("rpt.history.stepOriginal", { code: step.original })
      : "";
    return [party, original].filter(Boolean).join(" · ");
  };
  return (
    <>
      <ol className="hn-rkh-steps">
        {shown.map((step) => {
          const { label, icon, tone } = EVENT_KINDS[step.kind];
          const { movement } = step;
          return (
            <li key={step.key}>
              <span className="hn-rkh-steps__mark" data-tone={tone}>
                <UiIcon name={icon} size="sm" />
              </span>
              <b>{t(label)}</b>
              <span>{formatDateTime(step.at)}</span>
              {movement ? (
                <button
                  type="button"
                  className="hn-rk-textbtn"
                  aria-label={t("rpt.history.stepOpen", {
                    code: step.code || movement.movementNo,
                  })}
                  onClick={() => onEvidence(movement)}
                >
                  {step.code || movement.movementNo}
                </button>
              ) : step.code ? (
                <strong>{step.code}</strong>
              ) : null}
              {where(step) ? <em>{where(step)}</em> : null}
              {showQuantity && step.quantity !== null ? (
                <span>
                  {t("rpt.history.stepProducts", {
                    count: signed(step.quantity),
                  })}
                </span>
              ) : null}
              {step.actor ? <span>{step.actor}</span> : null}
            </li>
          );
        })}
      </ol>
      {steps.length > STEPS_SHOWN ? (
        <div className="hn-rkh-steps__more">
          <span className="hn-rk-note">
            {t("rpt.history.stepsShown", {
              shown: shown.length,
              total: steps.length,
            })}
          </span>
          <button
            type="button"
            className="hn-rk-textbtn"
            aria-expanded={all}
            onClick={() => setAll(!all)}
          >
            {t(all ? "rpt.history.stepsLess" : "rpt.history.stepsAll")}
          </button>
        </div>
      ) : null}
    </>
  );
}
