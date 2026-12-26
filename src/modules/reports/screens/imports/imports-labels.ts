import type { useT } from "@/shared/i18n/useT";
import type { MessageKey } from "@/shared/i18n/messages";
import { formatQuantity } from "@/shared/utils/format-number";
import type {
  HistorySource,
  ImportRun,
  MisaCatalog,
  Outcome,
  SOURCES_WITHOUT_HISTORY,
  StatusCell,
} from "./imports-report-model";

type T = ReturnType<typeof useT>;
type Source = HistorySource | (typeof SOURCES_WITHOUT_HISTORY)[number] | "misa";

export const SOURCE: Record<Source, { label: MessageKey; icon: string }> = {
  sku: { label: "rpt.imports.sourceSku", icon: "cube" },
  request: { label: "rpt.imports.sourceRequest", icon: "document" },
  receiptLines: { label: "rpt.imports.sourceReceiptLines", icon: "download" },
  serialIn: { label: "rpt.imports.sourceSerialIn", icon: "qr-scan" },
  serialOut: { label: "rpt.imports.sourceSerialOut", icon: "qr-scan" },
  pv: { label: "rpt.imports.sourcePv", icon: "smartphone" },
  misa: { label: "rpt.imports.sourceMisa", icon: "refresh" },
};

export const RESULT: Record<Outcome, MessageKey> = {
  ok: "rpt.imports.success",
  failed: "rpt.imports.resultErrors",
  duplicate: "rpt.imports.resultDuplicates",
  blocked: "rpt.imports.resultBlocked",
  pending: "rpt.imports.resultPending",
};

export const LINE_RESULT: Record<Outcome, MessageKey> = {
  ok: "rpt.imports.lineOk",
  failed: "rpt.imports.lineFailed",
  duplicate: "rpt.imports.lineDuplicate",
  blocked: "rpt.imports.lineFailed",
  pending: "rpt.imports.linePending",
};

export const MISA_CATALOG: Record<MisaCatalog, MessageKey> = {
  products: "rpt.imports.misaProducts",
  customers: "rpt.imports.misaCustomers",
  units: "rpt.imports.misaUnits",
  categories: "rpt.imports.misaCategories",
};

/** "5 dòng lỗi, 3 dòng trùng", hoặc tên kết quả khi không có dòng hỏng. */
export function runResult(run: ImportRun, t: T): string {
  const parts = [
    run.failed > 0 &&
      t("rpt.imports.rowErrors", { count: formatQuantity(run.failed) }),
    run.duplicate > 0 &&
      t("rpt.imports.rowDuplicates", { count: formatQuantity(run.duplicate) }),
  ].filter(Boolean);
  return parts.join(", ") || t(RESULT[run.outcome]);
}

export function cellText(cell: StatusCell, t: T): string {
  switch (cell.outcome) {
    case "failed":
      return t("rpt.imports.cellErrors", {
        count: formatQuantity(cell.failed),
      });
    case "duplicate":
      return t("rpt.imports.cellDuplicates", {
        count: formatQuantity(cell.duplicate),
      });
    case "blocked":
      return t("rpt.imports.cellBlocked");
    case "pending":
      return t("rpt.imports.cellPending");
    default:
      return t("rpt.imports.cellOk");
  }
}

export const modeText = (run: ImportRun, t: T) =>
  run.mode === "DRY_RUN"
    ? t("rpt.imports.modeDryRun")
    : run.mode === "COMMIT"
      ? t("rpt.imports.modeCommit")
      : run.code;

export const fileName = (run: ImportRun, t: T) =>
  run.file || run.code || t("rpt.imports.unnamed");
