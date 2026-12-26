import { useMemo } from "react";
import { UiButton, UiDrawer } from "@/shared/ui";
import { useT } from "@/shared/i18n/useT";
import { useDialogExit } from "@/shared/utils/useDialogExit";
import { formatDateTime } from "@/shared/utils/format-date";
import { formatQuantity } from "@/shared/utils/format-number";
import { Code, Facts, Pill } from "@/modules/reports/kit/report-kit";
import { PagedTable } from "@/modules/reports/kit/report-table";
import { usePaged } from "@/modules/reports/kit/use-paged";
import { fileName, LINE_RESULT, runResult } from "./imports-labels";
import {
  OUTCOME_TONE,
  requestLines,
  type ImportRun,
} from "./imports-report-model";

/** Chi tiết một lần nhập toa: từng dòng và lý do bị từ chối. */
export function RequestImportDrawer({
  run,
  onClose,
}: {
  run: ImportRun;
  onClose: () => void;
}) {
  const t = useT();
  const drawer = useDialogExit(onClose);
  const lines = useMemo(() => requestLines(run), [run]);
  const paging = usePaged(lines, run.key);
  const q = formatQuantity;
  return (
    <UiDrawer
      {...drawer.dialogProps}
      width={760}
      title={t("rpt.imports.detailTitle")}
      slotProps={{ paper: { role: "dialog", "aria-modal": true } }}
      actions={
        <UiButton appearance="outlined" onClick={drawer.close}>
          {t("rpt.imports.detailClose")}
        </UiButton>
      }
    >
      <div className="hn-im-detail">
        <div className="hn-im-detail__head">
          <h3>{fileName(run, t)}</h3>
          <Pill tone={OUTCOME_TONE[run.outcome]}>{runResult(run, t)}</Pill>
        </div>
        <Facts
          items={[
            [t("rpt.imports.detailCode"), run.code || "–"],
            [t("rpt.imports.colTime"), formatDateTime(run.at)],
            [t("rpt.imports.colActor"), run.actor || t("rpt.kit.unknown")],
            [t("rpt.imports.colRows"), q(run.total)],
            [t("rpt.imports.colValid"), q(run.valid)],
            [t("rpt.imports.duplicates"), q(run.duplicate)],
            [t("rpt.imports.errors"), q(run.failed)],
          ]}
        />
        <h4>{t("rpt.imports.detailLines")}</h4>
        <PagedTable
          name={t("rpt.imports.detailLines")}
          paging={paging}
          unit={t("rpt.imports.lineUnit")}
          minWidth={600}
          rowKey={(line) => line.key}
          empty={t("rpt.imports.detailNoLines")}
          columns={[
            {
              key: "row",
              label: t("rpt.imports.colLine"),
              width: 10,
              align: "right",
              cell: (line) => line.row || "–",
            },
            {
              key: "sku",
              label: t("rpt.imports.colSku"),
              width: 22,
              cell: (line) => <Code>{line.sku || "–"}</Code>,
            },
            {
              key: "request",
              label: t("rpt.imports.colRequest"),
              width: 20,
              cell: (line) => line.request || "–",
            },
            {
              key: "result",
              label: t("rpt.imports.colResult"),
              width: 18,
              cell: (line) => (
                <Pill tone={OUTCOME_TONE[line.outcome]}>
                  {t(LINE_RESULT[line.outcome])}
                </Pill>
              ),
            },
            {
              key: "reason",
              label: t("rpt.imports.colReason"),
              width: 30,
              cell: (line) =>
                line.outcome === "ok" ? "–" : line.message || line.code || "–",
            },
          ]}
        />
      </div>
    </UiDrawer>
  );
}
