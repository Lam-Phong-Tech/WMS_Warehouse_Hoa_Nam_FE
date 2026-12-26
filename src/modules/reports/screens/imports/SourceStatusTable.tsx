import type { ReactNode } from "react";
import { UiIcon } from "@/shared/ui";
import { useT } from "@/shared/i18n/useT";
import { formatDateTime } from "@/shared/utils/format-date";
import { formatQuantity } from "@/shared/utils/format-number";
import { Pill } from "@/modules/reports/kit/report-kit";
import { percent } from "@/modules/reports/kit/report-values";
import type { useMisaStates } from "./use-misa-states";
import { cellText, MISA_CATALOG, SOURCE } from "./imports-labels";
import {
  OUTCOME_TONE,
  SOURCES_WITHOUT_HISTORY,
  type buildImportsReport,
  type HistorySource,
  type MisaState,
  type StatusCell,
} from "./imports-report-model";

export function SourceName({ source }: { source: keyof typeof SOURCE }) {
  const t = useT();
  return (
    <span className="hn-im-source">
      <UiIcon name={SOURCE[source].icon} size="sm" />
      {t(SOURCE[source].label)}
    </span>
  );
}

/**
 * Bảng "Tình trạng nguồn theo ngày". Nguồn không có số thì ghi rõ lý do trên
 * cả hàng, không điền 0 và không cộng vào dòng tổng.
 */
export function SourceStatusTable({
  title,
  data,
  labels,
  notes,
  misa,
  onPick,
}: {
  title: string;
  data: ReturnType<typeof buildImportsReport>;
  /** Nhãn của mọi cột thời gian trong kỳ. */
  labels: string[];
  /** Nguồn có lịch sử nhưng lần này không đọc được, kèm lý do. */
  notes: Partial<Record<HistorySource, ReactNode>>;
  misa: ReturnType<typeof useMisaStates>;
  onPick: (source: HistorySource, column: number, cell: StatusCell) => void;
}) {
  const t = useT();
  const q = formatQuantity;
  const { columns, totals } = data;
  const wide = (children: ReactNode) => (
    <>
      <td colSpan={columns.length} className="hn-im-wide">
        {children}
      </td>
      <td data-align="right">–</td>
      <td data-align="right">–</td>
    </>
  );
  return (
    <div className="hn-rk-tablebox">
      <div
        className="hn-rk-scroll"
        tabIndex={0}
        role="region"
        aria-label={title}
      >
        <table
          className="hn-rk-table hn-im-status"
          style={{ minWidth: 390 + columns.length * 86 }}
        >
          <caption>{title}</caption>
          <colgroup>
            <col style={{ width: 220 }} />
            {columns.map((column) => (
              <col key={column} />
            ))}
            <col style={{ width: 90 }} />
            <col style={{ width: 80 }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">{t("rpt.imports.colSource")}</th>
              {columns.map((column) => (
                <th key={column} scope="col" data-align="center">
                  {labels[column]}
                </th>
              ))}
              <th scope="col" data-align="right">
                {t("rpt.imports.colRows")}
              </th>
              <th scope="col" data-align="right">
                {t("rpt.imports.colValid")}
              </th>
            </tr>
          </thead>
          <tbody>
            {data.sources.map((row) => (
              <tr key={row.source}>
                <th scope="row">
                  <SourceName source={row.source} />
                </th>
                {notes[row.source] ? (
                  wide(notes[row.source])
                ) : (
                  <>
                    {columns.map((column) => {
                      const cell = row.cells[column];
                      return (
                        <td key={column} data-align="center">
                          {cell ? (
                            <button
                              type="button"
                              className="hn-im-cell"
                              data-tone={OUTCOME_TONE[cell.outcome]}
                              aria-label={t("rpt.imports.cellAria", {
                                source: t(SOURCE[row.source].label),
                                time: labels[column],
                                result: cellText(cell, t),
                                count: q(cell.runs.length),
                                rows: q(
                                  cell.runs.reduce(
                                    (total, run) => total + run.total,
                                    0,
                                  ),
                                ),
                              })}
                              onClick={() => onPick(row.source, column, cell)}
                            >
                              {cellText(cell, t)}
                            </button>
                          ) : (
                            <span data-tone="muted">–</span>
                          )}
                        </td>
                      );
                    })}
                    <td data-align="right">{q(row.total)}</td>
                    <td data-align="right">{percent(row.valid, row.total)}</td>
                  </>
                )}
              </tr>
            ))}
            {SOURCES_WITHOUT_HISTORY.map((source) => (
              <tr key={source}>
                <th scope="row">
                  <SourceName source={source} />
                </th>
                {wide(t("rpt.imports.noHistory"))}
              </tr>
            ))}
            <tr>
              <th scope="row">
                <SourceName source="misa" />
              </th>
              {wide(<MisaCell misa={misa} />)}
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <td>{t("rpt.kit.total")}</td>
              {columns.map((column) => (
                <td key={column} data-align="center">
                  {data.days[column].runs > 0
                    ? t("rpt.imports.times", {
                        count: q(data.days[column].runs),
                      })
                    : "–"}
                </td>
              ))}
              <td data-align="right">{q(totals.total)}</td>
              <td data-align="right">{percent(totals.valid, totals.total)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

function MisaCell({ misa }: { misa: ReturnType<typeof useMisaStates> }) {
  const t = useT();
  if (!misa.allowed) return t("rpt.imports.misaNoAccess");
  if (misa.states.length === 0)
    return t(
      misa.loading
        ? "rpt.imports.misaLoading"
        : misa.failed
          ? "rpt.imports.misaFailed"
          : "rpt.imports.misaNone",
    );
  return (
    <div className="hn-im-misa">
      <div className="hn-im-misa__states">
        {misa.states.map((state) => (
          <MisaPill key={state.key} state={state} />
        ))}
      </div>
      <span>{t("rpt.imports.misaLatest")}</span>
    </div>
  );
}

function MisaPill({ state }: { state: MisaState }) {
  const t = useT();
  const name = [t(MISA_CATALOG[state.catalog]), state.connection]
    .filter(Boolean)
    .join(" · ");
  const time = state.lastSuccess ? formatDateTime(state.lastSuccess) : "";
  if (state.failed)
    return (
      <Pill tone="bad">
        {time
          ? t("rpt.imports.misaBad", { name, time })
          : t("rpt.imports.misaBadNever", { name })}
      </Pill>
    );
  return time ? (
    <Pill tone="ok">{t("rpt.imports.misaOk", { name, time })}</Pill>
  ) : (
    <Pill>{t("rpt.imports.misaNever", { name })}</Pill>
  );
}
