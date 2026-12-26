import { useMemo, useRef, useState } from "react";
import { useT } from "@/shared/i18n/useT";
import { useCanAny } from "@/shared/components/permission";
import { WMS_PERMISSION_CATALOG } from "@/shared/constants/wms-permissions";
import { parseDateTime } from "@/shared/utils/date-time";
import { formatDate } from "@/shared/utils/format-date";
import { formatQuantity } from "@/shared/utils/format-number";
import { ImportQualityBatchDrawer } from "@/modules/reports/import-match/ImportQualityBatchDrawer";
import { useImportQualityBatches } from "@/modules/reports/import-match/import-quality-api";
import {
  useImportMatch,
  useUserDirectory,
} from "@/modules/reports/operations/report-data";
import {
  usePeriodBusy,
  useReportPeriod,
} from "@/modules/reports/kit/use-report-period";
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
  SectionHead,
} from "@/modules/reports/kit/report-kit";
import {
  BarList,
  ChartLegend,
  ColumnChart,
} from "@/modules/reports/kit/report-charts";
import { PagedTable } from "@/modules/reports/kit/report-table";
import { percent } from "@/modules/reports/kit/report-values";
import { usePaged } from "@/modules/reports/kit/use-paged";
import { ImportsReportExport } from "./ImportsReportExport";
import { RequestImportDrawer } from "./RequestImportDrawer";
import { SourceName, SourceStatusTable } from "./SourceStatusTable";
import {
  fileName,
  modeText,
  RESULT,
  runResult,
  SOURCE,
} from "./imports-labels";
import {
  buildImportRuns,
  buildImportsReport,
  filterRuns,
  OUTCOME_TONE,
  type HistorySource,
  type ImportRun,
  type Outcome,
} from "./imports-report-model";
import { useMisaStates } from "./use-misa-states";
import "./imports-report.css";

const RESULTS: Outcome[] = ["ok", "failed", "duplicate", "blocked", "pending"];

/** RPT-04 — Báo cáo nhập dữ liệu (mẫu A chốt 26/12/2026). */
export default function ImportsReport() {
  const t = useT();
  const { period, setPeriod, buckets, labels, tipTitles, unit } =
    useReportPeriod();
  const [source, setSource] = useState<"" | HistorySource>("");
  const [search, setSearch] = useState("");
  const [result, setResult] = useState("");
  const [mode, setMode] = useState("");
  const [bucket, setBucket] = useState("");
  const [opened, setOpened] = useState<ImportRun | null>(null);
  const logRef = useRef<HTMLDivElement>(null);

  // Lịch sử nhập SKU đòi quyền riêng; thiếu quyền thì chỉ hàng đó báo thiếu.
  const mayReadSku = useCanAny([WMS_PERMISSION_CATALOG.SKU_MANAGE]);
  const sku = useImportQualityBatches(mayReadSku);
  const request = useImportMatch(period);
  const misa = useMisaStates();
  const users = useUserDirectory();
  const busy = usePeriodBusy(`${period.from}|${period.to}`, request.isFetching);

  const runs = useMemo(() => {
    const names = new Map(
      users.entries.map((entry) => [entry.user_id, entry.name]),
    );
    return buildImportRuns({
      period,
      skuReports: mayReadSku && !sku.isError ? sku.data : undefined,
      requests: request.isError ? undefined : request.data,
      actorName: (id) => names.get(id) ?? "",
    });
  }, [
    period,
    mayReadSku,
    sku.isError,
    sku.data,
    request.isError,
    request.data,
    users.entries,
  ]);
  const data = useMemo(
    () => buildImportsReport(runs, buckets),
    [runs, buckets],
  );
  // Đổi kỳ thì cột đang chọn có thể không còn nữa.
  const slot = buckets.some((item) => item.key === bucket) ? bucket : "";
  const filtered = useMemo(
    () =>
      filterRuns(runs, buckets, { source, search, result, mode, bucket: slot }),
    [runs, buckets, source, search, result, mode, slot],
  );
  const paging = usePaged(
    filtered,
    [period.from, period.to, source, search, result, mode, slot].join("|"),
  );

  const { totals } = data;
  const q = formatQuantity;
  const unitName = t(
    unit === "day"
      ? "rpt.kit.unitDay"
      : unit === "week"
        ? "rpt.kit.unitWeek"
        : "rpt.kit.unitMonth",
  );
  const failedNote = (refetch: () => unknown) => (
    <span className="hn-im-failed" role="alert">
      {t("rpt.imports.sourceFailed")}
      <button
        type="button"
        className="hn-rk-textbtn"
        onClick={() => void refetch()}
      >
        {t("rpt.imports.retry")}
      </button>
    </span>
  );
  // Chỉ báo lỗi cả màn khi không nguồn nào đọc được.
  const blocked =
    request.isError && (!mayReadSku || sku.isError) ? request.error : null;
  const readable = data.sources.filter(
    (row) =>
      (row.source !== "sku" || (mayReadSku && !sku.isError)) &&
      (row.source !== "request" || !request.isError),
  );
  const names = {
    rows: t("rpt.imports.rowsByTime", { unit: unitName }),
    runs: t("rpt.imports.runsByTime", { unit: unitName }),
    status: t("rpt.imports.statusTitle", { unit: unitName }),
  };
  const none = <p className="hn-rk-none">{t("rpt.kit.noneInPeriod")}</p>;
  const rowSeries = [
    {
      name: t("rpt.imports.valid"),
      color: "s1" as const,
      values: data.days.map((day) => day.valid),
    },
    {
      name: t("rpt.imports.duplicate"),
      color: "warn" as const,
      values: data.days.map((day) => day.duplicate),
    },
    {
      name: t("rpt.imports.error"),
      color: "bad" as const,
      values: data.days.map((day) => day.failed),
    },
    ...(totals.unchecked > 0
      ? [
          {
            name: t("rpt.imports.unchecked"),
            color: "idle" as const,
            values: data.days.map((day) => day.unchecked),
          },
        ]
      : []),
  ];
  const runSeries = [
    {
      name: t("rpt.imports.success"),
      color: "s1" as const,
      values: data.days.map((day) => day.ok),
    },
    {
      name: t("rpt.imports.issue"),
      color: "bad" as const,
      values: data.days.map((day) => day.issues),
    },
    ...(totals.pending > 0
      ? [
          {
            name: t("rpt.imports.resultPending"),
            color: "idle" as const,
            values: data.days.map((day) => day.pending),
          },
        ]
      : []),
  ];
  const withIssues = readable
    .filter((row) => row.duplicate + row.failed > 0)
    .sort((a, b) => b.duplicate + b.failed - (a.duplicate + a.failed));

  return (
    <ReportPage testId="rpt-tab-import-quality">
      <ReportHead title={t("rpt.imports.title")}>
        <PeriodPicker value={period} onChange={setPeriod} />
        <ImportsReportExport
          period={period}
          source={source}
          filters={[
            source && t(SOURCE[source].label),
            slot && labels[buckets.findIndex((item) => item.key === slot)],
            result && t(RESULT[result as Outcome]),
            mode &&
              t(
                mode === "DRY_RUN"
                  ? "rpt.imports.modeDryRun"
                  : "rpt.imports.modeCommit",
              ),
            search.trim(),
          ]}
          all={filtered}
          page={paging.rows}
          ready={!request.isLoading && !sku.isLoading && !busy && !blocked}
        />
      </ReportHead>
      <ReportBody
        loading={request.isLoading || (mayReadSku && sku.isLoading)}
        busy={busy}
        error={blocked}
        onRetry={() => {
          void request.refetch();
          if (mayReadSku) void sku.refetch();
        }}
      >
        <FigureCards
          items={[
            {
              key: "runs",
              label: t("rpt.imports.runs"),
              value: q(totals.runs),
              icon: "upload",
              note: [
                t("rpt.imports.runsNote", {
                  ok: q(totals.ok),
                  issues: q(totals.issues),
                }),
                totals.pending > 0 &&
                  t("rpt.imports.runsPending", { count: q(totals.pending) }),
              ]
                .filter(Boolean)
                .join(", "),
            },
            {
              key: "rows",
              label: t("rpt.imports.rows"),
              value: q(totals.total),
              icon: "document",
              note: t("rpt.imports.rowsNote", {
                valid: q(totals.valid),
                rate: percent(totals.valid, totals.total),
              }),
            },
            {
              key: "duplicates",
              label: t("rpt.imports.duplicates"),
              value: q(totals.duplicate),
              icon: "refresh",
              tone: totals.duplicate > 0 ? "warn" : undefined,
              note: t("rpt.imports.duplicatesNote"),
            },
            {
              key: "errors",
              label: t("rpt.imports.errors"),
              value: q(totals.failed),
              icon: "triangle-warning",
              tone: totals.failed > 0 ? "bad" : undefined,
              note:
                totals.filesToFix > 0
                  ? t("rpt.imports.errorsNote", { count: q(totals.filesToFix) })
                  : t("rpt.imports.errorsNone"),
            },
          ]}
        />

        <Row>
          <Card
            title={names.rows}
            sub={t("rpt.imports.rowsByTimeSub")}
            tools={totals.total > 0 ? <ChartLegend items={rowSeries} /> : null}
            grow={1.35}
            basis={480}
          >
            {totals.total === 0 ? (
              none
            ) : (
              <ColumnChart
                title={names.rows}
                labels={labels}
                tipTitles={tipTitles}
                height={170}
                stacked
                series={rowSeries}
              />
            )}
          </Card>
          <Card
            title={t("rpt.imports.rowsBySource")}
            sub={t("rpt.imports.rowsBySourceSub", { count: q(totals.total) })}
            grow={1}
            basis={380}
          >
            {totals.total === 0 ? (
              none
            ) : (
              <BarList
                title={t("rpt.imports.rowsBySource")}
                nameWidth={155}
                items={readable
                  .map((row) => ({
                    key: row.source,
                    label: t(SOURCE[row.source].label),
                    value: row.total,
                  }))
                  .sort((a, b) => b.value - a.value)}
              />
            )}
          </Card>
        </Row>

        <Row>
          <Card
            title={names.runs}
            sub={t("rpt.imports.runsByTimeSub", {
              count: q(totals.runs),
              issues: q(totals.issues),
            })}
            grow={1.35}
            basis={480}
          >
            {totals.runs === 0 ? (
              none
            ) : (
              <>
                <ChartLegend items={runSeries} />
                <ColumnChart
                  title={names.runs}
                  labels={labels}
                  tipTitles={tipTitles}
                  height={130}
                  stacked
                  series={runSeries}
                />
              </>
            )}
          </Card>
          <Card
            title={t("rpt.imports.issuesBySource")}
            sub={t("rpt.imports.issuesBySourceSub", {
              duplicates: q(totals.duplicate),
              errors: q(totals.failed),
            })}
            grow={1}
            basis={380}
          >
            {totals.runs === 0 ? (
              none
            ) : withIssues.length === 0 ? (
              <p className="hn-rk-none">{t("rpt.imports.issuesNone")}</p>
            ) : (
              <>
                <ChartLegend
                  items={[
                    { name: t("rpt.imports.duplicate"), color: "warn" },
                    { name: t("rpt.imports.error"), color: "bad" },
                  ]}
                />
                <BarList
                  title={t("rpt.imports.issuesBySource")}
                  nameWidth={155}
                  items={withIssues.map((row) => ({
                    key: row.source,
                    label: t(SOURCE[row.source].label),
                    parts: [
                      {
                        name: t("rpt.imports.duplicate"),
                        color: "warn",
                        value: row.duplicate,
                      },
                      {
                        name: t("rpt.imports.error"),
                        color: "bad",
                        value: row.failed,
                      },
                    ],
                  }))}
                />
              </>
            )}
          </Card>
        </Row>

        <SectionHead
          title={names.status}
          sub={[
            t("rpt.imports.statusSub"),
            data.trimmed && t("rpt.imports.statusTrimmed"),
          ]
            .filter(Boolean)
            .join(". ")}
        >
          <ChartLegend
            items={[
              { name: t("rpt.imports.legendOk"), color: "ok" },
              { name: t("rpt.imports.legendDuplicate"), color: "warn" },
              { name: t("rpt.imports.legendError"), color: "bad" },
            ]}
          />
        </SectionHead>
        <SourceStatusTable
          title={names.status}
          data={data}
          labels={labels}
          misa={misa}
          notes={{
            sku: !mayReadSku
              ? t("rpt.imports.skuNoAccess")
              : sku.isError
                ? failedNote(sku.refetch)
                : undefined,
            request: request.isError ? failedNote(request.refetch) : undefined,
          }}
          onPick={(picked, column, cell) => {
            if (cell.runs.length === 1) {
              setOpened(cell.runs[0]);
              return;
            }
            // Nhiều lần nhập trong một ô: lọc nhật ký về đúng các lần đó.
            setSource(picked);
            setBucket(buckets[column].key);
            setSearch("");
            setResult("");
            setMode("");
            logRef.current?.scrollIntoView({ block: "start" });
          }}
        />

        <div className="hn-im-log" ref={logRef}>
          <SectionHead title={t("rpt.imports.logTitle")} />
          <div
            className="hn-im-chips"
            role="group"
            aria-label={t("rpt.imports.logSources")}
          >
            {[
              { key: "" as const, label: t("rpt.kit.all"), runs: totals.runs },
              ...readable.map((row) => ({
                key: row.source,
                label: t(SOURCE[row.source].label),
                runs: row.runs,
              })),
            ].map((chip) => (
              <button
                key={chip.key}
                type="button"
                aria-pressed={source === chip.key}
                onClick={() => setSource(chip.key)}
              >
                {chip.label}
                <b>{q(chip.runs)}</b>
              </button>
            ))}
          </div>
        </div>
        <FilterRow
          search={search}
          onSearch={setSearch}
          searchLabel={t("rpt.imports.logSearch")}
          filtered={
            source !== "" ||
            search !== "" ||
            result !== "" ||
            mode !== "" ||
            slot !== ""
          }
          onClear={() => {
            setSource("");
            setSearch("");
            setResult("");
            setMode("");
            setBucket("");
          }}
        >
          <FilterSelect
            label={t("rpt.imports.filterResult")}
            value={result}
            onChange={setResult}
            options={RESULTS.map((key) => ({
              value: key,
              label: t(RESULT[key]),
            }))}
          />
          <FilterSelect
            label={t("rpt.imports.filterMode")}
            value={mode}
            onChange={setMode}
            options={[
              { value: "COMMIT", label: t("rpt.imports.modeCommit") },
              { value: "DRY_RUN", label: t("rpt.imports.modeDryRun") },
            ]}
          />
          {slot ? (
            <FilterSelect
              label={t("rpt.imports.filterTime")}
              value={slot}
              onChange={setBucket}
              options={buckets
                .filter((_, index) => data.days[index].runs > 0)
                .map((item) => ({ value: item.key, label: item.label }))}
            />
          ) : null}
        </FilterRow>
        <PagedTable
          name={t("rpt.imports.logTitle")}
          paging={paging}
          unit={t("rpt.imports.logUnit")}
          minWidth={1000}
          rowKey={(run) => run.key}
          empty={
            runs.length === 0 ? t("rpt.kit.noneInPeriod") : t("rpt.kit.noMatch")
          }
          onOpen={setOpened}
          openLabel={(run) =>
            t("rpt.imports.openRun", { file: fileName(run, t) })
          }
          columns={[
            {
              key: "time",
              label: t("rpt.imports.colTime"),
              width: 10.5,
              cell: (run) => (
                <>
                  {formatDate(run.day)}
                  <span className="hn-rk-sub">
                    {parseDateTime(run.at).format("HH:mm")}
                  </span>
                </>
              ),
            },
            {
              key: "source",
              label: t("rpt.imports.colSource"),
              width: 16,
              cell: (run) => <SourceName source={run.source} />,
            },
            {
              key: "file",
              label: t("rpt.imports.colFile"),
              width: 20,
              cell: (run) => (
                <Code sub={modeText(run, t) || undefined}>
                  {fileName(run, t)}
                </Code>
              ),
            },
            {
              key: "rows",
              label: t("rpt.imports.colRows"),
              width: 8.4,
              align: "right",
              cell: (run) => q(run.total),
            },
            {
              key: "valid",
              label: t("rpt.imports.colValid"),
              width: 7.5,
              align: "right",
              cell: (run) => q(run.valid),
            },
            {
              key: "result",
              label: t("rpt.imports.colResult"),
              width: 20.6,
              cell: (run) => (
                <Pill tone={OUTCOME_TONE[run.outcome]}>
                  {runResult(run, t)}
                </Pill>
              ),
            },
            {
              key: "actor",
              label: t("rpt.imports.colActor"),
              width: 12,
              cell: (run) => run.actor || t("rpt.kit.unknown"),
            },
          ]}
        />
      </ReportBody>

      {opened?.source === "sku" ? (
        <ImportQualityBatchDrawer
          key={opened.key}
          batch={opened.batch}
          onClose={() => setOpened(null)}
        />
      ) : opened ? (
        <RequestImportDrawer
          key={opened.key}
          run={opened}
          onClose={() => setOpened(null)}
        />
      ) : null}
    </ReportPage>
  );
}
