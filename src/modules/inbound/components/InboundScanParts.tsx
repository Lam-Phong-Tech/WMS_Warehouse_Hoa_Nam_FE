import { useId, useRef, useState, type ReactNode } from "react";
import { UiDialog, UiStatusBadge } from "@/shared/ui";
import { ActionIconButton } from "@/shared/components/actions";
import {
  CheckOutlined,
  CloseCircleOutlined,
  DownloadOutlined,
  ExclamationCircleFilled,
  WarningOutlined,
} from "@/shared/components/icons";
import {
  SKU_TYPE_LABELS,
  businessLabel,
} from "@/shared/constants/business-labels";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { useT } from "@/shared/i18n/useT";
import { formatQuantity } from "@/shared/utils/format-number";
import type { InboundLine } from "../types";
import "../pages/inbound-scan-drawer.css";

/** Câu dịch có đoạn in đậm viết bằng `**…**` — giữ nguyên một chuỗi để dịch trọn câu. */
export function RichText({ text }: { text: string }) {
  return (
    <>
      {text
        .split("**")
        .map((part, index) =>
          index % 2 ? (
            <b key={index}>{part}</b>
          ) : (
            <span key={index}>{part}</span>
          ),
        )}
    </>
  );
}

const NOTICE_ICON = {
  ok: CheckOutlined,
  error: CloseCircleOutlined,
  warning: WarningOutlined,
  info: ExclamationCircleFilled,
};

/** Hộp thông báo của màn quét: nền nhạt + viền cùng tông (mockup `.alert`). */
export function ScanNotice({
  tone,
  title,
  children,
  live = false,
  action,
}: {
  tone: keyof typeof NOTICE_ICON;
  title?: ReactNode;
  children?: ReactNode;
  /** Kết quả vừa phát sinh → trình đọc màn hình đọc ngay. */
  live?: boolean;
  action?: ReactNode;
}) {
  const Icon = NOTICE_ICON[tone];
  return (
    <div
      className={`hn-scan-notice is-${tone}`}
      role={live ? (tone === "error" ? "alert" : "status") : undefined}
    >
      <Icon />
      <div>
        {title ? <strong>{title}</strong> : null}
        {children}
      </div>
      {action}
    </div>
  );
}

/** Hộp thoại của luồng quét: tiêu đề có nút ✕, kẻ ngăn đầu/chân (mockup `.modal`). */
export function ScanDialog({
  title,
  size = "sm",
  busy = false,
  onClose,
  actions,
  children,
}: {
  title: string;
  size?: "sm" | "lg";
  busy?: boolean;
  onClose: () => void;
  actions: ReactNode;
  children: ReactNode;
}) {
  const t = useT();
  const titleId = useId();
  return (
    <UiDialog
      open
      className={`hn-scan-dialog is-${size}`}
      maxWidth={false}
      onClose={(_event, reason) => {
        if (!busy && reason !== "backdropClick") onClose();
      }}
      aria-labelledby={titleId}
      title={
        <span className="hn-scan-dialog__head">
          <span id={titleId}>{title}</span>
          <ActionIconButton
            kind="close"
            label={t("common.close")}
            disabled={busy}
            onClick={onClose}
          />
        </span>
      }
      actions={actions}
    >
      <div className="hn-scan-dialog__body">{children}</div>
    </UiDialog>
  );
}

/** Ô kéo thả hoặc chọn file Excel mã quét. */
export function ScanFileDrop({
  file,
  hint,
  label,
  onChoose,
}: {
  file: File | null;
  hint: string;
  label: string;
  onChoose: (file: File | undefined) => void;
}) {
  const t = useT();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  return (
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
        onChoose(event.dataTransfer.files[0]);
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
      <div className="hn-scan-sub">{hint}</div>
      <input
        ref={inputRef}
        type="file"
        accept=".xlsx"
        hidden
        aria-label={label}
        onChange={(event) => {
          onChoose(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
    </div>
  );
}

/** Bảng "Đối chiếu chứng từ ↔ thực quét" của phiếu lập danh sách trước (PLANNED). */
/** Phần của một dòng phiếu mà bảng đối chiếu cần; phiếu xuất dùng chung bảng này. */
export type ReconcileLine = Pick<
  InboundLine,
  | "id"
  | "sku"
  | "skuName"
  | "productType"
  | "productUnit"
  | "expected"
  | "scanned"
  | "posted"
>;

export function InboundReconcileTable<T extends ReconcileLine>({
  lines,
  posted,
  doneLabel,
  hideType = false,
  renderSku,
  renderExtra,
}: {
  lines: T[];
  posted: boolean;
  /** Tên cột số đã làm; mặc định Đã quét / Thực nhận của phiếu nhập. */
  doneLabel?: string;
  hideType?: boolean;
  renderSku: (line: T) => ReactNode;
  /** Phần thêm dưới tên hàng (cảnh báo thiếu thông tin SKU). */
  renderExtra?: (line: T) => ReactNode;
}) {
  const t = useT();
  const doneOf = (line: T) => (posted ? line.posted : line.scanned);
  const totalDocument = lines.reduce((sum, line) => sum + line.expected, 0);
  const totalDone = lines.reduce((sum, line) => sum + doneOf(line), 0);
  const totalMissing = lines.reduce(
    (sum, line) => sum + Math.max(line.expected - doneOf(line), 0),
    0,
  );
  return (
    <div className="hn-scan-table-wrap">
      <table className="hn-scan-table hn-scan-reconcile">
        <thead>
          <tr>
            <th>#</th>
            <th>SKU</th>
            {hideType ? null : <th>{t("inbound.detail.colType")}</th>}
            <th>{t("inbound.detail.colUnit")}</th>
            <th className="is-num">{t("inbound.receive.colDocument")}</th>
            <th className="is-num">
              {doneLabel ??
                t(
                  posted
                    ? "inbound.receive.colReceived"
                    : "inbound.receive.colScanned",
                )}
            </th>
            <th>{t("inbound.receive.colProgress")}</th>
            <th>{t("inbound.receive.colMatch")}</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line, index) => {
            const done = doneOf(line);
            const missing = Math.max(line.expected - done, 0);
            const percent =
              line.expected > 0
                ? Math.min(100, Math.round((done * 100) / line.expected))
                : 0;
            return (
              <tr key={line.id}>
                <td>{index + 1}</td>
                <td>
                  <b>{renderSku(line)}</b>
                  <div className="hn-scan-sub">{line.skuName}</div>
                  {renderExtra?.(line)}
                </td>
                {hideType ? null : (
                  <td>
                    {line.productType ? (
                      <span className="hn-scan-pill">
                        {businessLabel(SKU_TYPE_LABELS, line.productType)}
                      </span>
                    ) : (
                      EMPTY_TEXT
                    )}
                  </td>
                )}
                <td>{line.productUnit || EMPTY_TEXT}</td>
                <td className="is-num">
                  <b>{formatQuantity(line.expected)}</b>
                </td>
                <td className="is-num">
                  <b>{formatQuantity(done)}</b>
                </td>
                <td className="hn-scan-progress-cell">
                  <div
                    className={`hn-scan-bar ${missing ? "is-short" : "is-full"}`}
                    role="progressbar"
                    aria-label={`${t("inbound.receive.colProgress")} ${line.sku}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={percent}
                  >
                    <i style={{ width: `${percent}%` }} />
                  </div>
                </td>
                <td>
                  <UiStatusBadge
                    tone={
                      missing === 0
                        ? "success"
                        : done === 0
                          ? "neutral"
                          : "warning"
                    }
                    label={
                      missing === 0
                        ? t("inbound.receive.matchFull")
                        : done === 0
                          ? t("inbound.receive.matchNone")
                          : t("inbound.receive.matchShort", {
                              count: formatQuantity(missing),
                            })
                    }
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={hideType ? 3 : 4} className="is-num">
              {t("inbound.receive.total")}
            </td>
            <td className="is-num">{formatQuantity(totalDocument)}</td>
            <td className="is-num">{formatQuantity(totalDone)}</td>
            <td colSpan={2} className={totalMissing ? "is-amber" : "is-green"}>
              {totalMissing
                ? t("inbound.receive.matchShort", {
                    count: formatQuantity(totalMissing),
                  })
                : t("inbound.receive.totalMatched")}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
