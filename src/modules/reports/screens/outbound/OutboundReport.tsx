import { useMemo, useState, type ReactNode } from "react";
import dayjs from "dayjs";
import { useSearchParams } from "react-router-dom";
import { UiButton, UiDialog } from "@/shared/ui";
import { RowActionButton } from "@/shared/components/actions";
import { useT } from "@/shared/i18n/useT";
import { formatDate, formatDateTime } from "@/shared/utils/format-date";
import { formatQuantity } from "@/shared/utils/format-number";
import { AlignedOutboundDetailModal } from "@/modules/outbound/components/AlignedOutboundDetailModal";
import { useInventoryFlowSnapshot } from "@/modules/reports/inventory-flow/inventory-flow-api";
import { useImportMatch } from "@/modules/reports/operations/report-data";
import {
  bucketsOf,
  heatSteps,
  type Period,
} from "@/modules/reports/kit/report-scale";
import {
  periodText,
  usePeriodBusy,
  useReportPeriod,
} from "@/modules/reports/kit/use-report-period";
import {
  BarList,
  ChartLegend,
  ColumnChart,
  LineChart,
  Meter,
  SegmentBar,
  SegmentList,
} from "@/modules/reports/kit/report-charts";
import {
  documentStatus,
  percent,
  signed,
} from "@/modules/reports/kit/report-values";
import { usePaged } from "@/modules/reports/kit/use-paged";
import {
  Card,
  Code,
  DocumentStatusPill,
  Facts,
  FilterRow,
  FilterSelect,
  PeriodPicker,
  Pill,
  ReportBody,
  ReportHead,
  ReportPage,
  Row,
  Stack,
} from "@/modules/reports/kit/report-kit";
import {
  HeatCell,
  PagedTable,
  Pager,
  ReportTable,
  type Column,
} from "@/modules/reports/kit/report-table";
import { DocumentHistoryExport } from "../DocumentHistoryExport";
import { useOutboundRecords } from "./outbound-report-api";
import {
  buildOutboundReport,
  matchLinesOf,
  matchSummary,
  missingOriginals,
  type MatchLine,
  type OutboundDocumentRow,
  type OutboundReportData,
} from "./outbound-report-model";
import "./outbound-report.css";

const TOP = 6;
/** Số dòng việc hiện sẵn trước khi bấm "Xem thêm". */
const TODO = 5;

/** RPT-01B — Báo cáo xuất kho (mẫu C chốt 26/12/2026). */
export default function OutboundReport() {
  const t = useT();
  const { period, setPeriod, previous, buckets, labels, tipTitles, unit } =
    useReportPeriod();
  const current = useInventoryFlowSnapshot(period);
  const before = useInventoryFlowSnapshot(previous);
  const match = useImportMatch(period);
  const originals = useMemo(
    () => missingOriginals(current.snapshot),
    [current.snapshot],
  );
  const codes = useMemo(
    () =>
      current.snapshot.documents
        .filter((row) => row.doc_type === "OUTBOUND" && row.document_no !== "")
        .map((row) => row.document_no)
        .sort(),
    [current.snapshot.documents],
  );
  const records = useOutboundRecords({
    codes,
    originals,
    until: period.to,
  });
  const busy = usePeriodBusy(
    `${period.from}|${period.to}`,
    current.fetching || before.fetching || match.isFetching,
  );
  const [searchParams, setSearchParams] = useSearchParams();
  const [openedId, setOpenedId] = useState("");
  const [problem, setProblem] = useState<MatchLine | null>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");

  const matches = useMemo(() => matchLinesOf(match.data), [match.data]);
  const matching = useMemo(() => matchSummary(matches), [matches]);
  const data = useMemo(() => {
    // Danh sách phiếu xuất có thể bị chặn quyền; toa Excel vẫn cho biết mã toa.
    const requestNos = new Map(
      matches
        .filter((line) => line.outboundNo !== "" && line.requestNo !== "")
        .map((line) => [line.outboundNo, line.requestNo]),
    );
    for (const [code, requestNo] of records.requestNos)
      requestNos.set(code, requestNo);
    return buildOutboundReport({
      current: current.snapshot,
      previous: before.snapshot,
      buckets,
      previousBuckets: bucketsOf(previous).buckets,
      requestNos,
      recipients: records.recipients,
      matches,
    });
  }, [current.snapshot, before.snapshot, buckets, previous, records, matches]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase("vi");
    return data.list.filter(
      ({ document, requestNo }) =>
        (status === "" || document.status === status) &&
        (needle === "" ||
          [document.document_no, requestNo, document.counterpart].some(
            (value) => value.toLocaleLowerCase("vi").includes(needle),
          )),
    );
  }, [data.list, search, status]);
  const paging = usePaged(
    filtered,
    [period.from, period.to, search, status].join("|"),
  );

  const refetch = () => {
    void current.refetch();
    void before.refetch();
    void match.refetch();
  };
  const linkedId = searchParams.get("document") ?? "";
  const activeId = linkedId || openedId;
  const { totals } = data;
  const q = formatQuantity;
  const unknown = t("rpt.kit.unknown");
  const unitName = t(
    unit === "day"
      ? "rpt.kit.unitDay"
      : unit === "week"
        ? "rpt.kit.unitWeek"
        : "rpt.kit.unitMonth",
  );
  const items = (value: number) => `${q(value)} ${t("rpt.kit.documents")}`;
  const topOf = (base: string, total: number) =>
    total > TOP
      ? `${base} · ${t("rpt.outbound.topOf", { shown: TOP, total: q(total) })}`
      : base;

  const columns: Column<OutboundDocumentRow>[] = [
    {
      key: "index",
      label: "#",
      width: 5,
      align: "center",
      cell: (_, index) => index + 1,
    },
    {
      key: "document",
      label: t("rpt.outbound.colDocument"),
      width: 17,
      cell: ({ document }) => <Code>{document.document_no || unknown}</Code>,
    },
    {
      key: "request",
      label: t("rpt.outbound.colRequest"),
      width: 15,
      cell: (row) => row.requestNo || "–",
    },
    {
      key: "recipient",
      label: t("rpt.outbound.colRecipient"),
      width: 20,
      cell: ({ document }) => document.counterpart || unknown,
    },
    {
      key: "day",
      label: t("rpt.outbound.colDate"),
      width: 12,
      cell: (row) => formatDate(row.day),
    },
    {
      key: "quantity",
      label: t("rpt.outbound.colQuantity"),
      width: 11,
      align: "right",
      cell: (row) => q(row.quantity),
    },
    {
      key: "status",
      label: t("rpt.outbound.colStatus"),
      width: 13,
      cell: ({ document }) => <DocumentStatusPill status={document.status} />,
    },
  ];

  return (
    <ReportPage testId="rpt01-outbound-reference">
      <ReportHead title={t("rpt.outbound.title")}>
        <PeriodPicker value={period} onChange={setPeriod} />
        <DocumentHistoryExport
          direction="outbound"
          period={period}
          filters={[status && documentStatus(status, t).label, search]}
          status={status}
          all={filtered.map((row) => row.document.document_no)}
          page={paging.rows.map((row) => row.document.document_no)}
          ready={!current.loading && !busy && current.coreError == null}
        />
      </ReportHead>
      <ReportBody
        loading={current.loading || before.loading || match.isLoading}
        busy={busy}
        error={current.coreError ?? before.coreError}
        notice={current.error ? t("rpt.kit.reversalsMissing") : null}
        onRetry={refetch}
      >
        <Flow totals={totals} />

        <Row>
          <Card
            title={t("rpt.outbound.dailyTitle", { unit: unitName })}
            sub={dailySub(t, totals, previous)}
            tools={
              <ChartLegend
                items={[
                  { name: t("rpt.kit.thisPeriod"), color: "s1", line: true },
                  {
                    name: t("rpt.kit.previousPeriod"),
                    color: "previous",
                    line: true,
                  },
                ]}
              />
            }
            grow={1.8}
            basis={520}
          >
            <LineChart
              title={t("rpt.outbound.dailyTitle", { unit: unitName })}
              labels={labels}
              tipTitles={tipTitles}
              series={[
                {
                  name: t("rpt.kit.previousPeriod"),
                  color: "previous",
                  values: data.previousPosted,
                  dashed: true,
                },
                {
                  name: t("rpt.kit.thisPeriod"),
                  color: "s1",
                  values: data.posted,
                  labelled: true,
                },
              ]}
            />
          </Card>
          <Card
            title={t("rpt.outbound.matchTitle")}
            sub={
              matching.total > 0
                ? t("rpt.outbound.matchSub", { count: q(matching.total) })
                : undefined
            }
            grow={1}
            basis={320}
          >
            {match.error ? (
              <MatchFailed onRetry={() => void match.refetch()} />
            ) : matching.total === 0 ? (
              <p className="hn-rk-none">{t("rpt.outbound.matchNone")}</p>
            ) : (
              <>
                <p className="hn-rk-rate">
                  <b>{percent(matching.matched, matching.total)}</b>
                  {t("rpt.outbound.matchRate")}
                </p>
                <SegmentList
                  title={t("rpt.outbound.matchTitle")}
                  text={(value) => t("rpt.outbound.lines", { count: q(value) })}
                  parts={[
                    {
                      key: "matched",
                      name: t("rpt.outbound.matched"),
                      value: matching.matched,
                      color: "ok",
                    },
                    {
                      key: "scanning",
                      name: t("rpt.outbound.scanning"),
                      value: matching.scanning,
                      color: "info",
                    },
                    {
                      key: "waiting",
                      name: t("rpt.outbound.waiting"),
                      value: matching.waiting,
                      color: "previous",
                    },
                    {
                      key: "error",
                      name: t("rpt.outbound.error"),
                      value: matching.error,
                      color: "bad",
                    },
                  ]}
                />
              </>
            )}
          </Card>
        </Row>

        <Row>
          <Card
            title={t("rpt.outbound.requestTitle", { unit: unitName })}
            sub={
              totals.openDocuments > 0
                ? t("rpt.outbound.requestSub", {
                    quantity: q(totals.openExpected),
                    count: q(totals.openDocuments),
                  })
                : totals.requests > 0
                  ? t("rpt.outbound.requestSubDone")
                  : undefined
            }
            tools={
              <ChartLegend
                items={[
                  { name: t("rpt.outbound.required"), color: "s2" },
                  { name: t("rpt.outbound.issued"), color: "s1" },
                ]}
              />
            }
            grow={1.2}
            basis={480}
          >
            <ColumnChart
              title={t("rpt.outbound.requestTitle", { unit: unitName })}
              labels={labels}
              tipTitles={tipTitles}
              series={[
                {
                  name: t("rpt.outbound.required"),
                  color: "s2",
                  values: data.required,
                  labelled: true,
                },
                {
                  name: t("rpt.outbound.issued"),
                  color: "s1",
                  values: data.posted,
                },
              ]}
            />
          </Card>
          <Card
            title={t("rpt.outbound.recipientTitle")}
            sub={topOf(t("rpt.outbound.recipientSub"), data.recipients.length)}
            grow={1}
            basis={400}
          >
            <BarList
              title={t("rpt.outbound.recipientTitle")}
              nameWidth={150}
              items={data.recipients.slice(0, TOP).map((row) => ({
                key: row.key,
                label: row.key || unknown,
                sub:
                  row.returned > 0
                    ? t("rpt.outbound.recipientDocsReturned", {
                        count: q(row.documents),
                        returned: q(row.returned),
                      })
                    : t("rpt.outbound.recipientDocs", {
                        count: q(row.documents),
                      }),
                value: Math.max(0, row.net),
                text: row.net < 0 ? signed(row.net) : undefined,
              }))}
            />
          </Card>
        </Row>

        <Row>
          <Card
            title={t("rpt.outbound.skuTitle")}
            sub={topOf(t("rpt.outbound.postedItems"), data.skus.length)}
            grow={1.05}
            basis={480}
          >
            <BarList
              title={t("rpt.outbound.skuTitle")}
              nameWidth={210}
              spread
              items={data.skus.slice(0, TOP).map((row) => ({
                key: row.key,
                label: row.key || unknown,
                sub: data.skuName(row.key),
                value: row.posted,
              }))}
            />
          </Card>
          <Stack grow={1} basis={440}>
            <Card
              title={t("rpt.outbound.creatorTitle")}
              sub={topOf(t("rpt.outbound.postedItems"), data.creators.length)}
            >
              <BarList
                title={t("rpt.outbound.creatorTitle")}
                nameWidth={150}
                items={data.creators.slice(0, TOP).map((row) => ({
                  key: row.key,
                  label: row.key || unknown,
                  sub: items(row.documents),
                  value: row.posted,
                }))}
              />
            </Card>
            <Card
              title={t("rpt.outbound.returnTitle")}
              sub={
                totals.returned > 0
                  ? topOf(
                      t("rpt.outbound.returnSub", {
                        quantity: q(totals.returned),
                        count: q(totals.returnDocuments),
                      }),
                      data.returnedSkus.length,
                    )
                  : undefined
              }
            >
              {data.returnedSkus.length === 0 ? (
                <p className="hn-rk-none">{t("rpt.outbound.returnNone")}</p>
              ) : (
                <BarList
                  title={t("rpt.outbound.returnTitle")}
                  nameWidth={210}
                  items={data.returnedSkus.slice(0, TOP).map((row) => ({
                    key: row.key,
                    label: row.key || unknown,
                    sub: data.skuName(row.key),
                    value: row.quantity,
                  }))}
                />
              )}
            </Card>
          </Stack>
        </Row>

        <RecipientMatrix
          data={data}
          labels={labels}
          title={t("rpt.outbound.matrixTitle", { unit: unitName })}
          resetKey={`${period.from}|${period.to}`}
        />

        <Row>
          <Card
            title={t("rpt.outbound.openTitle")}
            sub={
              data.openRequests.length > 0
                ? t("rpt.outbound.openSub", {
                    count: q(data.openRequests.length),
                  })
                : undefined
            }
            grow={1}
            basis={460}
          >
            <TodoList
              empty={
                totals.requests > 0
                  ? t("rpt.outbound.openNone")
                  : t("rpt.kit.noneInPeriod")
              }
              items={data.openRequests.map((row) => ({
                key: row.key,
                name: row.requestNo,
                pill: (
                  <Pill tone={row.scanned > 0 ? "info" : "idle"}>
                    {t(
                      row.scanned > 0
                        ? "rpt.outbound.scanning"
                        : "rpt.outbound.waiting",
                    )}
                  </Pill>
                ),
                text:
                  row.documentId === ""
                    ? t("rpt.outbound.openNoDocument", {
                        partner: row.partner,
                        day: row.day ? dayjs(row.day).format("DD/MM") : "–",
                      })
                    : row.scanned > 0
                      ? t("rpt.outbound.openScanning", {
                          partner: row.partner || unknown,
                          scanned: q(row.scanned),
                          expected: q(row.expected),
                        })
                      : row.day
                        ? t("rpt.outbound.openWaiting", {
                            partner: row.partner || unknown,
                            day: dayjs(row.day).format("DD/MM"),
                          })
                        : t("rpt.outbound.openWaitingNoDay", {
                            partner: row.partner || unknown,
                          }),
                extra: <Meter value={row.scanned} total={row.expected} />,
                openLabel: t("rpt.kit.openDocument", {
                  document: row.requestNo,
                }),
                onOpen: row.documentId
                  ? () => setOpenedId(row.documentId)
                  : undefined,
              }))}
            />
          </Card>
          <Card
            title={t("rpt.outbound.errorTitle")}
            sub={
              matching.error > 0
                ? t("rpt.outbound.errorSub", { count: q(matching.error) })
                : undefined
            }
            grow={1}
            basis={440}
          >
            {match.error ? (
              <MatchFailed onRetry={() => void match.refetch()} />
            ) : (
              <TodoList
                empty={t("rpt.outbound.errorNone")}
                items={matching.errors.map((line) => ({
                  key: line.key,
                  name: line.requestNo || line.fileName || unknown,
                  pill: <Pill tone="bad">{t("rpt.outbound.error")}</Pill>,
                  text: [line.sku, problemText(t, line)]
                    .filter(Boolean)
                    .join(": "),
                  openLabel: t("rpt.outbound.errorOpen", {
                    request: line.requestNo || line.fileName,
                  }),
                  onOpen: () => setProblem(line),
                }))}
              />
            )}
          </Card>
        </Row>

        <div className="hn-rk-section hn-rk-listhead">
          <h2>{t("rpt.outbound.listTitle")}</h2>
          <FilterRow
            search={search}
            onSearch={setSearch}
            searchLabel={t("rpt.outbound.listSearch")}
            filtered={search !== "" || status !== ""}
            onClear={() => {
              setSearch("");
              setStatus("");
            }}
          >
            <FilterSelect
              label={t("rpt.outbound.filterStatus")}
              value={status}
              onChange={setStatus}
              options={data.statuses.map((value) => ({
                value,
                label: documentStatus(value, t).label,
              }))}
            />
          </FilterRow>
        </div>
        <PagedTable
          name={t("rpt.outbound.listTitle")}
          paging={paging}
          unit={t("rpt.kit.documents")}
          minWidth={1000}
          openWidth={7}
          columns={columns}
          rowKey={(row) => row.document.id}
          empty={
            data.list.length === 0
              ? t("rpt.kit.noneInPeriod")
              : t("rpt.kit.noMatch")
          }
          onOpen={(row) => setOpenedId(row.document.id)}
          openLabel={(row) =>
            t("rpt.kit.openDocument", { document: row.document.document_no })
          }
        />
      </ReportBody>

      {problem ? (
        <ProblemDialog line={problem} onClose={() => setProblem(null)} />
      ) : null}
      {activeId ? (
        <AlignedOutboundDetailModal
          key={activeId}
          documentId={activeId}
          onClose={() => {
            setOpenedId("");
            if (linkedId)
              setSearchParams(
                (params) => {
                  const next = new URLSearchParams(params);
                  next.delete("document");
                  return next;
                },
                { replace: true },
              );
          }}
          onChanged={refetch}
        />
      ) : null}
    </ReportPage>
  );
}

type T = ReturnType<typeof useT>;

function dailySub(
  t: T,
  totals: OutboundReportData["totals"],
  previous: Period,
): string {
  const values = {
    posted: formatQuantity(totals.posted),
    period: periodText(previous),
    previous: formatQuantity(totals.previousPosted),
  };
  if (totals.previousPosted === 0)
    return t("rpt.outbound.dailySubFirst", values);
  const change = totals.posted - totals.previousPosted;
  return t("rpt.outbound.dailySub", {
    ...values,
    change:
      change === 0
        ? t("rpt.kit.same")
        : t(change > 0 ? "rpt.kit.up" : "rpt.kit.down", {
            value: percent(Math.abs(change), totals.previousPosted),
          }),
  });
}

/** Lý do của một dòng toa lỗi; máy chủ có thể không gửi câu nào. */
const problemText = (t: T, line: MatchLine) =>
  line.message ||
  t(line.rowNo ? "rpt.outbound.errorUnknown" : "rpt.outbound.errorFile");

/** Dòng chảy từ toa yêu cầu tới xuất ròng. */
function Flow({ totals }: { totals: OutboundReportData["totals"] }) {
  const t = useT();
  const q = formatQuantity;
  const steps = [
    {
      key: "required",
      label: t("rpt.outbound.required"),
      value: q(totals.required),
      note: t("rpt.outbound.requiredNote", { count: q(totals.requests) }),
    },
    {
      key: "scanned",
      label: t("rpt.outbound.scanned"),
      value: q(totals.scanned),
      note:
        totals.unscanned > 0 || totals.requests === 0
          ? t("rpt.outbound.scannedNote", { quantity: q(totals.unscanned) })
          : t("rpt.outbound.scannedAll"),
    },
    {
      key: "posted",
      label: t("rpt.outbound.posted"),
      value: q(totals.posted),
      note: t("rpt.outbound.postedNote", { count: q(totals.postedDocuments) }),
    },
    {
      key: "returned",
      label: t("rpt.outbound.returned"),
      value: signed(-totals.returned),
      note: t("rpt.outbound.returnedNote", {
        count: q(totals.returnDocuments),
      }),
      tone: totals.returned > 0 ? "bad" : undefined,
    },
    {
      key: "net",
      label: t("rpt.outbound.net"),
      value: q(totals.net),
      note: t("rpt.outbound.netNote"),
    },
  ];
  const parts = [
    {
      key: "posted",
      name: t("rpt.outbound.posted"),
      value: totals.posted,
      color: "s1" as const,
    },
    {
      key: "waiting",
      name: t("rpt.outbound.waitingPost"),
      value: totals.openScanned,
      color: "mid" as const,
    },
    {
      key: "unscanned",
      name: t("rpt.outbound.notScanned"),
      value: totals.unscanned,
      color: "soft" as const,
    },
    ...(totals.short > 0
      ? [
          {
            key: "short",
            name: t("rpt.outbound.short"),
            value: totals.short,
            color: "warn" as const,
          },
        ]
      : []),
  ];
  return (
    <section className="hn-rk-flow" aria-label={t("rpt.outbound.flowAria")}>
      <dl>
        {steps.map((step) => (
          <div key={step.key}>
            <dt>{step.label}</dt>
            <dd>
              <b data-tone={step.tone}>{step.value}</b>
              <small>{step.note}</small>
            </dd>
          </div>
        ))}
      </dl>
      <div className="hn-rk-flow__bar">
        <SegmentBar
          title={t("rpt.outbound.flowAria")}
          parts={parts}
          height={12}
        />
        <ChartLegend items={parts} />
      </div>
    </section>
  );
}

function RecipientMatrix({
  data,
  labels,
  title,
  resetKey,
}: {
  data: OutboundReportData;
  labels: string[];
  title: string;
  resetKey: string;
}) {
  const t = useT();
  const q = formatQuantity;
  const paging = usePaged(data.recipientRows, resetKey);
  const steps = useMemo(
    () => heatSteps(data.recipientRows.flatMap((row) => row.cells)),
    [data.recipientRows],
  );
  // Cột tên và cột tổng giữ bề rộng, các cột ngày chia đều phần còn lại.
  const minWidth = Math.max(940, 280 + labels.length * 84);
  const name = (200 / minWidth) * 100;
  const total = (110 / minWidth) * 100;
  const each = (100 - name - total) / Math.max(1, labels.length);
  type MatrixRow = (typeof data.recipientRows)[number];
  const columns: Column<MatrixRow>[] = [
    {
      key: "recipient",
      label: t("rpt.outbound.colRecipient"),
      width: name,
      cell: (row) => <b>{row.key || t("rpt.kit.unknown")}</b>,
      total: t("rpt.kit.total"),
    },
    ...labels.map((label, index) => ({
      key: `bucket-${index}`,
      label,
      width: each,
      align: "right" as const,
      cell: (row: MatrixRow) => (
        <HeatCell value={row.cells[index]} steps={steps} />
      ),
      total: q(data.posted[index]),
    })),
    {
      key: "total",
      label: t("rpt.outbound.colTotal"),
      width: total,
      align: "right",
      cell: (row) => <b>{q(row.total)}</b>,
      total: q(data.totals.posted),
    },
  ];
  return (
    <Card
      flush
      title={title}
      sub={t("rpt.outbound.matrixSub")}
      tools={
        data.recipientRows.length > 0 ? (
          <ChartLegend
            items={[
              {
                name: t("rpt.kit.below", { value: q(steps[0]) }),
                color: "heat1",
              },
              {
                name: t("rpt.kit.between", {
                  from: q(steps[0]),
                  to: q(steps[1] - 1),
                }),
                color: "heat2",
              },
              {
                name: t("rpt.kit.atLeast", { value: q(steps[1]) }),
                color: "heat3",
              },
            ]}
          />
        ) : undefined
      }
    >
      <ReportTable
        name={title}
        minWidth={minWidth}
        rows={paging.rows}
        offset={paging.offset}
        rowKey={(row) => row.key}
        columns={columns}
      />
      {data.recipientRows.length > 10 ? (
        <Pager paging={paging} unit={t("rpt.outbound.recipientUnit")} />
      ) : null}
    </Card>
  );
}

type TodoItem = {
  key: string;
  name: string;
  pill: ReactNode;
  text: string;
  extra?: ReactNode;
  openLabel: string;
  onOpen?: () => void;
};

function TodoList({ items, empty }: { items: TodoItem[]; empty: string }) {
  const t = useT();
  const [all, setAll] = useState(false);
  if (items.length === 0) return <p className="hn-rk-none">{empty}</p>;
  const hidden = items.length - TODO;
  return (
    <div>
      <ul className="hn-rk-todo">
        {(all ? items : items.slice(0, TODO)).map((item) => (
          <li key={item.key}>
            <div className="hn-rk-todo__main">
              <span className="hn-rk-todo__name">
                <span>{item.name}</span>
                {item.pill}
              </span>
              <small>{item.text}</small>
              {item.extra}
            </div>
            {item.onOpen ? (
              <RowActionButton
                kind="view"
                aria-label={item.openLabel}
                onClick={item.onOpen}
              />
            ) : null}
          </li>
        ))}
      </ul>
      {hidden > 0 ? (
        <button
          type="button"
          className="hn-rk-textbtn"
          aria-expanded={all}
          onClick={() => setAll((value) => !value)}
        >
          {all
            ? t("rpt.outbound.showLess")
            : t("rpt.outbound.showMore", { count: formatQuantity(hidden) })}
        </button>
      ) : null}
    </div>
  );
}

function MatchFailed({ onRetry }: { onRetry: () => void }) {
  const t = useT();
  return (
    <div className="hn-rk-none" role="alert">
      <span>
        {t("rpt.outbound.matchFailed")}
        <button type="button" className="hn-rk-textbtn" onClick={onRetry}>
          {t("rpt.outbound.retry")}
        </button>
      </span>
    </div>
  );
}

function ProblemDialog({
  line,
  onClose,
}: {
  line: MatchLine;
  onClose: () => void;
}) {
  const t = useT();
  const facts: [string, ReactNode][] = [
    [t("rpt.outbound.errorSku"), line.sku || "–"],
    [t("rpt.outbound.errorReason"), problemText(t, line)],
    [t("rpt.outbound.errorFileName"), line.fileName || "–"],
    [t("rpt.outbound.errorRow"), line.rowNo || "–"],
    [
      t("rpt.outbound.errorUploaded"),
      [formatDateTime(line.uploadedAt), line.uploadedBy]
        .filter(Boolean)
        .join(" · "),
    ],
  ];
  return (
    <UiDialog
      open
      onClose={onClose}
      title={line.requestNo || line.fileName}
      actions={
        <UiButton appearance="outlined" onClick={onClose}>
          {t("common.close")}
        </UiButton>
      }
    >
      <Facts items={facts} />
      <p className="hn-rk-note hn-rk-hint">{t("rpt.outbound.errorHint")}</p>
    </UiDialog>
  );
}
