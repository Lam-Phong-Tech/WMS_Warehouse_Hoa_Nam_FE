import { useMemo, useState } from "react";
import dayjs from "dayjs";
import { useSearchParams } from "react-router-dom";
import { useT } from "@/shared/i18n/useT";
import { formatDate } from "@/shared/utils/format-date";
import { formatQuantity } from "@/shared/utils/format-number";
import { parseDateTime } from "@/shared/utils/date-time";
import { useAuthStore } from "@/shared/store/auth.store";
import {
  hasAnyWmsPermission,
  WMS_ACTION_PERMISSIONS,
} from "@/shared/constants/wms-permissions";
import {
  useInventoryFlowSnapshot,
  type FlowDocument,
} from "@/modules/reports/inventory-flow/inventory-flow-api";
import { InboundReportDetail } from "@/modules/reports/inventory-flow/InboundReportDetail";
import "@/modules/reports/inventory-flow/inbound-flow-report.css";
import { bucketsOf, heatSteps } from "@/modules/reports/kit/report-scale";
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
  SegmentList,
} from "@/modules/reports/kit/report-charts";
import {
  documentStatus,
  percent,
  signed,
  type ChartColor,
} from "@/modules/reports/kit/report-values";
import { usePaged } from "@/modules/reports/kit/use-paged";
import {
  Card,
  Code,
  DocumentStatusPill,
  Facts,
  FigureStrip,
  FilterRow,
  FilterSelect,
  PeriodPicker,
  ReportBody,
  ReportHead,
  ReportPage,
  Row,
  SectionHead,
  Stack,
} from "@/modules/reports/kit/report-kit";
import {
  HeatCell,
  PagedTable,
  Share,
  TableCard,
  type Column,
} from "@/modules/reports/kit/report-table";
import { DocumentHistoryExport } from "../DocumentHistoryExport";
import {
  buildInboundReport,
  supplierMatrix,
  type InboundDocumentRow,
  type InboundGroup,
} from "./inbound-report-model";

const STATUS_COLOR: Record<string, ChartColor> = {
  ok: "ok",
  info: "info",
  warn: "warn",
  bad: "bad",
  idle: "previous",
};

const emptyDocument = (id: string): FlowDocument => ({
  id,
  doc_type: "INBOUND",
  document_no: "",
  status: "",
  warehouse_code: "",
  counterpart: "",
  created_by_name: "",
  posted_at: "",
  document_date: "",
  drillKey: "",
});

/** RPT-01 — Báo cáo nhập kho (mẫu D chốt 26/12/2026). */
export default function InboundReport() {
  const t = useT();
  const { period, setPeriod, previous, buckets, labels, tipTitles, unit } =
    useReportPeriod();
  const current = useInventoryFlowSnapshot(period);
  const before = useInventoryFlowSnapshot(previous);
  const busy = usePeriodBusy(
    `${period.from}|${period.to}`,
    current.fetching || before.fetching,
  );
  const [searchParams, setSearchParams] = useSearchParams();
  const [opened, setOpened] = useState<FlowDocument | null>(null);
  const [search, setSearch] = useState("");
  const [supplier, setSupplier] = useState("");
  const [status, setStatus] = useState("");
  const canExport = useAuthStore((state) =>
    hasAnyWmsPermission(
      state.permissionCodes,
      WMS_ACTION_PERMISSIONS.EXPORT_REPORT,
      state.isSuperAdmin,
    ),
  );

  const data = useMemo(
    () =>
      buildInboundReport({
        current: current.snapshot,
        previous: before.snapshot,
        buckets,
        previousBuckets: bucketsOf(previous).buckets,
      }),
    [current.snapshot, before.snapshot, buckets, previous],
  );
  const matrix = useMemo(() => supplierMatrix(data), [data]);
  const steps = useMemo(
    () => heatSteps(matrix.rows.flatMap((row) => row.cells)),
    [matrix],
  );

  const filtered = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase("vi");
    return data.list.filter(
      ({ document, skus }) =>
        (supplier === "" || document.counterpart === supplier) &&
        (status === "" || document.status === status) &&
        (needle === "" ||
          [document.document_no, document.counterpart, ...skus].some((value) =>
            value.toLocaleLowerCase("vi").includes(needle),
          )),
    );
  }, [data.list, search, supplier, status]);
  const paging = usePaged(
    filtered,
    [period.from, period.to, search, supplier, status].join("|"),
  );

  // Liên kết từ thông báo và phiếu khác mở thẳng một phiếu, kể cả ngoài kỳ.
  const linkedId = searchParams.get("document");
  const active = linkedId
    ? (current.snapshot.documents.find(
        (row) => row.id === linkedId && row.doc_type === "INBOUND",
      ) ?? emptyDocument(linkedId))
    : opened;
  if (active)
    return (
      <ReportPage testId="rpt01-inbound-reference">
        <div className="hn-inbound-report">
          <InboundReportDetail
            key={active.id}
            document={active}
            range={period}
            canExport={canExport}
            onBack={() => {
              setOpened(null);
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
          />
        </div>
      </ReportPage>
    );

  const { totals } = data;
  const unitName = t(
    unit === "day"
      ? "rpt.kit.unitDay"
      : unit === "week"
        ? "rpt.kit.unitWeek"
        : "rpt.kit.unitMonth",
  );
  const unknown = t("rpt.kit.unknown");
  const q = formatQuantity;
  const suffix = `${period.from}-${period.to}`;
  const stem = (part: string) =>
    `${t("rpt.inbound.fileStem")}-${part}-${suffix}`;
  const change = totals.posted - totals.previousPosted;

  const shareColumns = (
    first: string,
    options: { sku?: boolean } = {},
  ): Column<InboundGroup>[] => [
    {
      key: "name",
      label: first,
      width: 30,
      cell: (row) => (
        <Code sub={options.sku ? data.skuName(row.key) : undefined}>
          {row.name || unknown}
        </Code>
      ),
      raw: (row) => row.name || unknown,
      total: t("rpt.kit.total"),
    },
    {
      key: "documents",
      label: t("rpt.inbound.colDocuments"),
      width: 12,
      align: "right",
      cell: (row) => q(row.documents),
      raw: (row) => row.documents,
      // Một phiếu có thể có nhiều mã nên cộng số phiếu theo mã là sai.
      total: options.sku ? "" : q(totals.postedDocuments),
    },
    {
      key: "posted",
      label: t("rpt.inbound.posted"),
      width: 17,
      align: "right",
      cell: (row) => q(row.posted),
      raw: (row) => row.posted,
      total: q(totals.posted),
    },
    {
      key: "net",
      label: t("rpt.inbound.net"),
      width: 18,
      align: "right",
      cell: (row) => <b>{q(row.net)}</b>,
      raw: (row) => row.net,
      total: q(totals.net),
    },
    {
      key: "share",
      label: t("rpt.kit.share"),
      width: 23,
      cell: (row) => <Share value={row.posted} total={totals.posted} />,
      raw: (row) => percent(row.posted, totals.posted),
      total: totals.posted > 0 ? "100%" : "–",
    },
  ];

  const listColumns: Column<InboundDocumentRow>[] = [
    {
      key: "code",
      label: t("rpt.inbound.colCode"),
      width: 13.6,
      cell: ({ document }) => <Code>{document.document_no}</Code>,
    },
    {
      key: "day",
      label: t("rpt.inbound.colDate"),
      width: 10.5,
      cell: (row) => formatDate(row.day),
    },
    {
      key: "supplier",
      label: t("rpt.inbound.colSupplier"),
      width: 14.6,
      cell: ({ document }) => document.counterpart || unknown,
    },
    {
      key: "lines",
      label: t("rpt.inbound.colLines"),
      width: 6.5,
      align: "right",
      cell: (row) => q(row.skus.length),
    },
    {
      key: "expected",
      label: t("rpt.inbound.colExpected"),
      width: 8.8,
      align: "right",
      cell: (row) => q(row.expected),
    },
    {
      key: "received",
      label: t("rpt.inbound.colReceived"),
      width: 8.8,
      align: "right",
      cell: (row) =>
        row.document.status === "CANCELLED" ? "–" : <b>{q(row.received)}</b>,
    },
    {
      key: "missing",
      label: t("rpt.inbound.colMissing"),
      width: 8.6,
      align: "right",
      cell: (row) => {
        if (row.document.status === "CANCELLED") return "–";
        const gap = row.received - row.expected;
        return gap === 0 ? "0" : <b data-tone="warn">{signed(gap)}</b>;
      },
    },
    {
      key: "status",
      label: t("rpt.inbound.colStatus"),
      width: 11.1,
      cell: ({ document }) => <DocumentStatusPill status={document.status} />,
    },
    {
      key: "creator",
      label: t("rpt.inbound.colCreator"),
      width: 12.5,
      cell: ({ document }) => document.created_by_name || unknown,
    },
  ];

  return (
    <ReportPage testId="rpt01-inbound-reference">
      <ReportHead title={t("rpt.inbound.title")}>
        <PeriodPicker value={period} onChange={setPeriod} />
        <DocumentHistoryExport
          direction="inbound"
          period={period}
          filters={[
            supplier,
            status && documentStatus(status, t).label,
            search,
          ]}
          status={status}
          all={filtered.map((row) => row.document.document_no)}
          page={paging.rows.map((row) => row.document.document_no)}
          ready={!current.loading && !busy && current.coreError == null}
        />
      </ReportHead>
      <ReportBody
        loading={current.loading || before.loading}
        busy={busy}
        error={current.coreError ?? before.coreError}
        notice={current.error ? t("rpt.kit.reversalsMissing") : null}
        onRetry={() => {
          void current.refetch();
          void before.refetch();
        }}
      >
        <FigureStrip
          items={[
            {
              key: "posted",
              label: t("rpt.inbound.posted"),
              value: q(totals.posted),
              note:
                totals.previousPosted === 0
                  ? t("rpt.kit.products")
                  : change === 0
                    ? t("rpt.kit.same")
                    : t(change > 0 ? "rpt.kit.up" : "rpt.kit.down", {
                        value: percent(Math.abs(change), totals.previousPosted),
                      }),
            },
            {
              key: "reversed",
              label: t("rpt.inbound.reversed"),
              value: signed(-totals.reversed),
              note: `${q(totals.reversalDocuments)} ${t("rpt.kit.documents")}`,
              tone: totals.reversed > 0 ? "bad" : undefined,
            },
            {
              key: "net",
              label: t("rpt.inbound.net"),
              value: q(totals.net),
              note: t("rpt.kit.products"),
            },
            {
              key: "documents",
              label: t("rpt.inbound.postedDocuments"),
              value: `${q(totals.postedDocuments)} / ${q(data.list.length)}`,
            },
            {
              key: "average",
              label: t("rpt.inbound.averagePerDocument"),
              value: totals.postedDocuments
                ? q(Math.round(totals.posted / totals.postedDocuments))
                : "–",
              note: t("rpt.kit.products"),
            },
            {
              key: "open",
              label: t("rpt.inbound.open"),
              value: q(data.open.length),
              note: t("rpt.kit.documents"),
              tone: data.open.length > 0 ? "warn" : undefined,
            },
          ]}
        />

        <Row>
          <Card
            title={t("rpt.inbound.dailyTitle", { unit: unitName })}
            sub={t("rpt.inbound.dailySub", {
              unit: unitName,
              period: periodText(previous),
            })}
            tools={
              <ChartLegend
                items={[
                  { name: t("rpt.kit.previousPeriod"), color: "previous" },
                  { name: t("rpt.kit.thisPeriod"), color: "s1" },
                ]}
              />
            }
            grow={1.8}
            basis={560}
          >
            <ColumnChart
              title={t("rpt.inbound.dailyTitle", { unit: unitName })}
              labels={labels}
              tipTitles={tipTitles}
              series={[
                {
                  name: t("rpt.kit.previousPeriod"),
                  color: "previous",
                  values: data.previousPosted,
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
            title={t("rpt.inbound.progressTitle")}
            sub={t("rpt.inbound.progressSub", { count: q(data.list.length) })}
            grow={1}
            basis={320}
            foot={
              <Facts
                items={[
                  [
                    t("rpt.inbound.notPosted"),
                    t("rpt.inbound.notPostedValue", {
                      quantity: q(totals.openQuantity),
                      count: q(data.open.length),
                    }),
                  ],
                  [
                    t("rpt.inbound.scanned"),
                    t("rpt.inbound.scannedValue", {
                      quantity: q(totals.openScanned),
                    }),
                  ],
                ]}
              />
            }
          >
            <SegmentList
              title={t("rpt.inbound.progressTitle")}
              text={(value) => `${q(value)} ${t("rpt.kit.documents")}`}
              parts={["POSTED", "SCANNING", "DRAFT", "CANCELLED"].map(
                (code) => {
                  const { label, tone } = documentStatus(code, t);
                  return {
                    key: code,
                    name: label,
                    color: STATUS_COLOR[tone],
                    value:
                      data.statuses.find((row) => row.status === code)?.count ??
                      0,
                  };
                },
              )}
            />
          </Card>
        </Row>

        <Row>
          <Card
            title={t("rpt.inbound.cumulativeTitle")}
            sub={t("rpt.inbound.cumulativeSub", { unit: unitName })}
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
            grow={1.35}
            basis={520}
          >
            <LineChart
              title={t("rpt.inbound.cumulativeTitle")}
              labels={labels}
              tipTitles={tipTitles}
              series={[
                {
                  name: t("rpt.kit.previousPeriod"),
                  color: "previous",
                  values: data.previousCumulative,
                  dashed: true,
                },
                {
                  name: t("rpt.kit.thisPeriod"),
                  color: "s1",
                  values: data.cumulative,
                  labelled: true,
                },
              ]}
            />
          </Card>
          <Card
            title={t("rpt.inbound.topTitle")}
            sub={t("rpt.inbound.postedItems")}
            grow={1}
            basis={400}
          >
            <BarList
              title={t("rpt.inbound.topTitle")}
              items={data.skus
                .filter((row) => row.posted > 0)
                .slice(0, 6)
                .map((row) => ({
                  key: row.key,
                  label: row.name || unknown,
                  value: row.posted,
                }))}
            />
          </Card>
        </Row>

        <TableCard
          title={t("rpt.inbound.byDayTitle", { unit: unitName })}
          sub={t("rpt.inbound.byDaySub", { unit: unitName })}
          fileStem={stem("ngay")}
          pageUnit={unitName}
          minWidth={960}
          rows={data.days}
          rowKey={(row) => row.key}
          columns={[
            {
              key: "day",
              label: t("rpt.inbound.colDay"),
              width: 14,
              cell: (_, index) => <b>{tipTitles[index]}</b>,
              raw: (_, index) => tipTitles[index],
              total: t("rpt.kit.wholePeriod"),
            },
            {
              key: "documents",
              label: t("rpt.inbound.colPostedDocuments"),
              width: 11,
              align: "right",
              cell: (row) => q(row.documents),
              raw: (row) => row.documents,
              total: q(totals.postedDocuments),
            },
            {
              key: "skus",
              label: t("rpt.inbound.colSkuCount"),
              width: 11,
              align: "right",
              cell: (row) => q(row.skus),
              raw: (row) => row.skus,
              total: q(totals.skus),
            },
            {
              key: "posted",
              label: t("rpt.inbound.posted"),
              width: 11,
              align: "right",
              cell: (row) => <b>{q(row.posted)}</b>,
              raw: (row) => row.posted,
              total: q(totals.posted),
            },
            {
              key: "cumulative",
              label: t("rpt.inbound.colCumulative"),
              width: 10,
              align: "right",
              cell: (row) => q(row.cumulative),
              raw: (row) => row.cumulative,
              total: q(totals.posted),
            },
            {
              key: "previous",
              label: t("rpt.kit.previousPeriod"),
              width: 10,
              align: "right",
              cell: (row) => q(row.previous),
              raw: (row) => row.previous,
              total: q(totals.previousPosted),
            },
            {
              key: "difference",
              label: t("rpt.inbound.colDifference"),
              width: 11,
              align: "right",
              cell: (row) => <Difference value={row.posted - row.previous} />,
              raw: (row) => row.posted - row.previous,
              total: signed(change),
            },
            {
              key: "reversed",
              label: t("rpt.inbound.reversed"),
              width: 11,
              align: "right",
              cell: (row) =>
                row.reversed === 0 ? (
                  "0"
                ) : (
                  <b data-tone="bad">{signed(-row.reversed)}</b>
                ),
              raw: (row) => -row.reversed,
              total: signed(-totals.reversed),
            },
            {
              key: "net",
              label: t("rpt.inbound.net"),
              width: 11,
              align: "right",
              cell: (row) => q(row.posted - row.reversed),
              raw: (row) => row.posted - row.reversed,
              total: q(totals.net),
            },
          ]}
        />

        <TableCard
          title={t("rpt.inbound.matrixTitle")}
          sub={t("rpt.inbound.matrixSub")}
          fileStem={stem("ncc-ma-hang")}
          pageUnit={t("rpt.inbound.colSupplier").toLocaleLowerCase()}
          minWidth={940}
          tools={
            matrix.rows.length > 0 ? (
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
          rows={matrix.rows}
          rowKey={(row) => row.key}
          columns={[
            {
              key: "supplier",
              label: t("rpt.inbound.colSupplier"),
              width:
                100 - 12 * matrix.heads.length - (matrix.rest ? 10 : 0) - 10,
              cell: (row) => <b>{row.key || unknown}</b>,
              raw: (row) => row.key || unknown,
              total: t("rpt.kit.total"),
            },
            ...matrix.heads.map((sku, index) => ({
              key: `sku-${sku}`,
              label: sku || unknown,
              width: 12,
              align: "right" as const,
              cell: (row: (typeof matrix.rows)[number]) => (
                <HeatCell value={row.cells[index]} steps={steps} />
              ),
              raw: (row: (typeof matrix.rows)[number]) => row.cells[index],
              total: q(matrix.totals[index]),
            })),
            ...(matrix.rest
              ? [
                  {
                    key: "other",
                    label: t("rpt.inbound.matrixOther"),
                    width: 10,
                    align: "right" as const,
                    cell: (row: (typeof matrix.rows)[number]) => q(row.other),
                    raw: (row: (typeof matrix.rows)[number]) => row.other,
                    total: q(matrix.otherTotal),
                  },
                ]
              : []),
            {
              key: "total",
              label: t("rpt.inbound.colTotal"),
              width: 10,
              align: "right",
              cell: (row) => <b>{q(row.total)}</b>,
              raw: (row) => row.total,
              total: q(totals.posted),
            },
          ]}
        />

        <Row>
          <Stack grow={1} basis={480}>
            <TableCard
              title={t("rpt.inbound.bySupplierTitle")}
              sub={t("rpt.inbound.postedDocumentsSub")}
              fileStem={stem("ncc")}
              pageUnit={t("rpt.inbound.colSupplier").toLocaleLowerCase()}
              minWidth={490}
              rows={data.suppliers}
              rowKey={(row) => row.key}
              columns={shareColumns(t("rpt.inbound.colSupplier"))}
            />
            <TableCard
              title={t("rpt.inbound.byCreatorTitle")}
              sub={t("rpt.inbound.postedDocumentsSub")}
              fileStem={stem("nguoi-tao")}
              pageUnit={t("rpt.inbound.colCreator").toLocaleLowerCase()}
              minWidth={490}
              rows={data.creators}
              rowKey={(row) => row.key}
              columns={shareColumns(t("rpt.inbound.colCreator"))}
            />
          </Stack>
          <TableCard
            title={t("rpt.inbound.bySkuTitle")}
            sub={t("rpt.inbound.bySkuSub")}
            fileStem={stem("ma-hang")}
            pageUnit={t("rpt.inbound.colSku").toLocaleLowerCase()}
            minWidth={490}
            grow={1}
            basis={480}
            rows={data.skus}
            rowKey={(row) => row.key}
            columns={shareColumns(t("rpt.inbound.colSku"), { sku: true })}
          />
        </Row>

        <Row align="start">
          <TableCard
            title={t("rpt.inbound.openTitle")}
            sub={
              data.open.length > 0
                ? t("rpt.inbound.openSub", { count: q(data.open.length) })
                : undefined
            }
            fileStem={stem("chua-xong")}
            pageUnit={t("rpt.kit.documents")}
            minWidth={450}
            grow={1}
            basis={445}
            rows={data.open}
            rowKey={(row) => row.document.id}
            empty={t("rpt.inbound.openNone")}
            onOpen={(row) => setOpened(row.document)}
            openLabel={(row) =>
              t("rpt.kit.openDocument", { document: row.document.document_no })
            }
            openWidth={12}
            columns={[
              {
                key: "document",
                label: t("rpt.inbound.colDocument"),
                width: 38,
                cell: (row) => (
                  <Code
                    sub={`${row.document.counterpart || unknown} · ${dayjs(row.day).format("DD/MM")}`}
                  >
                    {row.document.document_no}
                  </Code>
                ),
                raw: (row) => row.document.document_no,
              },
              {
                key: "status",
                label: t("rpt.inbound.colStatus"),
                width: 24,
                cell: (row) => (
                  <DocumentStatusPill status={row.document.status} />
                ),
                raw: (row) => documentStatus(row.document.status, t).label,
              },
              {
                key: "scanned",
                label: t("rpt.inbound.colScanned"),
                width: 26,
                cell: (row) => (
                  <>
                    <b>{`${q(row.received)} / ${q(row.expected)}`}</b>
                    <Meter value={row.received} total={row.expected} />
                  </>
                ),
                raw: (row) => `${row.received} / ${row.expected}`,
              },
            ]}
          />
          <TableCard
            title={t("rpt.inbound.reversalTitle")}
            sub={
              data.reversals.length > 0
                ? t("rpt.inbound.reversalSub")
                : undefined
            }
            fileStem={stem("hang-dao")}
            pageUnit={t("rpt.kit.documents")}
            minWidth={520}
            grow={1}
            basis={515}
            rows={data.reversals}
            rowKey={(row) => row.key}
            empty={t("rpt.inbound.reversalNone")}
            columns={[
              {
                key: "document",
                label: t("rpt.inbound.colReversal"),
                width: 25,
                cell: (row) => {
                  const at = parseDateTime(row.postedAt);
                  return (
                    <Code
                      sub={
                        at?.isValid()
                          ? t("rpt.inbound.atTime", {
                              date: at.format("DD/MM"),
                              time: at.format("HH:mm"),
                            })
                          : undefined
                      }
                    >
                      {row.documentNo || unknown}
                    </Code>
                  );
                },
                raw: (row) => row.documentNo,
                total: t("rpt.kit.total"),
              },
              {
                key: "original",
                label: t("rpt.inbound.colOriginal"),
                width: 23,
                cell: (row) => (
                  <Code sub={row.supplier || undefined}>
                    {row.originalNo || unknown}
                  </Code>
                ),
                raw: (row) => row.originalNo,
              },
              {
                key: "sku",
                label: t("rpt.inbound.colSku"),
                width: 20,
                cell: (row) => <b>{row.sku}</b>,
                raw: (row) => row.sku,
              },
              {
                key: "creator",
                label: t("rpt.inbound.colReverser"),
                width: 17,
                cell: (row) => row.creator || unknown,
                raw: (row) => row.creator,
              },
              {
                key: "quantity",
                label: t("rpt.inbound.colQuantity"),
                width: 15,
                align: "right",
                cell: (row) => <b data-tone="bad">{signed(-row.quantity)}</b>,
                raw: (row) => -row.quantity,
                total: signed(-totals.reversed),
              },
            ]}
          />
        </Row>

        <SectionHead title={t("rpt.inbound.listTitle")} />
        <FilterRow
          search={search}
          onSearch={setSearch}
          searchLabel={t("rpt.inbound.listSearch")}
          filtered={search !== "" || supplier !== "" || status !== ""}
          onClear={() => {
            setSearch("");
            setSupplier("");
            setStatus("");
          }}
        >
          <FilterSelect
            label={t("rpt.inbound.filterSupplier")}
            value={supplier}
            onChange={setSupplier}
            options={[
              ...new Set(data.list.map((row) => row.document.counterpart)),
            ]
              .filter(Boolean)
              .sort((a, b) => a.localeCompare(b, "vi"))
              .map((name) => ({ value: name, label: name }))}
          />
          <FilterSelect
            label={t("rpt.inbound.filterStatus")}
            value={status}
            onChange={setStatus}
            options={data.statuses.map((row) => ({
              value: row.status,
              label: documentStatus(row.status, t).label,
            }))}
          />
        </FilterRow>
        <PagedTable
          name={t("rpt.inbound.listTitle")}
          paging={paging}
          unit={t("rpt.kit.documents")}
          minWidth={1000}
          columns={listColumns}
          rowKey={(row) => row.document.id}
          empty={
            data.list.length === 0
              ? t("rpt.kit.noneInPeriod")
              : t("rpt.kit.noMatch")
          }
          onOpen={(row) => setOpened(row.document)}
          openLabel={(row) =>
            t("rpt.kit.openDocument", { document: row.document.document_no })
          }
        />
      </ReportBody>
    </ReportPage>
  );
}

function Difference({ value }: { value: number }) {
  if (value === 0) return <>0</>;
  return <b data-tone={value > 0 ? "ok" : "bad"}>{signed(value)}</b>;
}
