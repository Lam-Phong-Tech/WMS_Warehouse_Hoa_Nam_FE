import { useMemo, useState, type ReactNode } from "react";
import { UiAlert, UiButton } from "@/shared/ui";
import { useT } from "@/shared/i18n/useT";
import { formatDate } from "@/shared/utils/format-date";
import { formatQuantity } from "@/shared/utils/format-number";
import { dateSpan } from "@/modules/reports/operations/report-format";
import { TransactionDetailDrawer } from "@/modules/reports/io-history/rpt08/TransactionDetailDrawer";
import type { ReportPeriod } from "@/modules/reports/kit/use-report-period";
import { usePaged } from "@/modules/reports/kit/use-paged";
import { signed } from "@/modules/reports/kit/report-values";
import { sum } from "@/modules/reports/kit/report-scale";
import {
  BarList,
  ChartLegend,
  ColumnChart,
  MirrorChart,
} from "@/modules/reports/kit/report-charts";
import {
  Card,
  Code,
  FilterRow,
  FilterSelect,
  ReportBody,
  Row,
} from "@/modules/reports/kit/report-kit";
import { PagedTable, type Column } from "@/modules/reports/kit/report-table";
import { ComponentIssueDrawer } from "./ComponentIssueDrawer";
import { DocumentsExport } from "./HistoryExports";
import { HistoryKind } from "./HistoryKind";
import { clock, EVENT_KINDS } from "./history-labels";
import {
  actorKey,
  filterHistory,
  toDrawerRow,
  type HistoryDocument,
} from "./history-report-model";
import { useHistoryReport } from "./use-history-data";

const ACTOR_ROWS = 6;

/** Tab Theo chứng từ: mọi chứng từ làm đổi tồn kho trong kỳ. */
export function DocumentHistoryTab({
  report,
  tools,
}: {
  report: ReportPeriod;
  tools: (node: ReactNode) => ReactNode;
}) {
  const t = useT();
  const source = useHistoryReport(report);
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("");
  const [actor, setActor] = useState("");
  const [opened, setOpened] = useState<HistoryDocument | null>(null);
  const data = source.view?.data;
  const filtered = useMemo(
    () => filterHistory(data?.list ?? [], { search, kind, actor }),
    [data, search, kind, actor],
  );
  const drawerRow = useMemo(
    () => (opened ? toDrawerRow(opened) : null),
    [opened],
  );
  const { period } = report;
  const paging = usePaged(
    filtered,
    [period.from, period.to, search, kind, actor].join("|"),
  );
  const q = formatQuantity;
  const unknown = t("rpt.kit.unknown");
  const actorName = (name: string) => name || unknown;

  const columns: Column<HistoryDocument>[] = [
    {
      key: "at",
      label: t("rpt.history.colPostedAt"),
      width: 12.5,
      cell: (row) => (
        <>
          {formatDate(row.postedAt)}
          <span className="hn-rk-sub">{clock(row.postedAt)}</span>
        </>
      ),
    },
    {
      key: "kind",
      label: t("rpt.history.colKind"),
      width: 14,
      cell: (row) => <HistoryKind kind={row.kind} />,
    },
    {
      key: "code",
      label: t("rpt.history.colDocument"),
      width: 16,
      cell: (row) => (
        <Code sub={t("rpt.history.skuCount", { count: q(row.lines.length) })}>
          {row.code || unknown}
        </Code>
      ),
    },
    {
      key: "original",
      label: t("rpt.history.colOriginal"),
      width: 14.5,
      cell: (row) =>
        row.original ||
        // Phiếu nhập, xuất không có chứng từ gốc; phiếu đảo và linh kiện thì có.
        (row.kind === "RECEIPT" || row.kind === "ISSUE" ? "–" : unknown),
    },
    {
      key: "party",
      label: t("rpt.history.colParty"),
      width: 15,
      cell: (row) => row.party || unknown,
    },
    {
      key: "quantity",
      label: t("rpt.history.colQuantity"),
      width: 9,
      align: "right",
      cell: (row) =>
        row.quantity === null ? (
          "–"
        ) : (
          <b data-tone={row.quantity > 0 ? "ok" : undefined}>
            {signed(row.quantity)}
          </b>
        ),
    },
    {
      key: "actor",
      label: t("rpt.history.colActor"),
      width: 13.5,
      cell: (row) => actorName(row.actor),
    },
  ];

  const labels = source.view?.report;
  const unitName = t(
    labels?.unit === "week"
      ? "rpt.kit.unitWeek"
      : labels?.unit === "month"
        ? "rpt.kit.unitMonth"
        : "rpt.kit.unitDay",
  );
  const flowTitle = t("rpt.history.flowTitle", { unit: unitName });
  const days = labels
    ? dateSpan(labels.period.from, labels.period.to).length
    : 1;
  const topActors = data?.actors.slice(0, ACTOR_ROWS) ?? [];
  const otherActors = data?.actors.slice(ACTOR_ROWS) ?? [];

  return (
    <>
      {tools(
        <DocumentsExport
          period={period}
          documents={filtered}
          page={paging.rows}
          kind={kind}
          filters={[
            kind && t(EVENT_KINDS[kind as HistoryDocument["kind"]].label),
            actor &&
              actorName(
                data?.actors.find((row) => actorKey(row.key) === actor)?.key ??
                  "",
              ),
            search,
          ]}
          ready={source.ready}
        />,
      )}
      <ReportBody
        loading={source.loading}
        busy={source.busy}
        error={source.error}
        onRetry={source.refetch}
      >
        {data && labels ? (
          <>
            {source.partial ? (
              <UiAlert
                tone="warning"
                action={
                  <UiButton size="small" onClick={source.refetch}>
                    {t("rpt.history.retry")}
                  </UiButton>
                }
              >
                {t("rpt.history.partial")}
              </UiAlert>
            ) : null}
            <Row>
              <Card
                title={flowTitle}
                sub={t("rpt.history.flowSub")}
                grow={1.6}
                basis={520}
                tools={
                  data.list.length > 0 ? (
                    <ChartLegend
                      items={[
                        { name: t("rpt.history.goodsIn"), color: "s1" },
                        { name: t("rpt.history.goodsOut"), color: "s2" },
                      ]}
                    />
                  ) : undefined
                }
              >
                <MirrorChart
                  title={flowTitle}
                  labels={labels.labels}
                  tipTitles={labels.tipTitles}
                  up={{
                    name: t("rpt.history.goodsIn"),
                    color: "s1",
                    values: data.goodsIn,
                    labelled: true,
                  }}
                  down={{
                    name: t("rpt.history.goodsOut"),
                    color: "s2",
                    values: data.goodsOut,
                    labelled: true,
                  }}
                />
              </Card>
              <Card
                title={t("rpt.history.kindTitle")}
                sub={t("rpt.history.kindSub", { count: q(data.list.length) })}
                grow={1}
                basis={320}
              >
                <BarList
                  title={t("rpt.history.kindTitle")}
                  items={data.kinds.map((row) => ({
                    key: row.kind,
                    label: t(EVENT_KINDS[row.kind].label),
                    value: row.count,
                  }))}
                />
              </Card>
            </Row>
            <Row>
              <Card
                title={t("rpt.history.hourTitle")}
                sub={
                  days > 1
                    ? t("rpt.history.hourSub", { days: q(days) })
                    : t("rpt.history.hourSubOne")
                }
                grow={1.6}
                basis={520}
              >
                <ColumnChart
                  title={t("rpt.history.hourTitle")}
                  height={150}
                  labels={data.hours.map(({ hour }) =>
                    t("rpt.history.hourLabel", { hour }),
                  )}
                  series={[
                    {
                      name: t("rpt.history.documentsSeries"),
                      color: "s1",
                      values: data.hours.map((row) => row.count),
                      labelled: true,
                    },
                  ]}
                />
              </Card>
              <Card
                title={t("rpt.history.actorTitle")}
                sub={t("rpt.history.actorSub")}
                grow={1}
                basis={320}
              >
                <BarList
                  title={t("rpt.history.actorTitle")}
                  nameWidth={120}
                  items={[
                    ...topActors.map((row) => ({
                      key: actorKey(row.key),
                      label: actorName(row.key),
                      value: row.count,
                    })),
                    ...(otherActors.length > 0
                      ? [
                          {
                            key: "others",
                            label: t("rpt.history.actorOthers", {
                              count: q(otherActors.length),
                            }),
                            value: sum(otherActors.map((row) => row.count)),
                            color: "soft" as const,
                          },
                        ]
                      : []),
                  ]}
                />
              </Card>
            </Row>
            <FilterRow
              search={search}
              onSearch={setSearch}
              searchLabel={t("rpt.history.listSearch")}
              filtered={Boolean(search || kind || actor)}
              onClear={() => {
                setSearch("");
                setKind("");
                setActor("");
              }}
            >
              <FilterSelect
                label={t("rpt.history.filterKind")}
                value={kind}
                onChange={setKind}
                options={data.kinds.map((row) => ({
                  value: row.kind,
                  label: t(EVENT_KINDS[row.kind].label),
                }))}
              />
              <FilterSelect
                label={t("rpt.history.filterActor")}
                value={actor}
                onChange={setActor}
                options={data.actors.map((row) => ({
                  value: actorKey(row.key),
                  label: actorName(row.key),
                }))}
              />
            </FilterRow>
            <PagedTable
              paging={paging}
              unit={t("rpt.history.documentUnit")}
              name={t("rpt.history.listTitle")}
              columns={columns}
              rowKey={(row) => row.id}
              minWidth={1040}
              openWidth={5.5}
              empty={
                data.list.length > 0
                  ? t("rpt.kit.noMatch")
                  : t("rpt.kit.noneInPeriod")
              }
              onOpen={setOpened}
              openLabel={(row) =>
                t("rpt.kit.openDocument", { document: row.code || unknown })
              }
            />
          </>
        ) : null}
      </ReportBody>
      {opened?.kind === "COMPONENT_ISSUE" ? (
        <ComponentIssueDrawer
          document={opened}
          onClose={() => setOpened(null)}
        />
      ) : drawerRow ? (
        <TransactionDetailDrawer
          row={drawerRow}
          onClose={() => setOpened(null)}
        />
      ) : null}
    </>
  );
}
