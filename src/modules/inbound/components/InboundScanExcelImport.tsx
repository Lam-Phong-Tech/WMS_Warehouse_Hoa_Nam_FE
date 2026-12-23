import { useMemo, useRef, useState } from "react";
import { ActionButton } from "@/shared/components/actions";
import { DownloadOutlined } from "@/shared/components/icons";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { getApiErrorMessage } from "@/shared/api/api-error";
import { useT } from "@/shared/i18n/useT";
import { formatQuantity } from "@/shared/utils/format-number";
import type { ScanImportRun } from "../hooks/use-inbound-scan-import";
import { checkInboundScanImport } from "../services/inboundService";
import type { InboundDetail, InboundScanEntry } from "../types";
import {
  checkScanRows,
  downloadScanErrors,
  downloadScanTemplate,
  parseScanExcel,
  scanRowCarton,
  scanRowIdentity,
  ScanExcelError,
  type ScanImportItem,
} from "./inbound-scan-excel";
import { isValidCartonCode } from "../utils/scan-codes";
import { RichText, ScanDialog, ScanNotice } from "./InboundScanParts";

const VISIBLE_ROWS = 200;

function Progress({ run }: { run: ScanImportRun }) {
  const t = useT();
  const done = run.processed - run.rejected.length;
  const key =
    run.status === "running"
      ? "inbound.receive.import.running"
      : run.status === "done"
        ? "inbound.receive.import.done"
        : "inbound.receive.import.stopped";
  const text = t(key, {
    done: formatQuantity(run.status === "running" ? run.processed : done),
    total: formatQuantity(run.total),
  });
  const percent = Math.round((run.processed * 100) / Math.max(run.total, 1));
  return (
    <div role="status">
      <b>{text}</b>
      <div
        className="hn-scan-bar is-import"
        role="progressbar"
        aria-label={text}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <i style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

/** Dải tiến độ ở thẻ quét khi hộp Import đã đóng ("Chạy nền"). */
export function InboundScanImportBanner({
  run,
  onView,
  onStop,
}: {
  run: ScanImportRun;
  onView: () => void;
  onStop: () => void;
}) {
  const t = useT();
  return (
    <div className="hn-scan-import-banner">
      <Progress run={run} />
      <ActionButton kind="view" appearance="tonal" onClick={onView}>
        {t("inbound.receive.import.view")}
      </ActionButton>
      {run.status === "running" ? (
        <ActionButton kind="deactivate" appearance="tonal" onClick={onStop}>
          {t("inbound.receive.import.stop")}
        </ActionButton>
      ) : null}
    </div>
  );
}

export interface InboundScanExcelImportProps {
  detail: InboundDetail;
  entries: InboundScanEntry[];
  defaultLot: string;
  /** Có giá trị = đang ở bước 3 (đang chạy, đã xong hoặc đã dừng). */
  run: ScanImportRun | null;
  onStart: (items: ScanImportItem[]) => void;
  onStop: () => void;
  onReset: () => void;
  onClose: () => void;
}

/** Hộp "Import serial từ Excel": 1. Chọn file › 2. Kiểm tra › 3. Ghi nhận. */
export function InboundScanExcelImport({
  detail,
  entries,
  defaultLot,
  run,
  onStart,
  onStop,
  onReset,
  onClose,
}: InboundScanExcelImportProps) {
  const t = useT();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [items, setItems] = useState<ScanImportItem[] | null>(null);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const [dragging, setDragging] = useState(false);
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
  const lots = new Set(valid.map((item) => item.lotNo).filter(Boolean)).size;
  const cartons = new Set(valid.map((item) => item.cartonCode).filter(Boolean))
    .size;
  const bySku = new Map<string, { rows: number; quantity: number }>();
  for (const item of valid) {
    const current = bySku.get(item.sku) ?? { rows: 0, quantity: 0 };
    bySku.set(item.sku, {
      rows: current.rows + 1,
      quantity: current.quantity + item.quantity,
    });
  }
  const validDetail = [...bySku]
    .map(([sku, value]) =>
      value.quantity === value.rows
        ? `${sku} × ${formatQuantity(value.rows)}`
        : t("inbound.receive.import.validBox", {
            sku,
            rows: value.rows,
            count: formatQuantity(value.quantity),
          }),
    )
    .join(", ");

  const choose = (next: File | undefined) => {
    if (!next) return;
    if (!/\.xlsx$/i.test(next.name)) {
      setFile(null);
      setError(t("inbound.receive.import.errType"));
      return;
    }
    setFile(next);
    setError("");
  };

  const check = async () => {
    if (!file) return;
    setChecking(true);
    setError("");
    try {
      let rows;
      try {
        rows = parseScanExcel(await file.arrayBuffer(), t);
      } catch (reason) {
        setError(
          reason instanceof ScanExcelError
            ? reason.message
            : t("inbound.receive.import.errRead"),
        );
        return;
      }
      const codes = [...new Set(rows.map(scanRowIdentity))].filter(
        (code) => code && code.length <= 100,
      );
      const cartons = [...new Set(rows.map(scanRowCarton))].filter(
        isValidCartonCode,
      );
      const taken = await checkInboundScanImport(
        detail.document.id,
        codes,
        cartons,
      );
      setItems(
        checkScanRows(
          rows,
          { lines: detail.lines, entries, taken, defaultLot },
          t,
        ),
      );
      setShowAll(false);
    } catch (reason) {
      setError(getApiErrorMessage(reason, t("inbound.receive.import.errRead")));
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

  const steps = (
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
  );

  const columns = [
    ["ma_sku", "yes", "noteSku"],
    ["serial", "requiredSerial", "noteSerial"],
    ["so_lo", "no", "noteLot"],
    ["ma_thung", "no", "noteCarton"],
    ["so_luong", "requiredQuantity", "noteQuantity"],
    ["ma_quet", "no", "noteCode"],
  ] as const;

  const actions =
    step === 1 ? (
      <>
        <ActionButton
          kind="download"
          appearance="tonal"
          className="hn-scan-left"
          onClick={downloadScanTemplate}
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
        {invalid.length ? (
          <ActionButton
            kind="download"
            appearance="tonal"
            className="hn-scan-left"
            onClick={() =>
              downloadScanErrors(
                invalid.map((item) => ({
                  source: item.source,
                  error: item.error ?? "",
                })),
                documentCode,
              )
            }
          >
            {t("inbound.receive.import.errorFile", { count: invalid.length })}
          </ActionButton>
        ) : null}
        <ActionButton kind="cancel" onClick={restart}>
          {t("inbound.receive.import.otherFile")}
        </ActionButton>
        <ActionButton
          kind="confirm"
          className="hn-scan-primary hn-scan-noicon"
          disabled={valid.length === 0}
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
        {run?.rejected.length ? (
          <ActionButton
            kind="download"
            appearance="tonal"
            className="hn-scan-left"
            onClick={() =>
              downloadScanErrors(
                run.rejected.map(({ item, error: message }) => ({
                  source: item.source,
                  error: message,
                })),
                documentCode,
              )
            }
          >
            {t("inbound.receive.import.errorFile", {
              count: run.rejected.length,
            })}
          </ActionButton>
        ) : null}
        <ActionButton kind="cancel" onClick={restart}>
          {t("inbound.receive.import.otherFile")}
        </ActionButton>
        <ActionButton
          kind="confirm"
          className="hn-scan-primary hn-scan-noicon"
          onClick={() => {
            restart();
            onClose();
          }}
        >
          {t("inbound.receive.close")}
        </ActionButton>
      </>
    );

  const rowTable = (
    rows: { item: ScanImportItem; error?: string }[],
    tail?: number,
  ) => (
    <>
      {rows.map(({ item, error: message }) => (
        <tr key={item.row} className={message ? "is-error" : undefined}>
          <td>{item.row}</td>
          <td>
            <b>{item.sku || EMPTY_TEXT}</b>
          </td>
          <td className="is-mono">{item.code || EMPTY_TEXT}</td>
          <td className="is-mono">{item.lotNo || EMPTY_TEXT}</td>
          <td className="is-mono">{item.cartonCode || EMPTY_TEXT}</td>
          <td className={message ? "is-red" : "is-green"}>
            {message ?? t("inbound.receive.import.valid")}
          </td>
        </tr>
      ))}
      {tail ? (
        <tr>
          <td colSpan={6} className="hn-scan-sub">
            {t("inbound.receive.import.moreRows", { count: tail })}
          </td>
        </tr>
      ) : null}
    </>
  );
  const head = (
    <thead>
      <tr>
        <th>{t("inbound.receive.import.colRow")}</th>
        <th>SKU</th>
        <th>{t("inbound.receive.import.colSerial")}</th>
        <th>{t("inbound.detail.colLot")}</th>
        <th>{t("inbound.receive.import.colCarton")}</th>
        <th>{t("inbound.receive.import.colError")}</th>
      </tr>
    </thead>
  );

  return (
    <ScanDialog
      title={t("inbound.receive.import.title")}
      size="lg"
      busy={checking}
      onClose={onClose}
      actions={actions}
    >
      {steps}
      {step === 1 ? (
        <>
          <div
            className={`hn-scan-drop${dragging ? " is-over" : ""}`}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              choose(event.dataTransfer.files[0]);
            }}
          >
            <DownloadOutlined />
            <div>
              <b>{file?.name ?? t("inbound.receive.import.drop")}</b>{" "}
              {t("inbound.receive.import.or")}{" "}
              <button
                type="button"
                className="hn-scan-link"
                onClick={() => inputRef.current?.click()}
              >
                {t("inbound.receive.import.choose")}
              </button>
            </div>
            <div className="hn-scan-sub">
              {t("inbound.receive.import.dropHint")}
            </div>
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx"
              hidden
              aria-label={t("inbound.receive.import.fileLabel")}
              onChange={(event) => {
                choose(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </div>
          {error ? (
            <ScanNotice tone="error" live>
              {error}
            </ScanNotice>
          ) : null}
          <div className="hn-scan-table-wrap">
            <table className="hn-scan-table">
              <thead>
                <tr>
                  <th>{t("inbound.receive.import.colColumn")}</th>
                  <th>{t("inbound.receive.import.colRequired")}</th>
                  <th>{t("inbound.receive.import.colNote")}</th>
                </tr>
              </thead>
              <tbody>
                {columns.map(([name, required, note]) => (
                  <tr key={name}>
                    <td>
                      <b>{name}</b>
                    </td>
                    <td>{t(`inbound.receive.import.${required}`)}</td>
                    <td>
                      <RichText text={t(`inbound.receive.import.${note}`)} />
                    </td>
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
            {t("inbound.receive.import.file")}: <b>{file?.name}</b> ·{" "}
            {t("inbound.receive.import.document", { code: documentCode })}
          </div>
          <dl className="hn-scan-stats">
            <div>
              <dt>{t("inbound.receive.import.total")}</dt>
              <dd>{formatQuantity(items?.length ?? 0)}</dd>
            </div>
            <div className="is-ok">
              <dt>{t("inbound.receive.import.valid")}</dt>
              <dd>{formatQuantity(valid.length)}</dd>
            </div>
            <div className={invalid.length ? "is-error" : undefined}>
              <dt>{t("inbound.receive.import.invalid")}</dt>
              <dd>{formatQuantity(invalid.length)}</dd>
            </div>
            <div>
              <dt>{t("inbound.receive.import.lots")}</dt>
              <dd>{lots}</dd>
            </div>
            <div>
              <dt>{t("inbound.receive.import.cartons")}</dt>
              <dd>{formatQuantity(cartons)}</dd>
            </div>
          </dl>
          {invalid.length ? (
            <ScanNotice tone="warning">
              <RichText
                text={t("inbound.receive.import.warning", {
                  valid: valid.length,
                  invalid: invalid.length,
                })}
              />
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
                {rowTable(
                  invalid
                    .slice(0, VISIBLE_ROWS)
                    .map((item) => ({ item, error: item.error })),
                  Math.max(invalid.length - VISIBLE_ROWS, 0),
                )}
                {valid.length ? (
                  <tr>
                    <td colSpan={6} className="hn-scan-sub">
                      {t("inbound.receive.import.validSummary", {
                        count: valid.length,
                        detail: validDetail,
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
                {showAll
                  ? rowTable(
                      valid.slice(0, VISIBLE_ROWS).map((item) => ({ item })),
                      Math.max(valid.length - VISIBLE_ROWS, 0),
                    )
                  : null}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
      {run ? (
        <>
          <div>
            <Progress run={run} />
            <div className="hn-scan-sub">
              {run.status === "running"
                ? t("inbound.receive.import.runningHint")
                : run.status === "stopped"
                  ? t("inbound.receive.import.stoppedHint")
                  : null}
            </div>
          </div>
          {run.stopReason ? (
            <ScanNotice tone="error" live>
              {run.stopReason}
            </ScanNotice>
          ) : null}
          {run.status === "running" ? (
            <ScanNotice tone="info">
              {t("inbound.receive.import.runningInfo")}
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
                  <tbody>
                    {rowTable(
                      run.rejected.slice(0, VISIBLE_ROWS),
                      Math.max(run.rejected.length - VISIBLE_ROWS, 0),
                    )}
                  </tbody>
                </table>
              </div>
            </>
          ) : null}
        </>
      ) : null}
    </ScanDialog>
  );
}
