import { useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import dayjs from "dayjs";
import { UiButton, UiIcon } from "@/shared/ui";
import { useT } from "@/shared/i18n/useT";
import { useLogout } from "@/modules/auth/hooks/use-logout";
import { useAuthStore } from "@/shared/store/auth.store";
import { ROUTES, WARRANTY_OVERDUE_ROUTE } from "@/shared/constants/routes";
import { INVENTORY_STOCK_STATUS_LABELS } from "@/shared/constants/business-labels";
import { formatQuantity } from "@/shared/utils/format-number";
import { useWarehouseOptions } from "@/modules/reports/operations/report-data";
import type { Period } from "@/modules/reports/kit/report-scale";
import {
  usePeriodBusy,
  useReportPeriod,
} from "@/modules/reports/kit/use-report-period";
import {
  BarList,
  ChartLegend,
  LineChart,
  MirrorChart,
} from "@/modules/reports/kit/report-charts";
import type { ChartColor, Tone } from "@/modules/reports/kit/report-values";
import {
  Card,
  FigureStrip,
  FilterSelect,
  PeriodPicker,
  ReportBody,
  ReportHead,
  ReportPage,
  Row,
} from "@/modules/reports/kit/report-kit";
import {
  dashboardNow,
  MAP_OVERVIEW_MAX_RANGE_DAYS,
} from "@/modules/dashboard/overview/overview-data";
import {
  buildFlow,
  buildOverdue,
  buildStructure,
  buildTopSkus,
  buildWarehouseThresholds,
  countSkusInStock,
  flowToday,
  STOCK_STATUSES,
} from "./overview-screen-model";
import { useOverviewScreen } from "./use-overview-screen";
import "./overview-screen.css";

const STATUS_COLOR: ChartColor[] = ["s1", "s2", "s3", "s4"];
const STOCK_REPORT = `${ROUTES.REPORTS_STOCK_RECONCILE}?screen=RPT-02`;

const httpStatus = (error: unknown): number | undefined =>
  (error as { response?: { status?: number } } | null)?.response?.status;

type Task = {
  key: string;
  icon: string;
  tone: Tone;
  title: string;
  sub: string;
  count: number;
  route: string;
  detail?: ReactNode;
};

/** MAP-01 — Tổng quan kho (mẫu C chốt 26/12/2026). */
export function OverviewScreen() {
  const t = useT();
  const navigate = useNavigate();
  const logout = useLogout();
  const permissionCodes = useAuthStore((state) => state.permissionCodes);
  const isSuperAdmin = useAuthStore((state) => state.isSuperAdmin);
  const isProfileLoaded = useAuthStore((state) => state.isProfileLoaded);
  const may = (...codes: string[]) =>
    !isProfileLoaded ||
    isSuperAdmin ||
    codes.some((code) => permissionCodes.includes(code));
  const canView = may("report.view");
  // Nhân viên kho không mở được màn Bảo hành nên không thấy số và nút của nó.
  const canViewWarranty = may("warranty.view", "warranty.manage");

  const { period, setPeriod, buckets, labels, tipTitles, unit } =
    useReportPeriod();
  const [warehouseId, setWarehouseId] = useState("");
  const warehouses = useWarehouseOptions();
  const { overview, stock, thresholds, fetching } = useOverviewScreen(
    period,
    warehouseId,
    canView,
  );
  const busy = usePeriodBusy(
    `${period.from}|${period.to}|${warehouseId}`,
    fetching,
  );

  const flow = useMemo(
    () => buildFlow(overview.data, buckets),
    [overview.data, buckets],
  );
  const structure = useMemo(
    () => buildStructure(overview.data),
    [overview.data],
  );
  const overdue = useMemo(() => buildOverdue(overview.data), [overview.data]);
  const top = useMemo(() => buildTopSkus(stock.data), [stock.data]);
  const skus = useMemo(() => countSkusInStock(stock.data), [stock.data]);
  const byWarehouse = useMemo(
    () => buildWarehouseThresholds(thresholds.summary.rows),
    [thresholds.summary],
  );

  const status = httpStatus(overview.error);
  if ((isProfileLoaded && !canView) || status === 403)
    return (
      <ReportPage testId="map01-overview">
        <ReportHead title={t("rpt.overview.title")} />
        <section className="hn-ov-denied" role="alert">
          <h2>{t("dashboard.snapshot.forbiddenTitle")}</h2>
          <p>{t("dashboard.snapshot.forbiddenCopy")}</p>
          <div>
            <UiButton onClick={() => window.history.back()}>
              {t("dashboard.snapshot.back")}
            </UiButton>
            <UiButton
              appearance="outlined"
              loading={logout.isPending}
              onClick={() =>
                logout.mutate(undefined, {
                  onSuccess: () =>
                    toast.success(t("shared.user.logoutSuccess")),
                })
              }
            >
              {t("dashboard.snapshot.logout")}
            </UiButton>
          </div>
        </section>
      </ReportPage>
    );

  const q = formatQuantity;
  const days = String(dayjs(period.to).diff(dayjs(period.from), "day") + 1);
  const today = flowToday(overview.data, dashboardNow().format("YYYY-MM-DD"));
  const todayNote = (value: number | undefined) =>
    value === undefined
      ? t("rpt.kit.products")
      : t("rpt.overview.todayNote", { value: q(value) });
  const issues = overview.data?.issues;
  const unitName = t(
    unit === "day"
      ? "rpt.kit.unitDay"
      : unit === "week"
        ? "rpt.kit.unitWeek"
        : "rpt.kit.unitMonth",
  );

  const changePeriod = (next: Period) => {
    const length = dayjs(next.to).diff(dayjs(next.from), "day") + 1;
    if (length > MAP_OVERVIEW_MAX_RANGE_DAYS)
      toast.error(
        t("dashboard.snapshot.invalidMaxDays", {
          days: MAP_OVERVIEW_MAX_RANGE_DAYS,
        }),
      );
    else setPeriod(next);
  };

  const tasks: Task[] = [
    {
      key: "warranty",
      icon: "shield-check",
      tone: "bad" as const,
      title: t("rpt.overview.taskWarranty"),
      sub: overdue.partial
        ? t("rpt.overview.taskWarrantyPartial", { count: q(overdue.counted) })
        : t("rpt.overview.taskWarrantySub"),
      count: canViewWarranty ? overdue.total : 0,
      route: WARRANTY_OVERDUE_ROUTE,
      detail:
        overdue.counted > 0 ? (
          <BarList
            title={t("rpt.overview.taskWarranty")}
            nameWidth={124}
            items={[
              {
                key: "over30",
                label: t("rpt.overview.lateOver30"),
                value: overdue.over30,
                color: "bad",
              },
              {
                key: "over7",
                label: t("rpt.overview.lateOver7"),
                value: overdue.over7,
                color: "bad",
              },
              {
                key: "within7",
                label: t("rpt.overview.lateWithin7"),
                value: overdue.within7,
                color: "warn",
              },
            ]}
          />
        ) : undefined,
    },
    {
      key: "mismatch",
      icon: "balance-scale-left",
      tone: "warn" as const,
      title: t("rpt.overview.taskMismatch"),
      sub: t("rpt.overview.taskMismatchSub"),
      count: issues?.inventory_mismatch ?? 0,
      route: `${ROUTES.INVENTORY}?reconciliation_status=MISMATCH`,
    },
    {
      key: "print",
      icon: "print",
      tone: "warn" as const,
      title: t("rpt.overview.taskPrint"),
      sub: t("rpt.overview.taskPrintSub"),
      count: issues?.print_failed ?? 0,
      route: ROUTES.OUTBOUND,
    },
    {
      key: "import",
      icon: "file-import",
      tone: "warn" as const,
      title: t("rpt.overview.taskImport"),
      sub: t("rpt.overview.taskImportSub"),
      count: issues?.import_error ?? 0,
      route: ROUTES.REPORTS_IMPORT_QUALITY,
    },
  ].filter((task) => task.count > 0);
  const waiting = tasks.reduce((value, task) => value + task.count, 0);

  const statusNames = STOCK_STATUSES.map(
    (code) => INVENTORY_STOCK_STATUS_LABELS[code],
  );
  const parts = (values: number[]) =>
    values.map((value, index) => ({
      name: statusNames[index],
      value,
      color: STATUS_COLOR[index],
    }));

  return (
    <ReportPage testId="map01-overview">
      <ReportHead title={t("rpt.overview.title")}>
        {warehouses.options.length > 1 ? (
          <div className="hn-ov-warehouse">
            <FilterSelect
              label={t("rpt.overview.warehouse")}
              value={warehouseId}
              onChange={setWarehouseId}
              options={warehouses.options}
            />
          </div>
        ) : null}
        <PeriodPicker value={period} onChange={changePeriod} named />
      </ReportHead>
      <ReportBody
        loading={overview.isLoading}
        busy={busy}
        error={overview.data ? undefined : overview.error}
        errorTitle={t("dashboard.snapshot.errorTitle")}
        onRetry={() => {
          void overview.refetch();
          void stock.refetch();
          thresholds.refetch();
        }}
      >
        {overview.isError && overview.data ? (
          <PartFailed
            text={t("dashboard.snapshot.partialCopy")}
            onRetry={() => void overview.refetch()}
          />
        ) : null}
        <FigureStrip
          items={[
            {
              key: "stock",
              label: t("rpt.overview.available"),
              value: q(overview.data?.kpi.on_hand.total ?? 0),
              note: stock.data
                ? t("rpt.overview.skuNote", { count: q(skus.closing) })
                : t("rpt.kit.products"),
            },
            {
              key: "inbound",
              label: t("rpt.overview.inboundDays", { days }),
              value: q(flow.totals.inbound),
              note: todayNote(today?.inbound),
            },
            {
              key: "outbound",
              label: t("rpt.overview.outboundDays", { days }),
              value: q(flow.totals.outbound),
              note: todayNote(today?.outbound),
            },
            {
              key: "components",
              label: t("rpt.overview.components"),
              value: q(flow.totals.components),
              note: t("rpt.overview.inDays", { days }),
            },
            ...(canViewWarranty
              ? [
                  {
                    key: "overdue",
                    label: t("rpt.overview.overdue"),
                    value: q(overdue.total),
                    note: warehouseId
                      ? t("rpt.overview.casesAllWarehouses")
                      : t("rpt.overview.cases"),
                    tone: overdue.total > 0 ? ("bad" as const) : undefined,
                  },
                ]
              : []),
            {
              key: "mismatch",
              label: t("rpt.overview.mismatch"),
              value: q(issues?.inventory_mismatch ?? 0),
              note: t("rpt.overview.mismatchUnit"),
              tone:
                (issues?.inventory_mismatch ?? 0) > 0
                  ? ("warn" as const)
                  : undefined,
            },
          ]}
        />

        <Row>
          <Card
            title={t("rpt.overview.flowTitle", { unit: unitName })}
            sub={t("rpt.overview.flowSub")}
            grow={1.4}
            basis={520}
            tools={
              <ChartLegend
                items={[
                  { name: t("rpt.overview.inbound"), color: "s1" },
                  { name: t("rpt.overview.outbound"), color: "s2" },
                ]}
              />
            }
          >
            <MirrorChart
              title={t("rpt.overview.flowTitle", { unit: unitName })}
              labels={labels}
              tipTitles={tipTitles}
              up={{
                name: t("rpt.overview.inbound"),
                color: "s1",
                values: flow.inbound,
              }}
              down={{
                name: t("rpt.overview.outbound"),
                color: "s2",
                values: flow.outbound,
              }}
            />
          </Card>
          <Card
            title={t("rpt.overview.tasksTitle")}
            sub={
              waiting > 0
                ? t("rpt.overview.tasksSub", { count: q(waiting) })
                : undefined
            }
            grow={1}
            basis={400}
          >
            {tasks.length === 0 ? (
              <p className="hn-rk-none">{t("rpt.overview.tasksNone")}</p>
            ) : (
              <ul className="hn-ov-tasks">
                {tasks.map((task) => (
                  <li key={task.key} data-level={task.tone}>
                    <span className="hn-ov-tasks__icon">
                      <UiIcon name={task.icon} />
                    </span>
                    <div>
                      <h3>{task.title}</h3>
                      <p>{task.sub}</p>
                    </div>
                    <b>{q(task.count)}</b>
                    <UiButton
                      appearance="outlined"
                      size="small"
                      aria-label={t("rpt.overview.openTask", {
                        name: task.title,
                      })}
                      onClick={() => void navigate(task.route)}
                    >
                      {t("rpt.overview.open")}
                    </UiButton>
                    {task.detail ? (
                      <div className="hn-ov-tasks__detail">{task.detail}</div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </Row>

        <Row>
          <Card
            title={t("rpt.overview.closingTitle", { unit: unitName })}
            sub={t("rpt.overview.closingSub")}
            grow={1}
            basis={320}
          >
            {flow.closing.length === 0 ? (
              <p className="hn-rk-none">{t("rpt.kit.noneInPeriod")}</p>
            ) : (
              <LineChart
                title={t("rpt.overview.closingTitle", { unit: unitName })}
                labels={labels}
                tipTitles={tipTitles}
                height={146}
                area
                fromZero={false}
                series={[
                  {
                    name: t("rpt.overview.closing"),
                    color: "s1",
                    values: flow.closing,
                    labelled: true,
                  },
                ]}
              />
            )}
          </Card>
          <Card
            title={t("rpt.overview.structureTitle")}
            sub={t("rpt.overview.structureSub", { total: q(structure.total) })}
            grow={1}
            basis={320}
          >
            <div className="hn-ov-structure">
              <BarList
                title={t("rpt.overview.structureTitle")}
                nameWidth={80}
                items={[
                  {
                    key: "product",
                    label: t("rpt.overview.products"),
                    parts: parts(structure.products),
                  },
                  {
                    key: "component",
                    label: t("rpt.overview.componentsName"),
                    parts: parts(structure.components),
                  },
                ]}
              />
              <ul className="hn-rk-list">
                {statusNames.map((name, index) => (
                  <li key={name}>
                    <ChartLegend
                      items={[{ name, color: STATUS_COLOR[index] }]}
                    />
                    <b>{q(structure.byStatus[index])}</b>
                  </li>
                ))}
              </ul>
            </div>
          </Card>
          <Card
            title={t("rpt.overview.topTitle")}
            sub={t("rpt.overview.topSub", { days })}
            grow={1}
            basis={320}
          >
            {stock.isError && !stock.data ? (
              <PartFailed onRetry={() => void stock.refetch()} />
            ) : (
              <BarList
                title={t("rpt.overview.topTitle")}
                spread={top.length >= 4}
                items={top.map((row) => ({
                  key: row.code,
                  label: row.code,
                  value: row.value,
                }))}
              />
            )}
          </Card>
        </Row>

        <Card
          title={t("rpt.overview.limitTitle")}
          sub={
            thresholds.ready
              ? t("rpt.overview.limitSub", {
                  set: q(thresholds.summary.configured),
                  unset: q(thresholds.summary.unconfigured),
                })
              : undefined
          }
          tools={
            <ChartLegend
              items={[
                { name: t("rpt.overview.below"), color: "bad" },
                { name: t("rpt.overview.within"), color: "s1" },
                { name: t("rpt.overview.above"), color: "warn" },
              ]}
            />
          }
        >
          {thresholds.failed && !thresholds.ready ? (
            <PartFailed onRetry={thresholds.refetch} />
          ) : thresholds.loading ? (
            <p className="hn-rk-none" role="status">
              {t("dashboardSnapshot.thresholdLoading")}
            </p>
          ) : (
            <div className="hn-ov-limit">
              <BarList
                title={t("rpt.overview.limitTitle")}
                nameWidth={120}
                items={byWarehouse.map((row) => ({
                  key: row.warehouse,
                  label: row.warehouse || t("rpt.kit.unknown"),
                  parts: [
                    {
                      name: t("rpt.overview.below"),
                      value: row.low,
                      color: "bad",
                    },
                    {
                      name: t("rpt.overview.within"),
                      value: row.ok,
                      color: "s1",
                    },
                    {
                      name: t("rpt.overview.above"),
                      value: row.high,
                      color: "warn",
                    },
                  ],
                }))}
              />
              <div>
                <div className="hn-ov-limit__tiles">
                  <button
                    type="button"
                    data-level="bad"
                    onClick={() => void navigate(STOCK_REPORT)}
                  >
                    <b>{q(thresholds.summary.below)}</b>
                    <span>{t("rpt.overview.below")}</span>
                  </button>
                  <button
                    type="button"
                    data-level="warn"
                    onClick={() => void navigate(STOCK_REPORT)}
                  >
                    <b>{q(thresholds.summary.above)}</b>
                    <span>{t("rpt.overview.above")}</span>
                  </button>
                </div>
                <p className="hn-rk-note">{t("rpt.overview.limitNote")}</p>
              </div>
            </div>
          )}
        </Card>
      </ReportBody>
    </ReportPage>
  );
}

/** Một phần của màn chưa tải được; các phần khác vẫn dùng bình thường. */
function PartFailed({ text, onRetry }: { text?: string; onRetry: () => void }) {
  const t = useT();
  return (
    <div className="hn-ov-failed" role="alert">
      <span>{text ?? t("rpt.overview.partFailed")}</span>
      <UiButton appearance="outlined" size="small" onClick={onRetry}>
        {t("common.retry")}
      </UiButton>
    </div>
  );
}
