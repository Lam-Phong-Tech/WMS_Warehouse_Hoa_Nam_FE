import {
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { UiButton } from "@/shared/ui";
import { TraceModal } from "@/modules/inventory/components/TraceModal";
import { useT } from "@/shared/i18n/useT";
import { formatDate, formatDateTime } from "@/shared/utils/format-date";
import { formatQuantity } from "@/shared/utils/format-number";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { INVENTORY_STOCK_STATUS_LABELS } from "@/shared/constants/business-labels";
import type { UiStatusTone } from "@/shared/ui";
import type { MovementTraceRow } from "@/modules/reports/movement-trace/movement-trace-api";
import { MovementEvidenceDrawer } from "@/modules/reports/movement-trace/MovementEvidenceDrawer";
import { movementSourceLabel } from "@/modules/reports/movement-trace/movement-trace-labels";
import { useSkuCatalog } from "@/modules/reports/operations/report-data";
import type { ReportPeriod } from "@/modules/reports/kit/use-report-period";
import type { Tone } from "@/modules/reports/kit/report-values";
import { usePaged } from "@/modules/reports/kit/use-paged";
import {
  ChartLegend,
  LineChart,
  MirrorChart,
} from "@/modules/reports/kit/report-charts";
import {
  Card,
  Code,
  FilterRow,
  FilterSelect,
  Pill,
  ReportBody,
  Row,
  SectionHead,
} from "@/modules/reports/kit/report-kit";
import { PagedTable, type Column } from "@/modules/reports/kit/report-table";
import { MovementsExport } from "./HistoryExports";
import { EVENT_KINDS, ITEM_STATE_LABEL } from "./history-labels";
import { SubjectCard } from "./SubjectCard";
import {
  eventKind,
  filterItems,
  ITEM_STATE_TONE,
  itemState,
  skuFlow,
  subjectOf,
  type ItemRow,
  type ItemState,
  type Subject,
} from "./item-journey-model";
import { useItemHistory, useSerialLookup } from "./use-item-history";

const BADGE_TONE: Record<Tone, UiStatusTone> = {
  ok: "success",
  info: "info",
  warn: "warning",
  bad: "error",
  idle: "neutral",
};

const same = (a: string, b: string) =>
  a.localeCompare(b, "vi", { sensitivity: "accent" }) === 0;

/** Tab Theo mã hàng: hành trình một serial hoặc một mã hàng. */
export function ItemHistoryTab({
  report,
  code,
  tools,
}: {
  report: ReportPeriod;
  /** Mã trên liên kết, mở sẵn hành trình. */
  code: string;
  tools: (node: ReactNode) => ReactNode;
}) {
  const t = useT();
  const source = useItemHistory(report);
  const catalog = useSkuCatalog();
  const [search, setSearch] = useState(code);
  const [by, setBy] = useState<Subject["by"]>("serial");
  const [picked, setPicked] = useState<Subject | null>(
    code ? { by: "serial", code } : null,
  );
  const [evidence, setEvidence] = useState<MovementTraceRow | null>(null);
  const [tracing, setTracing] = useState("");
  const card = useRef<HTMLDivElement>(null);
  const q = formatQuantity;
  const unknown = t("rpt.kit.unknown");

  const view = source.view;
  const items = useMemo(() => view?.items ?? [], [view]);
  // Chưa chọn gì thì mở sẵn mã có biến động gần nhất.
  const subject = picked ?? (items[0] ? subjectOf(items[0]) : null);
  const lookup = useSerialLookup(subject);
  const filtered = useMemo(() => filterItems(items, search), [items, search]);
  const { period } = report;
  const paging = usePaged(filtered, [period.from, period.to, search].join("|"));

  const stateLabel = (state: ItemState) => {
    const key = ITEM_STATE_LABEL[state];
    return key ? t(key) : INVENTORY_STOCK_STATUS_LABELS[state as "DEFECTIVE"];
  };
  const productName = (sku: string) =>
    items.find((row) => row.productCode === sku)?.productName ||
    catalog.byCode.get(sku)?.sku_name ||
    "";
  const closingOf = (sku: string) => {
    if (!view?.openings) return null;
    const { stock } = skuFlow(
      view.rows,
      sku,
      view.report.buckets,
      view.openings.get(sku) ?? 0,
    );
    return stock?.at(-1) ?? null;
  };

  const look = () => {
    const wanted = search.trim();
    if (wanted === "") return;
    // Quét mã hàng khi đang tìm theo serial vẫn ra đúng mã hàng đó.
    const sku =
      items.find((row) => same(row.productCode, wanted))?.productCode ??
      catalog.entries.find((entry) => same(entry.sku_code, wanted))?.sku_code;
    setPicked(sku ? { by: "sku", code: sku } : { by, code: wanted });
  };
  const show = (row: ItemRow) => {
    setPicked(subjectOf(row));
    card.current?.scrollIntoView({ block: "center" });
    card.current?.focus({ preventScroll: true });
  };

  const reversedBy = (row: MovementTraceRow) =>
    (view?.rows ?? [])
      .filter((other) => other.originalMovementId === row.id)
      .map((other) => other.movementNo)
      .filter(Boolean);
  const chain = (row: MovementTraceRow) => {
    if (row.originalMovementId !== "")
      return row.originalMovementNo
        ? t("reports.movementTrace.reversalOf", {
            code: row.originalMovementNo,
          })
        : EMPTY_TEXT;
    const codes = reversedBy(row);
    return codes.length > 0
      ? t("reports.movementTrace.reversedBy", { codes: codes.join(", ") })
      : EMPTY_TEXT;
  };

  const columns: Column<ItemRow>[] = [
    {
      key: "serial",
      label: t("rpt.history.colSerial"),
      width: 17,
      cell: (row) => (row.serial ? <Code>{row.serial}</Code> : "–"),
    },
    {
      key: "item",
      label: t("rpt.history.colItem"),
      width: 28,
      cell: (row) => (
        <Code sub={row.productName}>{row.productCode || unknown}</Code>
      ),
    },
    {
      key: "last",
      label: t("rpt.history.colLastEvent"),
      width: 19,
      cell: (row) => (
        <>
          {t(EVENT_KINDS[row.kind].label)}
          <span className="hn-rk-sub">{row.last.sourceNo || unknown}</span>
        </>
      ),
    },
    {
      key: "updated",
      label: t("rpt.history.colUpdated"),
      width: 13,
      cell: (row) => formatDate(row.last.occurredAt),
    },
    {
      key: "now",
      label: t("rpt.history.colNow"),
      width: 17,
      cell: (row) => {
        if (row.state)
          return (
            <Pill tone={ITEM_STATE_TONE[row.state]}>
              {stateLabel(row.state)}
            </Pill>
          );
        const closing = closingOf(row.productCode);
        return closing === null ? (
          "–"
        ) : (
          <Pill tone={closing > 0 ? "ok" : "idle"}>
            {t("rpt.history.stockNow", { count: q(closing) })}
          </Pill>
        );
      },
    },
  ];

  const enter = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Enter" || !(event.target instanceof HTMLInputElement))
      return;
    if (event.target.type !== "search" && event.target.type !== "text") return;
    event.preventDefault();
    look();
  };

  return (
    <>
      {tools(
        <MovementsExport
          period={period}
          items={filtered}
          page={paging.rows}
          search={search}
          ready={source.ready}
        />,
      )}
      <ReportBody
        loading={source.loading}
        busy={source.busy}
        error={source.error}
        onRetry={source.refetch}
      >
        {view ? (
          <>
            <div className="hn-rkh-lookup" onKeyDown={enter}>
              <FilterRow
                search={search}
                onSearch={setSearch}
                searchLabel={t("rpt.history.itemSearch")}
                filtered={search !== ""}
                onClear={() => setSearch("")}
              >
                <FilterSelect
                  label={t("rpt.history.lookupBy")}
                  value={by}
                  onChange={(value) =>
                    setBy(value === "sku" ? "sku" : "serial")
                  }
                  options={[
                    { value: "serial", label: t("rpt.history.bySerial") },
                    { value: "sku", label: t("rpt.history.bySku") },
                  ]}
                />
                {search.trim() ? (
                  <UiButton appearance="outlined" onClick={look}>
                    {t("rpt.history.lookup")}
                  </UiButton>
                ) : null}
              </FilterRow>
              {search.trim() ? (
                <p className="hn-rk-note">{t("rpt.history.lookupHint")}</p>
              ) : null}
            </div>
            {subject ? (
              <SubjectView
                cardRef={card}
                subject={subject}
                view={view}
                lookup={lookup}
                documents={source.documents}
                productName={productName}
                closingOf={closingOf}
                stateLabel={stateLabel}
                onEvidence={setEvidence}
              />
            ) : null}
            <SectionHead
              title={t("rpt.history.itemsTitle")}
              sub={
                items.some((row) => row.serial === "")
                  ? t("rpt.history.itemsNoSerial")
                  : undefined
              }
            />
            <PagedTable
              paging={paging}
              unit={t("rpt.history.itemUnit")}
              name={t("rpt.history.itemsTitle")}
              columns={columns}
              rowKey={(row) => row.key}
              minWidth={920}
              openWidth={6}
              empty={
                items.length > 0
                  ? t("rpt.kit.noMatch")
                  : t("rpt.kit.noneInPeriod")
              }
              onOpen={show}
              openLabel={(row) =>
                t("rpt.history.openJourney", {
                  code: row.serial || row.productCode,
                })
              }
            />
          </>
        ) : null}
      </ReportBody>
      {evidence ? (
        <MovementEvidenceDrawer
          row={evidence}
          movementLabel={t(
            EVENT_KINDS[eventKind(evidence.movementType, evidence.qtyDelta)]
              .label,
          )}
          occurredAtLabel={formatDateTime(evidence.occurredAt)}
          currentStatus={{
            tone: BADGE_TONE[ITEM_STATE_TONE[itemState(evidence)]],
            label: stateLabel(itemState(evidence)),
          }}
          sourceDocument={
            [evidence.sourceNo, movementSourceLabel(evidence.sourceType)]
              .filter(Boolean)
              .join(" · ") || EMPTY_TEXT
          }
          reversalChain={chain(evidence)}
          onClose={() => setEvidence(null)}
          onTrace={() => setTracing(evidence.physicalCode)}
        />
      ) : null}
      {tracing ? (
        <TraceModal
          movementId={null}
          initialCode={tracing}
          onClose={() => setTracing("")}
        />
      ) : null}
    </>
  );
}

type View = NonNullable<ReturnType<typeof useItemHistory>["view"]>;

/** Thẻ hành trình và hai biểu đồ của mã hàng đang xem. */
function SubjectView({
  cardRef,
  subject,
  view,
  lookup,
  documents,
  productName,
  closingOf,
  stateLabel,
  onEvidence,
}: {
  cardRef: React.RefObject<HTMLDivElement | null>;
  subject: Subject;
  view: View;
  lookup: ReturnType<typeof useSerialLookup>;
  documents: ReturnType<typeof useItemHistory>["documents"];
  productName: (sku: string) => string;
  closingOf: (sku: string) => number | null;
  stateLabel: (state: ItemState) => string;
  onEvidence: (row: MovementTraceRow) => void;
}) {
  const t = useT();
  const { report } = view;
  const inPeriod = view.items.find((row) => row.serial === subject.code);
  const sku =
    subject.by === "sku"
      ? subject.code
      : lookup.trace
        ? String(
            (lookup.trace.resolved_object as { sku_code?: unknown } | null)
              ?.sku_code ??
              lookup.trace.movements[0]?.product_code ??
              "",
          )
        : (inPeriod?.productCode ?? "");
  const opening = view.openings ? (view.openings.get(sku) ?? 0) : null;
  const flow = useMemo(
    () => skuFlow(view.rows, sku, report.buckets, opening),
    [view.rows, sku, report.buckets, opening],
  );
  const unitName = t(
    report.unit === "week"
      ? "rpt.kit.unitWeek"
      : report.unit === "month"
        ? "rpt.kit.unitMonth"
        : "rpt.kit.unitDay",
  );
  const flowTitle = t("rpt.history.skuFlowTitle", { sku, unit: unitName });
  const stockTitle = t("rpt.history.skuStockTitle", { sku });
  const series = (name: string, color: "s1" | "s2", values: number[]) => ({
    name,
    color,
    values,
    labelled: true,
  });
  return (
    <>
      <SubjectCard
        cardRef={cardRef}
        subject={subject}
        rows={view.rows}
        inPeriod={inPeriod}
        lookup={lookup}
        documents={documents}
        productName={productName}
        closing={sku ? closingOf(sku) : null}
        stateLabel={stateLabel}
        onEvidence={onEvidence}
      />
      {sku ? (
        <Row>
          <Card
            title={flowTitle}
            sub={t(
              subject.by === "serial"
                ? "rpt.history.skuFlowSerialSub"
                : "rpt.history.skuFlowSub",
            )}
            basis={420}
            tools={
              <ChartLegend
                items={[
                  { name: t("rpt.history.goodsIn"), color: "s1" },
                  { name: t("rpt.history.goodsOut"), color: "s2" },
                ]}
              />
            }
          >
            <MirrorChart
              title={flowTitle}
              height={150}
              labels={report.labels}
              tipTitles={report.tipTitles}
              up={series(t("rpt.history.goodsIn"), "s1", flow.goodsIn)}
              down={series(t("rpt.history.goodsOut"), "s2", flow.goodsOut)}
            />
          </Card>
          {flow.stock ? (
            <Card
              title={stockTitle}
              sub={t("rpt.history.skuStockSub", { unit: unitName })}
              basis={420}
            >
              <LineChart
                title={stockTitle}
                height={150}
                area
                labels={report.labels}
                tipTitles={report.tipTitles}
                series={[
                  series(t("rpt.history.stockSeries"), "s1", flow.stock),
                ]}
              />
            </Card>
          ) : null}
        </Row>
      ) : null}
    </>
  );
}
