import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useT } from "@/shared/i18n/useT";
import { businessToday } from "@/shared/utils/date-time";
import { formatDate } from "@/shared/utils/format-date";
import { formatQuantity } from "@/shared/utils/format-number";
import { ROUTES } from "@/shared/constants/routes";
import { useAuthStore } from "@/shared/store/auth.store";
import {
  hasAnyWmsPermission,
  WMS_ACTION_PERMISSIONS,
} from "@/shared/constants/wms-permissions";
import { API_DATE } from "@/modules/reports/operations/report-format";
import { ReportExportButton } from "@/modules/reports/components/ReportExportAction";
import { useInventoryFlowSnapshot } from "@/modules/reports/inventory-flow/inventory-flow-api";
import { useStockReconcileSnapshot } from "@/modules/reports/stock-reconcile/stock-reconcile-api";
import { checkLabelOf } from "@/modules/reports/stock-reconcile/stock-reconcile-labels";
import {
  StockReconcileDrilldown,
  type ReconcileDetailView,
} from "@/modules/reports/stock-reconcile/StockReconcileDrilldown";
import { StockReconcileExportDialog } from "@/modules/reports/stock-reconcile/StockReconcileExportDialog";
import "@/modules/reports/stock-reconcile/stock-reconcile-report.css";
import { sum, type Period } from "@/modules/reports/kit/report-scale";
import {
  usePeriodBusy,
  useReportPeriod,
} from "@/modules/reports/kit/use-report-period";
import {
  BarList,
  ChartLegend,
  ColumnChart,
  DivergingBars,
  LineChart,
} from "@/modules/reports/kit/report-charts";
import { signed } from "@/modules/reports/kit/report-values";
import { usePaged } from "@/modules/reports/kit/use-paged";
import {
  Card,
  Code,
  FilterRow,
  FilterSelect,
  PeriodPicker,
  Pill,
  ReportBody,
  ReportHead,
  ReportPage,
  Row,
  Tabs,
} from "@/modules/reports/kit/report-kit";
import { PagedTable, type Column } from "@/modules/reports/kit/report-table";
import { useLedgerPayload } from "./stock-report-api";
import {
  buildStockReport,
  detailViewOf,
  documentCounts,
  topAndBottom,
  type StockReportData,
  type StockRow,
} from "./stock-report-model";
import "./stock-report.css";

/** Số mã hàng tối đa trên mỗi biểu đồ thanh. */
const TOP = 9;

type Tab = "reconcile" | "flow";

/** RPT-02 — Báo cáo tồn kho và đối soát (mẫu A chốt 26/12/2026). */
export default function StockReport() {
  const t = useT();
  const navigate = useNavigate();
  const { period, setPeriod, buckets, labels, tipTitles, unit } =
    useReportPeriod();
  const flow = useInventoryFlowSnapshot(period);
  const ledger = useLedgerPayload(period);
  // Đối soát luôn là số hiện tại: máy chủ không đối soát được một ngày đã qua.
  const reconciliation = useStockReconcileSnapshot({ asOf: "" });
  const busy = usePeriodBusy(
    `${period.from}|${period.to}`,
    flow.fetching || reconciliation.fetching,
  );
  const permissionCodes = useAuthStore((state) => state.permissionCodes);
  const isSuperAdmin = useAuthStore((state) => state.isSuperAdmin);
  const canExport = hasAnyWmsPermission(
    permissionCodes,
    WMS_ACTION_PERMISSIONS.EXPORT_REPORT,
    isSuperAdmin,
  );
  const [tab, setTab] = useState<Tab>("reconcile");
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("");
  const [result, setResult] = useState("");
  const [exporting, setExporting] = useState(false);
  const [opened, setOpened] = useState<{
    row: StockRow;
    view: ReconcileDetailView;
  } | null>(null);

  const data = useMemo(
    () =>
      buildStockReport({
        flow: flow.snapshot,
        reconciliation: reconciliation.snapshot.rows,
        buckets,
      }),
    [flow.snapshot, reconciliation.snapshot.rows, buckets],
  );
  const counts = useMemo(() => documentCounts(ledger.data), [ledger.data]);
  const source = useMemo(
    () =>
      tab === "reconcile"
        ? data.checked
        : data.rows
            .filter((row) => row.hasFlow)
            .sort((a, b) => a.skuCode.localeCompare(b.skuCode)),
    [data, tab],
  );
  const filtered = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase("vi");
    return source.filter(
      (row) =>
        (kind === "" || row.kind === kind) &&
        (result === "" || row.mismatch === (result === "mismatch")) &&
        (needle === "" ||
          `${row.skuCode} ${row.skuName}`
            .toLocaleLowerCase("vi")
            .includes(needle)),
    );
  }, [source, search, kind, result]);
  const paging = usePaged(
    filtered,
    [period.from, period.to, tab, search, kind, result].join("|"),
  );

  const refetch = () => {
    void flow.refetch();
    void ledger.refetch();
    void reconciliation.refetch();
  };
  const q = formatQuantity;
  const unitName = t(
    unit === "day"
      ? "rpt.kit.unitDay"
      : unit === "week"
        ? "rpt.kit.unitWeek"
        : "rpt.kit.unitMonth",
  );
  const topOf = (base: string, total: number) =>
    total > TOP
      ? `${base} · ${t("rpt.stock.topOf", { shown: TOP, total: q(total) })}`
      : base;
  const loading = flow.loading || reconciliation.loading;
  const error = flow.coreError ?? reconciliation.error;
  const past = period.to < businessToday().format(API_DATE);

  return (
    <ReportPage testId="rpt02-stock-reference">
      <ReportHead title={t("rpt.stock.title")}>
        <PeriodPicker value={period} onChange={setPeriod} />
        <ReportExportButton
          onClick={() => setExporting(true)}
          disabled={
            !canExport ||
            filtered.length === 0 ||
            loading ||
            busy ||
            error != null
          }
        />
      </ReportHead>
      <ReportBody loading={loading} busy={busy} error={error} onRetry={refetch}>
        <Equation data={data} period={period} counts={counts} />

        <Row>
          <Card
            title={t("rpt.stock.flowTitle", { unit: unitName })}
            sub={t("rpt.stock.flowSub")}
            tools={
              <ChartLegend
                items={[
                  { name: t("rpt.stock.inbound"), color: "s1" },
                  { name: t("rpt.stock.outbound"), color: "s2" },
                ]}
              />
            }
            grow={1.3}
            basis={500}
          >
            <ColumnChart
              title={t("rpt.stock.flowTitle", { unit: unitName })}
              labels={labels}
              tipTitles={tipTitles}
              series={[
                {
                  name: t("rpt.stock.inbound"),
                  color: "s1",
                  values: data.inbound,
                  labelled: true,
                },
                {
                  name: t("rpt.stock.outbound"),
                  color: "s2",
                  values: data.outbound,
                  labelled: true,
                },
              ]}
            />
          </Card>
          <Card
            title={t("rpt.stock.closingTitle", { unit: unitName })}
            sub={t("rpt.stock.closingSub")}
            grow={1}
            basis={400}
          >
            <LineChart
              title={t("rpt.stock.closingTitle", { unit: unitName })}
              labels={labels}
              tipTitles={tipTitles}
              area
              fromZero={false}
              series={[
                {
                  name: t("rpt.stock.closing"),
                  color: "s1",
                  values: data.closing,
                  labelled: true,
                },
              ]}
            />
          </Card>
        </Row>

        <Row>
          <Card
            title={t("rpt.stock.stockTitle")}
            sub={topOf(
              t("rpt.stock.stockSub", { day: formatDate(period.to) }),
              data.stock.length,
            )}
            grow={1}
            basis={310}
          >
            <BarList
              title={t("rpt.stock.stockTitle")}
              nameWidth={104}
              spread
              items={data.stock.slice(0, TOP).map((row) => ({
                key: row.skuCode,
                label: row.skuCode,
                value: Math.max(0, row.closing),
                text: q(row.closing),
              }))}
            />
          </Card>
          <Card
            title={t("rpt.stock.changeTitle")}
            sub={topOf(t("rpt.stock.changeSub"), data.changes.length)}
            grow={1}
            basis={310}
          >
            {data.changes.length === 0 ? (
              <p className="hn-rk-none">{t("rpt.stock.changeNone")}</p>
            ) : (
              <>
                <ChartLegend
                  items={[
                    { name: t("rpt.stock.increase"), color: "s1" },
                    { name: t("rpt.stock.decrease"), color: "s2" },
                  ]}
                />
                <DivergingBars
                  title={t("rpt.stock.changeTitle")}
                  nameWidth={104}
                  items={topAndBottom(data.changes, TOP).map((row) => ({
                    ...row,
                    label: row.key,
                  }))}
                />
              </>
            )}
          </Card>
          <Card
            title={t("rpt.stock.deltaTitle")}
            sub={topOf(t("rpt.stock.deltaSub"), data.checked.length)}
            grow={1}
            basis={310}
          >
            {data.checked.every((row) => row.delta === 0) ? (
              <p className="hn-rk-none">
                {t(
                  data.checked.length === 0
                    ? "rpt.kit.noneInPeriod"
                    : "rpt.stock.deltaNone",
                )}
              </p>
            ) : (
              <>
                <ChartLegend
                  items={[
                    { name: t("rpt.stock.over"), color: "s1" },
                    { name: t("rpt.stock.under"), color: "s2" },
                  ]}
                />
                <DivergingBars
                  title={t("rpt.stock.deltaTitle")}
                  nameWidth={104}
                  items={data.checked.slice(0, TOP).map((row) => ({
                    key: row.skuCode,
                    label: row.skuCode,
                    value: row.delta,
                  }))}
                />
              </>
            )}
          </Card>
        </Row>

        <Tabs<Tab>
          label={t("rpt.stock.tabsLabel")}
          value={tab}
          onChange={setTab}
          items={[
            { key: "reconcile", label: t("rpt.stock.tabReconcile") },
            { key: "flow", label: t("rpt.stock.tabFlow") },
          ]}
        />
        <FilterRow
          search={search}
          onSearch={setSearch}
          searchLabel={t("rpt.stock.search")}
          filtered={search !== "" || kind !== "" || result !== ""}
          onClear={() => {
            setSearch("");
            setKind("");
            setResult("");
          }}
        >
          <FilterSelect
            label={t("rpt.stock.filterKind")}
            value={kind}
            onChange={setKind}
            options={[
              { value: "PRODUCT", label: t("rpt.stock.kindProduct") },
              { value: "COMPONENT", label: t("rpt.stock.kindComponent") },
            ]}
          />
          <FilterSelect
            label={t("rpt.stock.filterResult")}
            value={result}
            onChange={setResult}
            options={[
              { value: "matched", label: t("rpt.stock.matched") },
              { value: "mismatch", label: t("rpt.stock.mismatch") },
            ]}
          />
        </FilterRow>
        {past && tab === "reconcile" ? (
          <p className="hn-rk-note">
            {t("rpt.stock.liveNote", { day: formatDate(period.to) })}
          </p>
        ) : null}
        <PagedTable
          name={t(
            tab === "reconcile"
              ? "rpt.stock.tabReconcile"
              : "rpt.stock.tabFlow",
          )}
          paging={paging}
          unit={t("rpt.stock.skuUnit")}
          size={tab === "reconcile" ? "large" : "dense"}
          minWidth={960}
          openWidth={7}
          columns={
            tab === "reconcile"
              ? reconcileColumns(t, filtered)
              : flowColumns(t, filtered)
          }
          rowKey={(row) => row.skuCode}
          empty={
            source.length === 0
              ? t("rpt.kit.noneInPeriod")
              : t("rpt.kit.noMatch")
          }
          onOpen={(row) =>
            setOpened({
              row,
              view: tab === "flow" ? "flow" : detailViewOf(row),
            })
          }
          openLabel={(row) => t("rpt.stock.openSku", { sku: row.skuCode })}
        />
      </ReportBody>

      {exporting ? (
        <StockReconcileExportDialog
          rows={filtered}
          pageRows={paging.rows}
          from={period.from}
          to={period.to}
          asOf={reconciliation.snapshot.as_of}
          onClose={() => setExporting(false)}
        />
      ) : null}
      {opened ? (
        <StockReconcileDrilldown
          row={opened.row}
          range={period}
          asOf={reconciliation.snapshot.as_of}
          view={opened.view}
          canExport={canExport}
          onViewChange={(view) =>
            setOpened((current) => current && { ...current, view })
          }
          onBack={() => setOpened(null)}
          onOpenInventory={() => navigate(ROUTES.INVENTORY)}
          onOpenTrace={() => navigate(ROUTES.REPORTS_TRACEABILITY)}
        />
      ) : null}
    </ReportPage>
  );
}

type T = ReturnType<typeof useT>;

const totalOf = (
  rows: StockRow[],
  field:
    | "opening"
    | "inbound"
    | "productOutbound"
    | "componentOutbound"
    | "reversal"
    | "closing"
    | "ledgerStock"
    | "actual"
    | "delta",
) => sum(rows.map((row) => row[field]));

function reconcileColumns(t: T, rows: StockRow[]): Column<StockRow>[] {
  const q = formatQuantity;
  return [
    {
      key: "index",
      label: "#",
      width: 5,
      align: "center",
      cell: (_, index) => index + 1,
    },
    {
      key: "sku",
      label: t("rpt.stock.colSku"),
      width: 33,
      cell: (row) => <Code sub={row.skuName}>{row.skuCode}</Code>,
      total: t("rpt.kit.total"),
    },
    {
      key: "ledger",
      label: t("rpt.stock.colLedger"),
      width: 14,
      align: "right",
      cell: (row) => q(row.ledgerStock),
      total: q(totalOf(rows, "ledgerStock")),
    },
    {
      key: "balance",
      label: t("rpt.stock.colBalance"),
      width: 16,
      align: "right",
      cell: (row) => q(row.actual),
      total: q(totalOf(rows, "actual")),
    },
    {
      key: "delta",
      label: t("rpt.stock.colDelta"),
      width: 12,
      align: "right",
      cell: (row) =>
        row.delta === 0 ? "0" : <b data-tone="bad">{signed(row.delta)}</b>,
      total: signed(totalOf(rows, "delta")),
    },
    {
      key: "result",
      label: t("rpt.stock.colResult"),
      width: 13,
      cell: (row) =>
        row.mismatch ? (
          <>
            <Pill tone="warn">{t("rpt.stock.mismatch")}</Pill>
            {/* Số lượng khớp mà vẫn lệch thì phải nói lệch ở đâu. */}
            {row.delta === 0 && row.checks.length > 0 ? (
              <small className="hn-rk-stock-check">
                {row.checks.map(checkLabelOf).join(", ")}
              </small>
            ) : null}
          </>
        ) : (
          <Pill tone="ok">{t("rpt.stock.matched")}</Pill>
        ),
      total: t("rpt.stock.mismatchCount", {
        count: q(rows.filter((row) => row.mismatch).length),
      }),
    },
  ];
}

function flowColumns(t: T, rows: StockRow[]): Column<StockRow>[] {
  const q = formatQuantity;
  const quantity = (
    key:
      | "opening"
      | "inbound"
      | "productOutbound"
      | "componentOutbound"
      | "closing",
    label: string,
  ): Column<StockRow> => ({
    key,
    label,
    width: 11,
    align: "right",
    cell: (row) => (key === "closing" ? <b>{q(row[key])}</b> : q(row[key])),
    total: q(totalOf(rows, key)),
  });
  return [
    {
      key: "sku",
      label: t("rpt.stock.colSku"),
      width: 27,
      cell: (row) => <Code sub={row.skuName}>{row.skuCode}</Code>,
      total: t("rpt.kit.total"),
    },
    quantity("opening", t("rpt.stock.colOpening")),
    quantity("inbound", t("rpt.stock.colInbound")),
    quantity("productOutbound", t("rpt.stock.colProduct")),
    quantity("componentOutbound", t("rpt.stock.colComponent")),
    {
      key: "reversal",
      label: t("rpt.stock.colReversal"),
      width: 11,
      align: "right",
      cell: (row) => signed(row.reversal),
      total: signed(totalOf(rows, "reversal")),
    },
    quantity("closing", t("rpt.stock.colClosing")),
  ];
}

/** Tồn đầu + nhập − xuất + hàng đảo = tồn cuối, đọc như một phép tính. */
function Equation({
  data: { totals },
  period,
  counts,
}: {
  data: StockReportData;
  period: Period;
  counts: Record<string, number>;
}) {
  const t = useT();
  const q = formatQuantity;
  const documents = (type: string) =>
    t("rpt.stock.documents", { count: q(counts[type] ?? 0) });
  const reversals = [
    ["rpt.stock.reversalInbound", -totals.receiptReversal],
    ["rpt.stock.reversalOutbound", totals.issueReversal],
    ["rpt.stock.reversalComponent", totals.componentReversal],
    ["rpt.stock.reversalOther", totals.unlinkedReversal],
  ] as const;
  const parts = [
    {
      label: t("rpt.stock.opening"),
      value: q(totals.opening),
      note: formatDate(period.from),
    },
    {
      sign: "+",
      label: t("rpt.stock.inbound"),
      value: q(totals.inbound),
      note: documents("RECEIPT"),
    },
    {
      sign: "−",
      label: t("rpt.stock.productOutbound"),
      value: q(totals.productOutbound),
      note: documents("ISSUE"),
    },
    {
      sign: "−",
      label: t("rpt.stock.componentOutbound"),
      value: q(totals.componentOutbound),
      note: documents("COMPONENT_ISSUE"),
    },
    {
      sign: "+",
      label: t("rpt.stock.reversal"),
      value: signed(totals.reversal),
      note:
        reversals
          .filter(([, value]) => value !== 0)
          .map(([key, value]) => t(key, { quantity: signed(value) }))
          .join(", ") || t("rpt.stock.reversalNone"),
    },
    {
      sign: "=",
      label: t("rpt.stock.closing"),
      value: q(totals.closing),
      note: formatDate(period.to),
      tone: "link",
    },
  ];
  return (
    <dl className="hn-rk-equation" aria-label={t("rpt.stock.balanceAria")}>
      {parts.map((part) => (
        <div key={part.label}>
          <dt>{part.label}</dt>
          <dd data-sign={part.sign}>
            <b data-tone={part.tone}>{part.value}</b>
            <small>{part.note}</small>
          </dd>
        </div>
      ))}
    </dl>
  );
}
