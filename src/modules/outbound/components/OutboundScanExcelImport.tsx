import { useMemo, useState } from "react";
import { ActionButton } from "@/shared/components/actions";
import { getApiErrorMessage } from "@/shared/api/api-error";
import { useT } from "@/shared/i18n/useT";
import { formatQuantity } from "@/shared/utils/format-number";
import { usePromotionCopy } from "@/modules/master-data/components/promotion-copy";
import { ScanImportProgress } from "@/modules/inbound/components/InboundScanExcelImport";
import {
  ScanDialog,
  ScanFileDrop,
  ScanNotice,
} from "@/modules/inbound/components/InboundScanParts";
import {
  parseScanExcel,
  scanRowCarton,
  scanRowIdentity,
  ScanExcelError,
} from "@/modules/inbound/components/inbound-scan-excel";
import type { ScanImportRun } from "@/modules/inbound/hooks/use-inbound-scan-import";
import {
  checkOutboundScanImport,
  type OutboundDetail,
} from "@/modules/outbound/services/alignedOutboundService";
import {
  checkOutboundRows,
  downloadOutboundErrors,
  downloadOutboundTemplate,
  isWholeCarton,
  type OutboundImportItem,
} from "./outbound-scan-excel";

const VISIBLE_ROWS = 200;
const CODE_MAX = 100;

const codesOf = (values: string[]) =>
  [...new Set(values)].filter((code) => code && code.length <= CODE_MAX);

/** Hộp "Nhập mã xuất từ Excel": 1. Chọn file › 2. Kiểm tra › 3. Ghi nhận, như phiếu nhập kho. */
export function OutboundScanExcelImport({
  detail,
  run,
  onStart,
  onStop,
  onReset,
  onClose,
}: {
  detail: OutboundDetail;
  /** Có giá trị = đang ở bước 3 (đang chạy, đã xong hoặc đã dừng). */
  run: ScanImportRun<OutboundImportItem> | null;
  onStart: (items: OutboundImportItem[]) => void;
  onStop: () => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const copy = usePromotionCopy();
  const [file, setFile] = useState<File | null>(null);
  const [items, setItems] = useState<OutboundImportItem[] | null>(null);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const step = run ? 3 : items ? 2 : 1;
  const documentCode = detail.document.code;
  const valid = useMemo(
    () => items?.filter((item) => !item.error) ?? [],
    [items],
  );
  const invalid = useMemo(
    () => items?.filter((item) => item.error) ?? [],
    [items],
  );
  const bySku = new Map<string, number>();
  for (const item of valid)
    bySku.set(item.sku, (bySku.get(item.sku) ?? 0) + item.itemIds.length);
  const quantity = [...bySku.values()].reduce((sum, value) => sum + value, 0);

  const choose = (next: File | undefined) => {
    if (!next) return;
    const accepted = /\.xlsx$/i.test(next.name);
    setFile(accepted ? next : null);
    setError(accepted ? "" : t("inbound.receive.import.errType"));
  };

  const check = async () => {
    if (!file) return;
    setChecking(true);
    setError("");
    try {
      const rows = parseScanExcel(await file.arrayBuffer(), t, {
        cartonRows: true,
        noHeader: copy(
          "Không thấy dòng tiêu đề có cột “serial” hoặc “ma_thung”. Tải file mẫu để xem đúng định dạng.",
          "No header row with a “serial” or “ma_thung” column. Download the template to see the format.",
        ),
      });
      const serials = codesOf(rows.map(scanRowIdentity));
      const cartons = codesOf(
        rows.filter((row) => !scanRowIdentity(row)).map(scanRowCarton),
      );
      const checked =
        serials.length || cartons.length
          ? await checkOutboundScanImport(detail.document.id, serials, cartons)
          : { items: [], cartons: [] };
      setItems(checkOutboundRows(rows, { lines: detail.lines, checked }, copy));
      setShowAll(false);
    } catch (reason) {
      setError(
        reason instanceof ScanExcelError
          ? reason.message
          : getApiErrorMessage(reason, t("inbound.receive.import.errRead")),
      );
    } finally {
      setChecking(false);
    }
  };

  const restart = () => {
    setItems(null);
    setFile(null);
    setError("");
    onReset();
  };

  const errorFile = (rows: { item: OutboundImportItem; error: string }[]) =>
    rows.length ? (
      <ActionButton
        kind="download"
        appearance="tonal"
        className="hn-scan-left"
        onClick={() => downloadOutboundErrors(rows, documentCode)}
      >
        {t("inbound.receive.import.errorFile", { count: rows.length })}
      </ActionButton>
    ) : null;
  const otherFile = (
    <ActionButton kind="cancel" onClick={restart}>
      {t("inbound.receive.import.otherFile")}
    </ActionButton>
  );

  const actions =
    step === 1 ? (
      <>
        <ActionButton
          kind="download"
          appearance="tonal"
          className="hn-scan-left"
          onClick={downloadOutboundTemplate}
        >
          {t("inbound.receive.import.template")}
        </ActionButton>
        <ActionButton kind="cancel" disabled={checking} onClick={onClose}>
          {t("inbound.receive.import.cancel")}
        </ActionButton>
        <ActionButton
          kind="confirm"
          className="hn-scan-primary hn-scan-noicon"
          disabled={!file || checking}
          onClick={() => void check()}
        >
          {t(
            checking
              ? "inbound.receive.import.checking"
              : "inbound.receive.import.check",
          )}
        </ActionButton>
      </>
    ) : step === 2 ? (
      <>
        {errorFile(invalid.map((item) => ({ item, error: item.error ?? "" })))}
        {otherFile}
        <ActionButton
          kind="confirm"
          className="hn-scan-primary hn-scan-noicon"
          disabled={!valid.length}
          onClick={() => onStart(valid)}
        >
          {t("inbound.receive.import.submit", { count: valid.length })}
        </ActionButton>
      </>
    ) : run?.status === "running" ? (
      <>
        <ActionButton kind="cancel" onClick={onClose}>
          {t("inbound.receive.import.background")}
        </ActionButton>
        <ActionButton kind="deactivate" appearance="tonal" onClick={onStop}>
          {t("inbound.receive.import.stop")}
        </ActionButton>
      </>
    ) : (
      <>
        {errorFile(run?.rejected ?? [])}
        {otherFile}
        <ActionButton
          kind="confirm"
          className="hn-scan-primary hn-scan-noicon"
          onClick={() => {
            onReset();
            onClose();
          }}
        >
          {t("common.close")}
        </ActionButton>
      </>
    );

  const table = (list: { item: OutboundImportItem; error?: string }[]) => (
    <>
      {list.slice(0, VISIBLE_ROWS).map(({ item, error: message }) => (
        <tr key={item.row} className={message ? "is-error" : undefined}>
          <td>{item.row}</td>
          <td>
            <b>{item.sku || "—"}</b>
          </td>
          <td className="is-mono">{item.serial || "—"}</td>
          <td className="is-mono">{item.carton || "—"}</td>
          <td className={message ? "is-red" : "is-green"}>
            {message ??
              (isWholeCarton(item)
                ? `${copy("Hợp lệ, cả thùng", "Valid, whole carton")} ${item.itemIds.length}`
                : copy("Hợp lệ", "Valid"))}
          </td>
        </tr>
      ))}
      {list.length > VISIBLE_ROWS ? (
        <tr>
          <td colSpan={5} className="hn-scan-sub">
            {t("inbound.receive.import.moreRows", {
              count: list.length - VISIBLE_ROWS,
            })}
          </td>
        </tr>
      ) : null}
    </>
  );
  const head = (
    <thead>
      <tr>
        <th>{copy("Dòng", "Row")}</th>
        <th>{copy("Mã hàng", "SKU")}</th>
        <th>Serial</th>
        <th>{copy("Mã thùng", "Carton code")}</th>
        <th>{copy("Kết quả", "Result")}</th>
      </tr>
    </thead>
  );
  const guide = [
    [
      "ma_sku",
      copy("Không", "No"),
      copy(
        "Nếu điền, hệ thống đối chiếu serial có đúng mã hàng này không.",
        "When filled in, the serial is checked against this SKU.",
      ),
    ],
    [
      "serial",
      copy("Xuất từng chiếc", "To issue single units"),
      copy(
        "Serial đang tồn trong kho xuất của phiếu, mỗi chiếc một dòng, không trùng.",
        "Serial in stock at the slip's warehouse, one unit per row, no duplicates.",
      ),
    ],
    [
      "ma_thung",
      copy("Xuất cả thùng", "To issue a whole carton"),
      copy(
        "Để trống serial và chỉ điền mã thùng thì xuất nguyên thùng. Điền cả hai thì chỉ xuất serial đó.",
        "Leave serial empty and fill in only the carton code to issue the whole carton. With both, only that serial is issued.",
      ),
    ],
  ];

  return (
    <ScanDialog
      size="lg"
      title={copy("Nhập mã xuất từ Excel", "Import issue codes from Excel")}
      busy={checking}
      onClose={() => {
        if (run && run.status !== "running") onReset();
        onClose();
      }}
      actions={actions}
    >
      <ol className="hn-scan-steps">
        {(
          [
            "inbound.receive.import.step1",
            "inbound.receive.import.step2",
            "inbound.receive.import.step3",
          ] as const
        ).map((key, index) => (
          <li key={key} aria-current={step === index + 1 ? "step" : undefined}>
            {t(key)}
          </li>
        ))}
      </ol>
      {step === 1 ? (
        <>
          <ScanFileDrop
            file={file}
            hint={t("inbound.receive.import.dropHint")}
            label={copy("File Excel mã xuất", "Issue code Excel file")}
            onChoose={choose}
          />
          {error ? (
            <ScanNotice tone="error" live>
              {error}
            </ScanNotice>
          ) : null}
          <div className="hn-scan-table-wrap">
            <table className="hn-scan-table">
              <thead>
                <tr>
                  <th>{copy("Cột", "Column")}</th>
                  <th>{copy("Bắt buộc", "Required")}</th>
                  <th>{copy("Ghi chú", "Note")}</th>
                </tr>
              </thead>
              <tbody>
                {guide.map(([column, required, note]) => (
                  <tr key={column}>
                    <td>
                      <b>{column}</b>
                    </td>
                    <td>{required}</td>
                    <td>{note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
      {step === 2 ? (
        <>
          <div className="hn-scan-sub">
            File: <b>{file?.name}</b> · {documentCode}
          </div>
          <dl className="hn-scan-stats">
            {(
              [
                [copy("Tổng dòng", "Rows"), items?.length ?? 0, ""],
                [copy("Hợp lệ", "Valid"), valid.length, "is-ok"],
                [
                  copy("Lỗi", "Errors"),
                  invalid.length,
                  invalid.length ? "is-error" : "",
                ],
                [
                  copy("Nguyên thùng", "Whole cartons"),
                  valid.filter(isWholeCarton).length,
                  "",
                ],
                [copy("Số lượng sẽ nhận", "Units to record"), quantity, ""],
              ] as const
            ).map(([label, value, tone]) => (
              <div key={label} className={tone || undefined}>
                <dt>{label}</dt>
                <dd>{formatQuantity(value)}</dd>
              </div>
            ))}
          </dl>
          {invalid.length ? (
            <ScanNotice tone="warning">
              {copy(
                "Dòng lỗi sẽ không được ghi nhận. Có thể ghi nhận các dòng hợp lệ ngay, sửa dòng lỗi rồi nhập lại sau.",
                "Rows with errors will not be recorded. Record the valid rows now, then fix the others and import again.",
              )}
            </ScanNotice>
          ) : (
            <ScanNotice tone="ok">
              {t("inbound.receive.import.allValid", { count: valid.length })}
            </ScanNotice>
          )}
          <div className="hn-scan-table-wrap">
            <table className="hn-scan-table">
              {head}
              <tbody>
                {table(invalid.map((item) => ({ item, error: item.error })))}
                {valid.length ? (
                  <tr>
                    <td colSpan={5} className="hn-scan-sub">
                      {t("inbound.receive.import.validSummary", {
                        count: valid.length,
                        detail: [...bySku]
                          .map(([sku, count]) => `${sku} × ${count}`)
                          .join(", "),
                      })}{" "}
                      —{" "}
                      <button
                        type="button"
                        className="hn-scan-link"
                        aria-expanded={showAll}
                        onClick={() => setShowAll((current) => !current)}
                      >
                        {t(
                          showAll
                            ? "inbound.receive.import.hideAll"
                            : "inbound.receive.import.showAll",
                        )}
                      </button>
                    </td>
                  </tr>
                ) : null}
                {showAll ? table(valid.map((item) => ({ item }))) : null}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
      {run ? (
        <>
          <div>
            <ScanImportProgress run={run} />
            <div className="hn-scan-sub">
              {run.status === "running"
                ? copy(
                    "Mỗi dòng đi qua đúng kiểm tra như khi quét. Có thể đóng hộp này, việc ghi nhận vẫn tiếp tục.",
                    "Every row goes through the same checks as a scan. You can close this box, recording continues.",
                  )
                : run.status === "stopped"
                  ? copy(
                      "Các dòng chưa gửi không được ghi nhận. Nhập lại file để ghi nhận tiếp; dòng đã nhận sẽ được báo là đã quét.",
                      "Unsent rows were not recorded. Import the file again to continue; recorded rows will show as already scanned.",
                    )
                  : copy(
                      "Bảng đối chiếu trên phiếu cho biết mã hàng nào còn thiếu. Tồn kho chỉ bị trừ khi xác nhận xuất.",
                      "The reconciliation table shows which SKUs are still short. Stock is deducted only when you confirm the issue.",
                    )}
            </div>
          </div>
          {run.stopReason ? (
            <ScanNotice tone="error" live>
              {run.stopReason}
            </ScanNotice>
          ) : null}
          {run.status !== "running" && run.rejected.length ? (
            <>
              <b>
                {t("inbound.receive.import.rejectedRows", {
                  count: run.rejected.length,
                })}
              </b>
              <div className="hn-scan-table-wrap">
                <table className="hn-scan-table">
                  {head}
                  <tbody>{table(run.rejected)}</tbody>
                </table>
              </div>
            </>
          ) : null}
        </>
      ) : null}
    </ScanDialog>
  );
}
