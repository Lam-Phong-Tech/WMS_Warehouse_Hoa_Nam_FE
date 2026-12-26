import { useCallback, useEffect, useMemo, useState } from "react";
import { UiAlert } from "@/shared/ui";
import { RowActionButton } from "@/shared/components/actions";
import { ApiErrorAlert } from "@/shared/components/feedback/ApiErrorAlert";
import { useT } from "@/shared/i18n/useT";
import { formatDate } from "@/shared/utils/format-date";
import { formatQuantity } from "@/shared/utils/format-number";
import { parseDateTime } from "@/shared/utils/date-time";
import {
  usePackingLabelReport,
  type PackingLabelDimension,
  type PackingLabelEvent,
} from "@/modules/reports/packing-label/packing-label-api";
import {
  LABEL_SNAPSHOT_STATUS_LABELS,
  packingLabelFailureText,
} from "@/modules/reports/packing-label/packing-label-labels";
import { printGate } from "@/modules/reports/packing-label/packing-label-view";
import { groupBy, sum } from "@/modules/reports/kit/report-scale";
import { useHeldReport } from "@/modules/reports/kit/use-held-report";
import { usePaged } from "@/modules/reports/kit/use-paged";
import {
  usePeriodBusy,
  useReportPeriod,
} from "@/modules/reports/kit/use-report-period";
import {
  BarList,
  ChartLegend,
  ColumnChart,
  type ChartSeries,
} from "@/modules/reports/kit/report-charts";
import type { ChartColor, Tone } from "@/modules/reports/kit/report-values";
import {
  Card,
  Code,
  FigureCards,
  FilterRow,
  FilterSelect,
  PeriodPicker,
  Pill,
  ReportBody,
  ReportHead,
  ReportPage,
  Row,
  Stack,
  Tabs,
} from "@/modules/reports/kit/report-kit";
import { PagedTable, type Column } from "@/modules/reports/kit/report-table";
import { LabelDetailDrawer, type OpenedLabel } from "./LabelDetailDrawer";
import { LabelExport } from "./LabelExport";
import { LabelPrintDialog, LabelPrintNotice } from "./LabelPrintDialog";
import {
  buildLabelReport,
  failureOf,
  filterAttempts,
  filterLabels,
  NO_PRINTER,
  printerName,
  skuHead,
  type LabelRow,
  type PrinterRow,
  type ReasonRow,
} from "./label-report-model";
import { useLabelPrint, type PrintTarget } from "./use-label-print";
import "./label-report.css";

const RESULT_TONE: Record<PackingLabelEvent["result"], Tone> = {
  PRINTED: "ok",
  PRINT_FAILED: "bad",
  PENDING_PRINT: "idle",
};
const REASON_ROWS = 5;

function useOnline(): boolean {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}

const clock = (value: string) => {
  const parsed = parseDateTime(value);
  return parsed.isValid() ? parsed.format("HH:mm") : "";
};

/** RPT-05 — Báo cáo nhãn đóng gói (mẫu A chốt 26/12/2026). */
export default function LabelReport() {
  const t = useT();
  const period = useReportPeriod();
  const { from, to } = period.period;
  const online = useOnline();
  const report = usePackingLabelReport({ from, to, enabled: online });
  const [tab, setTab] = useState<"attempts" | "labels">("attempts");
  const [search, setSearch] = useState("");
  const [result, setResult] = useState("");
  const [printer, setPrinter] = useState("");
  const [action, setAction] = useState("");
  const [opened, setOpened] = useState<OpenedLabel | null>(null);
  const print = useLabelPrint({
    online,
    onOpenDetail: (labelId) => setOpened({ labelId, event: null }),
    onChanged: report.refetch,
  });

  const textOf = useCallback(
    (value: string) => packingLabelFailureText(value, t),
    [t],
  );
  const { events, labels } = report;
  const fresh = useMemo(
    () => ({
      period,
      labels,
      attemptsOf: groupBy(events, (row) => row.labelId),
      data: buildLabelReport({
        events,
        labels,
        period: period.period,
        buckets: period.buckets,
        textOf,
      }),
    }),
    [events, labels, period, textOf],
  );
  const busy = usePeriodBusy(`${from}|${to}`, report.fetching);
  const ready = !report.loading && !busy && report.error == null;
  const view = useHeldReport(fresh, ready);

  const filter = useMemo(
    () => ({ search, result, printer, action }),
    [search, result, printer, action],
  );
  const attempts = useMemo(
    () => (view ? filterAttempts(view.data, filter, view.labels) : []),
    [view, filter],
  );
  const labelRows = useMemo(
    () => (view ? filterLabels(view.data, filter, attempts) : []),
    [view, filter, attempts],
  );
  const resetKey = [from, to, search, result, printer, action].join("|");
  const attemptPaging = usePaged(attempts, resetKey);
  const labelPaging = usePaged(labelRows, resetKey);

  const q = formatQuantity;
  const unknown = t("rpt.kit.unknown");
  /** Thiếu nhật ký từng lượt in thì chỉ còn danh sách nhãn là đáng tin. */
  const noHistory = report.eventsError != null;
  const complete = !noHistory && !report.capped;
  const shownTab = noHistory ? "labels" : tab;
  const printerText = (row: Pick<PrinterRow, "name">) =>
    row.name || t("rpt.labels.unknownPrinter");
  const resultText = (value: PackingLabelEvent["result"]) =>
    t(
      value === "PRINTED"
        ? "rpt.labels.ok"
        : value === "PRINT_FAILED"
          ? "rpt.labels.bad"
          : "rpt.labels.waiting",
    );

  const skuCell = (label: PackingLabelDimension | undefined) => {
    const { first, more } = skuHead(label?.skuSummary ?? "");
    return {
      first: first || unknown,
      more: more > 0 ? t("rpt.labels.moreSkus", { count: q(more) }) : "",
    };
  };
  const printCell = (target: PrintTarget) => {
    const own = view?.attemptsOf.get(target.labelId) ?? [];
    const gate = printGate(
      view?.labels.get(target.labelId)?.status ?? "",
      own,
      [],
      t,
    );
    if (!gate.action || !print.allowed(gate.action)) return null;
    return (
      <RowActionButton
        kind="print"
        appearance="flat"
        disabled={print.busy || print.uncertain || !online}
        aria-label={t(
          gate.action === "REPRINT"
            ? "rpt.labels.reprintLabel"
            : "rpt.labels.printLabel",
          { code: target.labelCode },
        )}
        onClick={() => print.prepare(target)}
      />
    );
  };
  const printColumn = <T,>(targetOf: (row: T) => PrintTarget): Column<T>[] =>
    print.canPrint || print.canReprint
      ? [
          {
            key: "print",
            label: t("rpt.labels.colPrint"),
            width: 6,
            align: "center",
            cell: (row) => printCell(targetOf(row)),
          },
        ]
      : [];
  const spare = print.canPrint || print.canReprint ? 0 : 6;

  const attemptColumns: Column<PackingLabelEvent>[] = [
    {
      key: "label",
      label: t("rpt.labels.colLabelIssue"),
      width: 17 + spare,
      cell: (row) => (
        <Code sub={row.outboundNo || unknown}>{row.labelCode || unknown}</Code>
      ),
    },
    {
      key: "sku",
      label: t("rpt.labels.colSkuRecipient"),
      width: 20,
      cell: (row) => {
        const { first, more } = skuCell(view?.labels.get(row.labelId));
        return (
          <Code sub={row.recipient || unknown}>
            {first}
            {more ? <span className="hn-rkl-more"> {more}</span> : null}
          </Code>
        );
      },
    },
    {
      key: "at",
      label: t("rpt.labels.colTime"),
      width: 12,
      cell: (row) => (
        <>
          {formatDate(row.attemptedAt)}
          <span className="hn-rk-sub">{clock(row.attemptedAt)}</span>
        </>
      ),
    },
    {
      key: "printer",
      label: t("rpt.labels.colPrinter"),
      width: 13,
      cell: (row) => (
        <>
          {printerText(printerName(row.printerName))}
          {row.actorName ? (
            <span className="hn-rk-sub">{row.actorName}</span>
          ) : null}
        </>
      ),
    },
    {
      key: "kind",
      label: t("rpt.labels.colKind"),
      width: 13,
      cell: (row) => {
        const sub =
          row.action === "REPRINT"
            ? textOf(row.reasonCode)
            : row.attemptNo > 1
              ? t("rpt.labels.retry", { count: q(row.attemptNo) })
              : "";
        return (
          <>
            {t(
              row.action === "REPRINT"
                ? "rpt.labels.reprint"
                : "rpt.labels.firstPrint",
            )}
            {sub ? <span className="hn-rk-sub">{sub}</span> : null}
          </>
        );
      },
    },
    {
      key: "result",
      label: t("rpt.labels.colResult"),
      width: 13,
      cell: (row) => (
        <>
          <Pill tone={RESULT_TONE[row.result]}>{resultText(row.result)}</Pill>
          {row.result === "PRINT_FAILED" ? (
            <span className="hn-rk-sub">
              {textOf(failureOf(row)) || t("rpt.labels.noReason")}
            </span>
          ) : null}
        </>
      ),
    },
    ...printColumn<PackingLabelEvent>((row) => ({
      labelId: row.labelId,
      labelCode: row.labelCode,
      outboundNo: row.outboundNo,
      printerId: row.printerId,
    })),
  ];

  const labelColumns: Column<LabelRow>[] = [
    {
      key: "label",
      label: t("rpt.labels.colLabel"),
      width: 17 + spare,
      cell: ({ label }) => <Code>{label.labelCode || unknown}</Code>,
    },
    {
      key: "issue",
      label: t("rpt.labels.colIssue"),
      width: 16,
      cell: ({ label }) => label.outboundNo || unknown,
    },
    {
      key: "sku",
      label: t("rpt.labels.colSku"),
      width: 17,
      cell: ({ label }) => {
        const { first, more } = skuCell(label);
        return (
          <>
            {first}
            {more ? <span className="hn-rk-sub">{more}</span> : null}
          </>
        );
      },
    },
    {
      key: "recipient",
      label: t("rpt.labels.colRecipient"),
      width: 17,
      cell: ({ label }) => label.recipient || unknown,
    },
    {
      key: "times",
      label: t("rpt.labels.colTimes"),
      width: 9,
      align: "right",
      // Không đọc được nhật ký thì không khẳng định số lần in.
      cell: (row) => (complete ? q(row.printed) : "–"),
    },
    {
      key: "last",
      label: t("rpt.labels.colLast"),
      width: 13,
      cell: ({ label, latest }) =>
        latest ? (
          <>
            {formatDate(latest.attemptedAt)}
            <span
              className="hn-rk-sub"
              data-tone={latest.result === "PRINT_FAILED" ? "bad" : undefined}
            >
              {latest.result === "PRINT_FAILED"
                ? t("rpt.labels.lastFailed")
                : latest.result === "PENDING_PRINT"
                  ? t("rpt.labels.lastWaiting")
                  : clock(latest.attemptedAt)}
            </span>
          </>
        ) : (
          LABEL_SNAPSHOT_STATUS_LABELS[label.status] ||
          t("rpt.labels.notPrinted")
        ),
    },
    ...printColumn<LabelRow>(({ labelId, label, latest }) => ({
      labelId,
      labelCode: label.labelCode,
      outboundNo: label.outboundNo,
      printerId: latest?.printerId,
    })),
  ];

  const data = view?.data;
  const shown = view?.period ?? period;
  const unitName = t(
    shown.unit === "week"
      ? "rpt.kit.unitWeek"
      : shown.unit === "month"
        ? "rpt.kit.unitMonth"
        : "rpt.kit.unitDay",
  );
  const reasonItems = (rows: ReasonRow[], color: ChartColor) => {
    const rest = rows.slice(REASON_ROWS);
    return [
      ...rows.slice(0, REASON_ROWS).map((row) => ({
        key: row.text || "none",
        label: row.text || t("rpt.labels.noReason"),
        value: row.count,
        color,
      })),
      ...(rest.length > 0
        ? [
            {
              key: "others",
              label: t("rpt.labels.otherReasons", { count: q(rest.length) }),
              value: sum(rest.map((row) => row.count)),
              color: "soft" as const,
            },
          ]
        : []),
    ];
  };
  const dailyChart = (title: string, series: Omit<ChartSeries, "labelled">) => (
    <ColumnChart
      title={title}
      height={150}
      labels={shown.labels}
      tipTitles={shown.tipTitles}
      series={[{ ...series, labelled: true }]}
    />
  );
  const filtered = Boolean(search || result || printer || action);
  const filterText = [
    result && resultText(result as PackingLabelEvent["result"]),
    printer &&
      printerText(
        data?.printers.find((row) => (row.id || NO_PRINTER) === printer) ?? {
          name: "",
        },
      ),
    action &&
      t(action === "REPRINT" ? "rpt.labels.reprint" : "rpt.labels.firstPrint"),
    search.trim(),
  ];
  const worst = data?.printers.reduce<PrinterRow | null>(
    (top, row) => (row.failed > (top?.failed ?? 0) ? row : top),
    null,
  );
  const topReason = data?.reprintReasons[0];

  return (
    <ReportPage testId="rpt-tab-packing-label">
      <ReportHead title={t("rpt.labels.title")}>
        <PeriodPicker value={period.period} onChange={period.setPeriod} />
        <LabelExport
          period={period.period}
          all={labelRows.map((row) => row.labelId)}
          page={
            shownTab === "labels"
              ? labelPaging.rows.map((row) => row.labelId)
              : [...new Set(attemptPaging.rows.map((row) => row.labelId))]
          }
          filter={filter}
          filterText={filterText.filter(Boolean).join(" · ")}
          ready={ready && online}
          incomplete={report.capped && filtered}
        />
      </ReportHead>
      {opened ? null : <LabelPrintNotice print={print} />}
      {online ? null : (
        <UiAlert tone="warning">{t("packingLabelReport.offline")}</UiAlert>
      )}
      <ReportBody
        loading={view === null && online}
        busy={busy}
        error={report.error}
        onRetry={report.refetch}
      >
        {view && data ? (
          <>
            {noHistory ? (
              <ApiErrorAlert
                error={report.eventsError}
                title={t("packingLabelReport.historyError")}
                fallback={t("packingLabelReport.partialHistory")}
                onRetry={report.refetch}
              />
            ) : report.capped ? (
              <UiAlert tone="warning">
                {t("packingLabelReport.historyCapped")}
              </UiAlert>
            ) : null}
            {complete ? (
              <>
                <FigureCards
                  items={[
                    {
                      key: "labels",
                      label: t("rpt.labels.printedLabels"),
                      value: q(data.totals.labels),
                      note: t("rpt.labels.printedLabelsNote"),
                      icon: "tags",
                    },
                    {
                      key: "printed",
                      label: t("rpt.labels.printed"),
                      value: q(data.totals.printed),
                      note: t("rpt.labels.printedNote", {
                        count: q(data.totals.reprintedOk),
                      }),
                      tone: data.totals.printed > 0 ? "ok" : undefined,
                      icon: "check",
                    },
                    {
                      key: "failed",
                      label: t("rpt.labels.failed"),
                      value: q(data.totals.failed),
                      note: worst
                        ? t("rpt.labels.failedNote", {
                            count: q(worst.failed),
                            printer: printerText(worst),
                          })
                        : t("rpt.labels.failedNone"),
                      tone: data.totals.failed > 0 ? "bad" : undefined,
                      icon: "triangle-warning",
                    },
                    {
                      key: "reprinted",
                      label: t("rpt.labels.reprinted"),
                      value: q(data.totals.reprinted),
                      note: topReason
                        ? t("rpt.labels.reprintedNote", {
                            count: q(topReason.count),
                            reason: topReason.text || t("rpt.labels.noReason"),
                          })
                        : t("rpt.labels.reprintedNone"),
                      icon: "print",
                    },
                  ]}
                />
                <Row>
                  <Card
                    title={t("rpt.labels.printedTitle", { unit: unitName })}
                    sub={t("rpt.labels.printedSub")}
                    grow={1.25}
                    basis={440}
                  >
                    {dailyChart(
                      t("rpt.labels.printedTitle", { unit: unitName }),
                      {
                        name: t("rpt.labels.ok"),
                        color: "s1",
                        values: data.printedByBucket,
                      },
                    )}
                  </Card>
                  <Card
                    title={t("rpt.labels.failedTitle", { unit: unitName })}
                    sub={t("rpt.labels.inPeriod", {
                      count: q(data.totals.failed),
                    })}
                    grow={1}
                    basis={360}
                  >
                    {dailyChart(
                      t("rpt.labels.failedTitle", { unit: unitName }),
                      {
                        name: t("rpt.labels.bad"),
                        color: "bad",
                        values: data.failedByBucket,
                      },
                    )}
                  </Card>
                </Row>
                <Row>
                  <Card
                    title={t("rpt.labels.printerTitle")}
                    sub={t("rpt.labels.printerSub")}
                    basis={300}
                  >
                    {data.printers.length > 0 ? (
                      <ChartLegend
                        items={[
                          { name: t("rpt.labels.ok"), color: "s1" },
                          { name: t("rpt.labels.bad"), color: "bad" },
                          ...(data.totals.pending > 0
                            ? [
                                {
                                  name: t("rpt.labels.waiting"),
                                  color: "idle" as const,
                                },
                              ]
                            : []),
                        ]}
                      />
                    ) : null}
                    <BarList
                      title={t("rpt.labels.printerTitle")}
                      items={data.printers.map((row) => ({
                        key: row.id || NO_PRINTER,
                        label: printerText(row),
                        sub: row.code || undefined,
                        parts: [
                          {
                            name: t("rpt.labels.ok"),
                            value: row.printed,
                            color: "s1",
                          },
                          {
                            name: t("rpt.labels.bad"),
                            value: row.failed,
                            color: "bad",
                          },
                          ...(row.pending > 0
                            ? [
                                {
                                  name: t("rpt.labels.waiting"),
                                  value: row.pending,
                                  color: "idle" as const,
                                },
                              ]
                            : []),
                        ],
                      }))}
                    />
                  </Card>
                  <Card
                    title={t("rpt.labels.reprintReasonTitle")}
                    sub={t("rpt.labels.inPeriod", {
                      count: q(data.totals.reprinted),
                    })}
                    basis={300}
                  >
                    <BarList
                      title={t("rpt.labels.reprintReasonTitle")}
                      items={reasonItems(data.reprintReasons, "s1")}
                    />
                  </Card>
                  <Card
                    title={t("rpt.labels.failureReasonTitle")}
                    sub={t("rpt.labels.inPeriod", {
                      count: q(data.totals.failed),
                    })}
                    basis={300}
                  >
                    <BarList
                      title={t("rpt.labels.failureReasonTitle")}
                      nameWidth={132}
                      items={reasonItems(data.failureReasons, "bad")}
                    />
                  </Card>
                </Row>
              </>
            ) : null}
            <Stack>
              {noHistory ? null : (
                <Tabs
                  label={t("rpt.labels.tabsLabel")}
                  items={[
                    { key: "attempts", label: t("rpt.labels.tabAttempts") },
                    { key: "labels", label: t("rpt.labels.tabLabels") },
                  ]}
                  value={tab}
                  onChange={setTab}
                />
              )}
              <FilterRow
                search={search}
                onSearch={setSearch}
                searchLabel={t("rpt.labels.search")}
                filtered={filtered}
                onClear={() => {
                  setSearch("");
                  setResult("");
                  setPrinter("");
                  setAction("");
                }}
              >
                {noHistory ? null : (
                  <>
                    <FilterSelect
                      label={t("rpt.labels.filterResult")}
                      value={result}
                      onChange={setResult}
                      options={(
                        ["PRINTED", "PRINT_FAILED", "PENDING_PRINT"] as const
                      ).map((value) => ({ value, label: resultText(value) }))}
                    />
                    <FilterSelect
                      label={t("rpt.labels.filterPrinter")}
                      value={printer}
                      onChange={setPrinter}
                      options={data.printers.map((row) => ({
                        value: row.id || NO_PRINTER,
                        label: printerText(row),
                      }))}
                    />
                    <FilterSelect
                      label={t("rpt.labels.filterKind")}
                      value={action}
                      onChange={setAction}
                      options={[
                        { value: "PRINT", label: t("rpt.labels.firstPrint") },
                        { value: "REPRINT", label: t("rpt.labels.reprint") },
                      ]}
                    />
                  </>
                )}
              </FilterRow>
              {shownTab === "attempts" ? (
                <PagedTable
                  paging={attemptPaging}
                  unit={t("rpt.labels.attemptUnit")}
                  name={t("rpt.labels.tabAttempts")}
                  columns={attemptColumns}
                  rowKey={(row) => row.eventId}
                  minWidth={1000}
                  openWidth={6}
                  empty={
                    data.attempts.length > 0
                      ? t("rpt.kit.noMatch")
                      : t("rpt.kit.noneInPeriod")
                  }
                  onOpen={(row) =>
                    setOpened({ labelId: row.labelId, event: row })
                  }
                  openLabel={(row) =>
                    t("rpt.labels.openLabel", { code: row.labelCode })
                  }
                />
              ) : (
                <PagedTable
                  paging={labelPaging}
                  unit={t("rpt.labels.labelUnit")}
                  name={t("rpt.labels.tabLabels")}
                  columns={labelColumns}
                  rowKey={(row) => row.labelId}
                  minWidth={1000}
                  openWidth={5}
                  empty={
                    data.labels.length > 0
                      ? t("rpt.kit.noMatch")
                      : t("rpt.kit.noneInPeriod")
                  }
                  onOpen={(row) =>
                    setOpened({ labelId: row.labelId, event: row.latest })
                  }
                  openLabel={(row) =>
                    t("rpt.labels.openLabel", { code: row.label.labelCode })
                  }
                />
              )}
              <p className="hn-rk-note">
                {t("rpt.labels.scopeNote")}
                {data.outside > 0
                  ? ` ${t("rpt.labels.outsideNote", { count: q(data.outside) })}`
                  : ""}
              </p>
            </Stack>
          </>
        ) : null}
      </ReportBody>
      <LabelDetailDrawer
        opened={opened}
        report={report}
        print={print}
        onClose={() => setOpened(null)}
        onChanged={report.refetch}
      />
      <LabelPrintDialog print={print} printers={report.printerOptions} />
    </ReportPage>
  );
}
