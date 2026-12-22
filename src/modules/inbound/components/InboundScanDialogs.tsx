import { useState } from "react";
import { UiTextField } from "@/shared/ui";
import { ActionButton } from "@/shared/components/actions";
import { useT } from "@/shared/i18n/useT";
import { formatQuantity } from "@/shared/utils/format-number";
import type { InboundLine } from "../types";
import { RichText, ScanDialog, ScanNotice } from "./InboundScanParts";

const SHORT_REASON_MAX = 1000;

function totals(lines: InboundLine[]) {
  return {
    scanned: lines.reduce((sum, line) => sum + line.scanned, 0),
    expected: lines.reduce((sum, line) => sum + line.expected, 0),
  };
}

/** "Ghi nhận nhập kho?" — phiếu đã quét đủ theo chứng từ. */
export function InboundPostConfirmDialog({
  documentCode,
  warehouseName,
  lines,
  misaConnected,
  pending,
  onClose,
  onConfirm,
}: {
  documentCode: string;
  warehouseName: string;
  lines: InboundLine[];
  misaConnected: boolean;
  pending: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const t = useT();
  const { scanned, expected } = totals(lines);
  return (
    <ScanDialog
      title={t("inbound.receive.confirmTitle")}
      busy={pending}
      onClose={onClose}
      actions={
        <>
          <ActionButton kind="cancel" disabled={pending} onClick={onClose}>
            {t("inbound.receive.back")}
          </ActionButton>
          <ActionButton
            kind="confirm"
            className="hn-scan-primary"
            disabled={pending}
            onClick={onConfirm}
          >
            {pending ? t("inbound.detail.posting") : t("inbound.detail.post")}
          </ActionButton>
        </>
      }
    >
      <ScanNotice tone="ok" title={t("inbound.receive.totalMatched")}>
        {t("inbound.receive.confirmMatched", {
          lines: lines.length,
          scanned: formatQuantity(scanned),
          expected: formatQuantity(expected),
        })}
      </ScanNotice>
      <div>
        <RichText
          text={t("inbound.receive.confirmBody", {
            code: documentCode,
            count: formatQuantity(scanned),
            warehouse: warehouseName,
          })}
        />
      </div>
      {misaConnected ? (
        <ScanNotice tone="info" title={t("inbound.receive.misaSync")}>
          {t("inbound.receive.misaSyncBody", {
            count: formatQuantity(expected),
          })}
        </ScanNotice>
      ) : null}
    </ScanDialog>
  );
}

/** "Chưa quét đủ theo chứng từ": quét tiếp, hoặc nhận thiếu kèm lý do. */
export function InboundShortDialog({
  lines,
  misaConnected,
  pending,
  onClose,
  onConfirm,
}: {
  lines: InboundLine[];
  misaConnected: boolean;
  pending: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const t = useT();
  const [accept, setAccept] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState(false);
  const { scanned, expected } = totals(lines);
  const short = lines.filter((line) => line.scanned < line.expected);
  const shortTotal = short.reduce(
    (sum, line) => sum + line.expected - line.scanned,
    0,
  );
  const misaDetail = short
    .map(
      (line) =>
        `${line.sku}: ${formatQuantity(line.expected)} → ${formatQuantity(line.scanned)}`,
    )
    .join("; ");
  return (
    <ScanDialog
      title={t("inbound.receive.shortTitle")}
      size="lg"
      busy={pending}
      onClose={onClose}
      actions={
        <>
          <ActionButton kind="cancel" disabled={pending} onClick={onClose}>
            {t("inbound.receive.shortBack")}
          </ActionButton>
          <ActionButton
            kind="confirm"
            className="hn-scan-primary hn-scan-noicon"
            disabled={pending}
            onClick={() => {
              if (!reason.trim()) {
                setAccept(true);
                setError(true);
              } else if (accept) onConfirm(reason.trim());
              // Đã chọn lại "Quay lại quét tiếp": không ghi nhận gì.
              else onClose();
            }}
          >
            {pending
              ? t("inbound.detail.posting")
              : t("inbound.receive.shortSubmit")}
          </ActionButton>
        </>
      }
    >
      <div className="hn-scan-table-wrap">
        <table className="hn-scan-table">
          <thead>
            <tr>
              <th>SKU</th>
              <th className="is-num">{t("inbound.receive.colDocument")}</th>
              <th className="is-num">{t("inbound.receive.colScanned")}</th>
              <th className="is-num">{t("inbound.receive.shortColMissing")}</th>
            </tr>
          </thead>
          <tbody>
            {short.map((line) => (
              <tr key={line.id} className="is-error">
                <td>
                  <b>{line.sku}</b>
                  <div className="hn-scan-sub">{line.skuName}</div>
                </td>
                <td className="is-num">{formatQuantity(line.expected)}</td>
                <td className="is-num">{formatQuantity(line.scanned)}</td>
                <td className="is-num is-red">
                  <b>{formatQuantity(line.expected - line.scanned)}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div
        role="radiogroup"
        aria-label={t("inbound.receive.shortChoice")}
        className="hn-scan-choices"
      >
        <label>
          <input
            type="radio"
            name="inbound-short"
            checked={!accept}
            disabled={pending}
            onChange={() => setAccept(false)}
          />
          <span>
            <b>{t("inbound.receive.shortContinue")}</b>
            <span className="hn-scan-sub">
              {t("inbound.receive.shortContinueHint")}
            </span>
          </span>
        </label>
        <label>
          <input
            type="radio"
            name="inbound-short"
            checked={accept}
            disabled={pending}
            onChange={() => setAccept(true)}
          />
          <span>
            <b>{t("inbound.receive.shortAccept")}</b>
            <span className="hn-scan-sub">
              {t("inbound.receive.shortAcceptHint", {
                scanned: formatQuantity(scanned),
                expected: formatQuantity(expected),
              })}
            </span>
          </span>
        </label>
      </div>
      <UiTextField
        fullWidth
        required
        value={reason}
        disabled={pending}
        onChange={(event) => {
          setReason(event.target.value);
          setError(false);
          // Đã gõ lý do nghĩa là chọn nhận thiếu.
          if (event.target.value.trim()) setAccept(true);
        }}
        label={t("inbound.receive.shortReason")}
        placeholder={t("inbound.receive.shortReasonPlaceholder")}
        slotProps={{
          inputLabel: { shrink: true },
          htmlInput: { maxLength: SHORT_REASON_MAX },
        }}
        error={error}
        helperText={
          error ? t("inbound.receive.shortReasonRequired") : undefined
        }
      />
      {misaConnected ? (
        <ScanNotice tone="info" title={t("inbound.receive.misaImpact")}>
          <div>
            <RichText
              text={t("inbound.receive.misaNotCreated", {
                detail: misaDetail,
                diff: formatQuantity(shortTotal),
              })}
            />
          </div>
          <div>
            <RichText text={t("inbound.receive.misaCreated")} />
          </div>
        </ScanNotice>
      ) : null}
    </ScanDialog>
  );
}

/** "Đã nhập kho" — kết quả sau khi ghi nhận thành công. */
export function InboundPostedDialog({
  documentCode,
  quantity,
  skuCount,
  codeCount,
  movementCodes,
  misaState,
  misaMatched = false,
  onClose,
  onView,
}: {
  documentCode: string;
  quantity: number;
  skuCount: number;
  codeCount: number;
  movementCodes: string[];
  misaState?: string;
  /** Đề nghị còn chờ sinh chứng từ và số thực nhận khớp: không phải gửi lại. */
  misaMatched?: boolean;
  onClose: () => void;
  /** Chỉ kế toán/quản lý có nút "Xem phiếu". */
  onView?: () => void;
}) {
  const t = useT();
  return (
    <ScanDialog
      title={t("inbound.receive.postedTitle")}
      onClose={onClose}
      actions={
        <>
          <ActionButton kind="close" onClick={onClose}>
            {t("inbound.receive.close")}
          </ActionButton>
          {onView ? (
            <ActionButton
              kind="view"
              className="hn-scan-primary hn-scan-noicon"
              onClick={onView}
            >
              {t("inbound.receive.viewDocument")}
            </ActionButton>
          ) : null}
        </>
      }
    >
      <ScanNotice
        tone="ok"
        live
        title={t("inbound.receive.postedHeading", {
          count: formatQuantity(quantity),
        })}
      >
        <div>
          {t("inbound.receive.postedBody", {
            code: documentCode,
            skus: skuCount,
            codes: formatQuantity(codeCount),
          })}
        </div>
        {movementCodes.length ? (
          <div className="hn-scan-sub">
            {t("inbound.post.evidenceMovements", {
              count: movementCodes.length,
            })}{" "}
            {movementCodes.join(", ")}
          </div>
        ) : null}
      </ScanNotice>
      {misaState ? (
        <ScanNotice
          tone="info"
          title={t("inbound.receive.misaTitle", { state: misaState })}
        >
          {misaMatched ? <div>{t("inbound.receive.misaMatched")}</div> : null}
        </ScanNotice>
      ) : null}
    </ScanDialog>
  );
}
