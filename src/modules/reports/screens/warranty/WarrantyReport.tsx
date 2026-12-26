import { useMemo, useState } from "react";
import { useT } from "@/shared/i18n/useT";
import { useCanAny } from "@/shared/components/permission";
import { WMS_PERMISSION_CATALOG } from "@/shared/constants/wms-permissions";
import { businessToday } from "@/shared/utils/date-time";
import { formatDate } from "@/shared/utils/format-date";
import { formatQuantity } from "@/shared/utils/format-number";
import { ComponentIssueModal } from "@/modules/warranty/components/ComponentIssueModal";
import { WarrantyDetailModal } from "@/modules/warranty/components/WarrantyDetailModal";
import { maskWarrantyName } from "@/modules/warranty/constants";
import {
  useComponentIssueDocuments,
  useComponentUsage,
  useInventoryBalance,
  useWarrantyCases,
  useWarrantyReport,
} from "@/modules/reports/operations/report-data";
import {
  API_DATE,
  n,
  objectOf,
} from "@/modules/reports/operations/report-format";
import {
  EXPORT_ROW_LIMIT,
  useReportExport,
} from "@/modules/reports/operations/report-export";
import {
  usePeriodBusy,
  useReportPeriod,
} from "@/modules/reports/kit/use-report-period";
import {
  Card,
  Code,
  FilterRow,
  FilterSelect,
  PeriodPicker,
  ReportBody,
  ReportHead,
  ReportPage,
  Row,
  SectionHead,
  Switch,
} from "@/modules/reports/kit/report-kit";
import {
  BarList,
  ColumnChart,
  type BarItem,
} from "@/modules/reports/kit/report-charts";
import { PagedTable, type Column } from "@/modules/reports/kit/report-table";
import { usePaged } from "@/modules/reports/kit/use-paged";
import type { ChartColor } from "@/modules/reports/kit/report-values";
import { WarrantyBoard } from "./WarrantyBoard";
import { DuePill, StagePill, UsedParts } from "./WarrantyCells";
import { WarrantyParts } from "./WarrantyParts";
import {
  WarrantyExportNotices,
  WarrantyReportExport,
} from "./WarrantyReportExport";
import { DUE_LABEL } from "./warranty-labels";
import {
  buildWarrantyParts,
  buildWarrantyProgress,
  buildWarrantyRows,
  customerNamesOf,
  DUE_GROUPS,
  filterWarrantyRows,
  partNamesOf,
  postedPartIssues,
  stockByCode,
  type DueGroup,
  type WarrantyRow,
} from "./warranty-report-model";
import "./warranty-report.css";

const DUE_COLOR: Record<DueGroup, ChartColor> = {
  overdue: "bad",
  today: "warn",
  soon: "s1",
  later: "s1",
  none: "idle",
};
const TOP_CUSTOMERS = 5;

type IssueTarget = {
  caseId: string;
  caseCode?: string;
  caseActive: boolean;
  documentId?: string | null;
};

/** RPT-06 — Báo cáo bảo hành và linh kiện (mẫu B chốt 26/12/2026). */
export default function WarrantyReport() {
  const t = useT();
  const { period, setPeriod, buckets, labels, tipTitles, unit } =
    useReportPeriod();
  const [view, setView] = useState<"progress" | "parts">("progress");
  const [layout, setLayout] = useState<"board" | "table">("board");
  const [search, setSearch] = useState("");
  const [due, setDue] = useState("");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [issueTarget, setIssueTarget] = useState<IssueTarget | null>(null);

  const mayReadCases = useCanAny([
    WMS_PERMISSION_CATALOG.WARRANTY_VIEW,
    WMS_PERMISSION_CATALOG.WARRANTY_MANAGE,
  ]);
  const mayReadPii = useCanAny([WMS_PERMISSION_CATALOG.WARRANTY_PII_VIEW]);
  const showNames = mayReadCases && mayReadPii;
  const mayReadIssues = useCanAny([
    WMS_PERMISSION_CATALOG.WARRANTY_COMPONENT_ISSUE,
  ]);
  const mayReadStock = useCanAny([
    WMS_PERMISSION_CATALOG.REPORT_STOCK_RECONCILE_VIEW,
  ]);

  const exporter = useReportExport();
  const source = useWarrantyReport(period);
  const usage = useComponentUsage(period);
  const cases = useWarrantyCases({ enabled: showNames });
  const issues = useComponentIssueDocuments({
    enabled: mayReadIssues && view === "parts",
  });
  const stock = useInventoryBalance({
    enabled: mayReadStock && view === "parts",
  });
  const busy = usePeriodBusy(
    `${period.from}|${period.to}`,
    source.isFetching || usage.isFetching,
  );

  const today = businessToday().format(API_DATE);
  const rows = useMemo(
    () =>
      buildWarrantyRows(source.data, {
        today,
        partNames: partNamesOf(usage.data),
        customerNames: showNames ? customerNamesOf(cases.data) : undefined,
        // Che ở đây kể cả khi máy chủ lỡ trả tên thật cho người thiếu quyền.
        mask: mayReadPii ? (name) => name : maskWarrantyName,
      }),
    [source.data, today, usage.data, showNames, mayReadPii, cases.data],
  );
  const filtered = useMemo(
    () => filterWarrantyRows(rows, search, due),
    [rows, search, due],
  );
  const progress = useMemo(
    () => buildWarrantyProgress(filtered, buckets),
    [filtered, buckets],
  );
  const parts = useMemo(
    () =>
      buildWarrantyParts(filtered, buckets, {
        issues:
          mayReadIssues && issues.data
            ? postedPartIssues(issues.data)
            : undefined,
        stock: mayReadStock && stock.data ? stockByCode(stock.data) : undefined,
      }),
    [filtered, buckets, mayReadIssues, issues.data, mayReadStock, stock.data],
  );
  // Tệp do máy chủ dựng cho cả kỳ nên trần dòng tính trên cả kỳ.
  const exportTotal = Math.max(
    rows.length,
    n(objectOf(source.data?.pagination).total),
  );
  const resetKey = [period.from, period.to, search, due].join("|");
  const paging = usePaged(progress.list, resetKey);

  const q = formatQuantity;
  const unitName = t(
    unit === "day"
      ? "rpt.kit.unitDay"
      : unit === "week"
        ? "rpt.kit.unitWeek"
        : "rpt.kit.unitMonth",
  );
  const empty =
    rows.length === 0 ? t("rpt.kit.noneInPeriod") : t("rpt.kit.noMatch");
  const open = (row: WarrantyRow) => setDetailId(row.id);
  const receivedTitle = t("rpt.warranty.receivedTitle", { unit: unitName });

  const dueNote = (group: DueGroup, waiting: number) =>
    group === "overdue"
      ? t("rpt.warranty.dueFirst")
      : group === "today"
        ? formatDate(today)
        : waiting > 0
          ? t("rpt.warranty.dueWaiting", { count: q(waiting) })
          : undefined;

  const customerItems: BarItem[] = progress.customers
    .slice(0, TOP_CUSTOMERS)
    .map((row) => ({
      key: row.name || "unknown",
      label: row.name || t("rpt.kit.unknown"),
      value: row.value,
    }));
  const otherCustomers = progress.customers.slice(TOP_CUSTOMERS);
  if (otherCustomers.length > 0)
    customerItems.push({
      key: "other",
      label: t("rpt.warranty.customerOther", {
        count: q(otherCustomers.length),
      }),
      value: otherCustomers.reduce((total, row) => total + row.value, 0),
      color: "idle",
    });
  // Tên đã che không phân biệt được hai khách khác nhau nên không đếm theo nó.
  const customerNote = !showNames
    ? t("rpt.warranty.customerNoAccess")
    : cases.isError
      ? t("rpt.warranty.customerFailed")
      : cases.isLoading
        ? t("rpt.warranty.customerLoading")
        : "";

  const columns: Column<WarrantyRow>[] = [
    {
      key: "index",
      label: "#",
      width: 4.3,
      align: "center",
      cell: (_, index) => index + 1,
    },
    {
      key: "case",
      label: t("rpt.warranty.colCase"),
      width: 13,
      cell: (row) => (
        <Code
          sub={
            row.serial
              ? t("rpt.warranty.serial", { serial: row.serial })
              : undefined
          }
        >
          {row.caseNo}
        </Code>
      ),
    },
    {
      key: "product",
      label: t("rpt.warranty.colProduct"),
      width: 13.2,
      cell: (row) => (
        <Code sub={row.skuName || undefined}>
          {row.sku || t("rpt.kit.unknown")}
        </Code>
      ),
    },
    {
      key: "customer",
      label: t("rpt.warranty.colCustomer"),
      width: 12.3,
      cell: (row) => row.customer || t("rpt.kit.unknown"),
    },
    {
      key: "received",
      label: t("rpt.warranty.colReceived"),
      width: 10.7,
      cell: (row) => formatDate(row.receivedDay),
    },
    {
      key: "due",
      label: t("rpt.warranty.colDue"),
      width: 16,
      cell: (row) => (
        <>
          {row.dueDay ? <div>{formatDate(row.dueDay)}</div> : null}
          {row.due ? <DuePill row={row} /> : row.dueDay ? null : "–"}
        </>
      ),
    },
    {
      key: "parts",
      label: t("rpt.warranty.colParts"),
      width: 11.7,
      cell: (row) => <UsedParts row={row} />,
    },
    {
      key: "stage",
      label: t("rpt.warranty.colStage"),
      width: 13.8,
      cell: (row) => <StagePill stage={row.stage} />,
    },
  ];

  return (
    <ReportPage testId="report-07-warranty-components">
      <ReportHead title={t("rpt.warranty.title")}>
        <PeriodPicker value={period} onChange={setPeriod} />
        <WarrantyReportExport
          exporter={exporter}
          period={period}
          filters={[due && t(DUE_LABEL[due as DueGroup]), search.trim()]}
          all={progress.list.map((row) => row.caseNo)}
          page={paging.rows.map((row) => row.caseNo)}
          ready={
            !source.isLoading &&
            !busy &&
            !source.isError &&
            exportTotal <= EXPORT_ROW_LIMIT
          }
        />
      </ReportHead>
      <WarrantyExportNotices exporter={exporter} total={exportTotal} />
      <ReportBody
        loading={source.isLoading || usage.isLoading}
        busy={busy}
        error={source.error}
        onRetry={() => void source.refetch()}
      >
        <div className="hn-wr-bar">
          <Switch
            label={t("rpt.warranty.viewAria")}
            value={view}
            onChange={setView}
            items={[
              { key: "progress", label: t("rpt.warranty.viewProgress") },
              { key: "parts", label: t("rpt.warranty.viewParts") },
            ]}
          />
          <FilterRow
            search={search}
            onSearch={setSearch}
            searchLabel={t("rpt.warranty.search")}
            filtered={search !== "" || due !== ""}
            onClear={() => {
              setSearch("");
              setDue("");
            }}
          >
            <FilterSelect
              label={t("rpt.warranty.filterDue")}
              value={due}
              onChange={setDue}
              options={DUE_GROUPS.map((group) => ({
                value: group,
                label: t(DUE_LABEL[group]),
              }))}
            />
          </FilterRow>
        </div>

        {view === "parts" ? (
          <WarrantyParts
            data={parts}
            labels={labels}
            tipTitles={tipTitles}
            unitName={unitName}
            empty={empty}
            resetKey={resetKey}
            onOpen={open}
            issueNote={
              !mayReadIssues
                ? t("rpt.warranty.issuedNoAccess")
                : issues.isError
                  ? t("rpt.warranty.issuedFailed")
                  : t("rpt.warranty.issuedLoading")
            }
            stockNote={
              !mayReadStock
                ? t("rpt.warranty.stockNoAccess")
                : stock.isError
                  ? t("rpt.warranty.stockFailed")
                  : ""
            }
          />
        ) : (
          <>
            <Row>
              <Card
                title={receivedTitle}
                sub={t("rpt.warranty.receivedSub", {
                  count: q(filtered.length),
                })}
                basis={320}
              >
                {filtered.length === 0 ? (
                  <p className="hn-rk-none">{empty}</p>
                ) : (
                  <ColumnChart
                    title={receivedTitle}
                    labels={labels}
                    tipTitles={tipTitles}
                    height={130}
                    series={[
                      {
                        name: t("rpt.warranty.receivedSeries"),
                        color: "s1",
                        values: progress.received,
                        labelled: true,
                      },
                    ]}
                  />
                )}
              </Card>
              <Card
                title={t("rpt.warranty.openTitle")}
                sub={t("rpt.warranty.openSub", { count: q(progress.open) })}
                basis={320}
              >
                {progress.open === 0 ? (
                  <p className="hn-rk-none">
                    {filtered.length === 0 ? empty : t("rpt.warranty.openNone")}
                  </p>
                ) : (
                  <BarList
                    title={t("rpt.warranty.openTitle")}
                    nameWidth={165}
                    items={progress.due
                      // Hai nhóm cuối chỉ hiện khi có phiếu.
                      .filter(
                        ({ group, count }) =>
                          count > 0 || (group !== "later" && group !== "none"),
                      )
                      .map(({ group, count, waiting }) => ({
                        key: group,
                        label: t(DUE_LABEL[group]),
                        sub: dueNote(group, waiting),
                        value: count,
                        color: DUE_COLOR[group],
                      }))}
                  />
                )}
              </Card>
              <Card
                title={t("rpt.warranty.customerTitle")}
                sub={t("rpt.warranty.customerSub")}
                basis={320}
              >
                {filtered.length === 0 || customerNote ? (
                  <p className="hn-rk-none" role="status">
                    {filtered.length === 0 ? empty : customerNote}
                  </p>
                ) : (
                  <BarList
                    title={t("rpt.warranty.customerTitle")}
                    nameWidth={130}
                    items={customerItems}
                  />
                )}
              </Card>
            </Row>

            <SectionHead
              title={t("rpt.warranty.listTitle")}
              sub={[
                t("rpt.warranty.listSub", {
                  total: q(filtered.length),
                  open: q(progress.open),
                }),
                progress.cancelled > 0 &&
                  t("rpt.warranty.listCancelled", {
                    count: q(progress.cancelled),
                  }),
              ]
                .filter(Boolean)
                .join(", ")}
            >
              <Switch
                label={t("rpt.warranty.layoutAria")}
                value={layout}
                onChange={setLayout}
                items={[
                  {
                    key: "board",
                    label: t("rpt.warranty.layoutBoard"),
                    icon: "columns-3",
                  },
                  {
                    key: "table",
                    label: t("rpt.warranty.layoutTable"),
                    icon: "table",
                  },
                ]}
              />
            </SectionHead>
            {layout === "table" || filtered.length === 0 ? (
              <PagedTable
                name={t("rpt.warranty.listTitle")}
                paging={paging}
                unit={t("rpt.kit.documents")}
                minWidth={1000}
                columns={columns}
                rowKey={(row) => row.id}
                empty={empty}
                onOpen={open}
                openLabel={(row) =>
                  t("rpt.kit.openDocument", { document: row.caseNo })
                }
              />
            ) : (
              <WarrantyBoard data={progress} onOpen={open} />
            )}
          </>
        )}
      </ReportBody>

      {detailId ? (
        <WarrantyDetailModal
          caseId={detailId}
          onClose={() => setDetailId(null)}
          onOpenComponentIssue={setIssueTarget}
        />
      ) : null}
      {issueTarget ? (
        <ComponentIssueModal
          {...issueTarget}
          onClose={() => setIssueTarget(null)}
          onChanged={() => {
            void source.refetch();
            void usage.refetch();
          }}
        />
      ) : null}
    </ReportPage>
  );
}
