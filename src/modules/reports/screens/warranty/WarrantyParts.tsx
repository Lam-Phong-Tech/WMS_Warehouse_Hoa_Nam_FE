import { useT } from "@/shared/i18n/useT";
import { formatQuantity } from "@/shared/utils/format-number";
import { Card, Code, Row, SectionHead } from "@/modules/reports/kit/report-kit";
import {
  BarList,
  ChartLegend,
  ColumnChart,
  Meter,
} from "@/modules/reports/kit/report-charts";
import { PagedTable, ReportTable } from "@/modules/reports/kit/report-table";
import { usePaged } from "@/modules/reports/kit/use-paged";
import type { ChartColor } from "@/modules/reports/kit/report-values";
import { StagePill } from "./WarrantyCells";
import { partText } from "./warranty-labels";
import type { buildWarrantyParts, WarrantyRow } from "./warranty-report-model";

/** Mỗi linh kiện một màu theo thứ hạng; từ loại thứ năm gộp chung. */
const PART_COLORS: ChartColor[] = ["s1", "s2", "s3", "s4"];
const TOP_SKUS = 6;

/** Tab "Linh kiện đã dùng". */
export function WarrantyParts({
  data,
  labels,
  tipTitles,
  unitName,
  issueNote,
  stockNote,
  empty,
  resetKey,
  onOpen,
}: {
  data: ReturnType<typeof buildWarrantyParts>;
  labels: string[];
  tipTitles: string[];
  unitName: string;
  /** Vì sao chưa có số theo ngày xuất (thiếu quyền, đang tải, lỗi). */
  issueNote: string;
  stockNote: string;
  empty: string;
  resetKey: string;
  onOpen: (row: WarrantyRow) => void;
}) {
  const t = useT();
  const q = formatQuantity;
  const paging = usePaged(data.used, resetKey);
  const legend = data.parts.slice(0, PART_COLORS.length).map((part, index) => ({
    code: part.code,
    name: part.name || t("rpt.warranty.unknownPart"),
    color: PART_COLORS[index],
  }));
  const other = data.parts.slice(PART_COLORS.length).map((part) => part.code);
  const topQty = Math.max(0, ...data.parts.map((part) => part.qty));
  const issuedTitle = t("rpt.warranty.issuedTitle", { unit: unitName });
  const none = <p className="hn-rk-none">{empty}</p>;

  return (
    <>
      <Row>
        <Card
          title={issuedTitle}
          sub={t("rpt.warranty.issuedSub", {
            quantity: q(data.total),
            count: q(data.used.length),
          })}
          grow={1.2}
          basis={480}
          foot={
            data.daily && data.daily.unplaced > 0 ? (
              <p className="hn-rk-note">
                {t("rpt.warranty.issuedUnplaced", {
                  quantity: q(data.daily.unplaced),
                })}
              </p>
            ) : undefined
          }
        >
          {data.total === 0 ? (
            none
          ) : data.daily ? (
            <ColumnChart
              title={issuedTitle}
              labels={labels}
              tipTitles={tipTitles}
              height={150}
              series={[
                {
                  name: t("rpt.warranty.issuedSeries"),
                  color: "s1",
                  values: data.daily.values,
                  labelled: true,
                },
              ]}
            />
          ) : (
            <p className="hn-rk-none" role="status">
              {issueNote}
            </p>
          )}
        </Card>
        <Card
          title={t("rpt.warranty.bySkuTitle")}
          sub={
            data.skus.length > TOP_SKUS
              ? t("rpt.warranty.bySkuTop", {
                  shown: TOP_SKUS,
                  total: q(data.skus.length),
                })
              : t("rpt.warranty.bySkuSub")
          }
          grow={1}
          basis={420}
        >
          {data.total === 0 ? (
            none
          ) : (
            <>
              <ChartLegend
                items={[
                  ...legend,
                  ...(other.length > 0
                    ? [
                        {
                          name: t("rpt.warranty.partOther"),
                          color: "idle" as const,
                        },
                      ]
                    : []),
                ]}
              />
              <BarList
                title={t("rpt.warranty.bySkuTitle")}
                nameWidth={100}
                items={data.skus.slice(0, TOP_SKUS).map((row) => ({
                  key: row.sku,
                  label: row.sku || t("rpt.kit.unknown"),
                  parts: [
                    ...legend.map(({ code, name, color }) => ({
                      name,
                      color,
                      value: row.byPart.get(code) ?? 0,
                    })),
                    ...(other.length > 0
                      ? [
                          {
                            name: t("rpt.warranty.partOther"),
                            color: "idle" as const,
                            value: other.reduce(
                              (total, code) =>
                                total + (row.byPart.get(code) ?? 0),
                              0,
                            ),
                          },
                        ]
                      : []),
                  ],
                }))}
              />
            </>
          )}
        </Card>
      </Row>

      <div className="hn-rk-tablebox">
        <ReportTable
          name={t("rpt.warranty.partsTable")}
          size="large"
          minWidth={860}
          rows={data.parts}
          rowKey={(row) => row.code}
          empty={empty}
          columns={[
            {
              key: "part",
              label: t("rpt.warranty.colPart"),
              width: 28,
              cell: (row) =>
                row.code ? (
                  <Code sub={row.name === row.code ? undefined : row.name}>
                    {row.code}
                  </Code>
                ) : (
                  t("rpt.warranty.unknownPart")
                ),
              total: t("rpt.kit.total"),
            },
            {
              key: "used",
              label: t("rpt.warranty.colUsed"),
              width: 24,
              align: "right",
              cell: (row) => (
                <div className="hn-rk-share">
                  <Meter value={row.qty} total={topQty} />
                  <b>{q(row.qty)}</b>
                </div>
              ),
              total: q(data.total),
            },
            {
              key: "cases",
              label: t("rpt.warranty.colCases"),
              width: 14,
              align: "right",
              cell: (row) => q(row.cases),
              // Một phiếu có thể dùng nhiều loại nên không cộng theo dòng.
              total: t("rpt.warranty.casesValue", {
                count: q(data.used.length),
              }),
            },
            {
              key: "stock",
              label: t("rpt.warranty.colStock"),
              width: 14,
              align: "right",
              cell: (row) => (row.stock === null ? "–" : q(row.stock)),
              total: data.stockTotal === null ? "–" : q(data.stockTotal),
            },
            {
              key: "top",
              label: t("rpt.warranty.colTopSku"),
              width: 20,
              cell: (row) => row.topSku || t("rpt.kit.unknown"),
              total: "",
            },
          ]}
        />
      </div>
      {stockNote && data.parts.length > 0 ? (
        <p className="hn-rk-note" role="status">
          {stockNote}
        </p>
      ) : null}

      {data.used.length > 0 ? (
        <>
          <SectionHead title={t("rpt.warranty.usedCases")} />
          <PagedTable
            name={t("rpt.warranty.usedCases")}
            paging={paging}
            unit={t("rpt.kit.documents")}
            minWidth={860}
            rowKey={(row) => row.id}
            onOpen={onOpen}
            openLabel={(row) =>
              t("rpt.kit.openDocument", { document: row.caseNo })
            }
            columns={[
              {
                key: "case",
                label: t("rpt.warranty.colCaseOnly"),
                width: 20,
                cell: (row) => <Code>{row.caseNo}</Code>,
              },
              {
                key: "product",
                label: t("rpt.warranty.colProduct"),
                width: 31,
                cell: (row) =>
                  [row.sku, row.skuName].filter(Boolean).join(" · ") ||
                  t("rpt.kit.unknown"),
              },
              {
                key: "parts",
                label: t("rpt.warranty.colParts"),
                width: 29,
                cell: (row) =>
                  row.parts.map((part) => partText(part, t)).join(", "),
              },
              {
                key: "stage",
                label: t("rpt.warranty.colStage"),
                width: 15,
                cell: (row) => <StagePill stage={row.stage} />,
              },
            ]}
          />
        </>
      ) : null}
    </>
  );
}
