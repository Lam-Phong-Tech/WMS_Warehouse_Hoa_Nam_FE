import { useId, type ReactNode } from "react";
import { UiDialog, UiStatusBadge } from "@/shared/ui";
import { ActionIconButton } from "@/shared/components/actions";
import {
  CheckOutlined,
  CloseCircleOutlined,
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

/** Bảng "Đối chiếu chứng từ ↔ thực quét" của phiếu lập danh sách trước (PLANNED). */
export function InboundReconcileTable({
  lines,
  posted,
  renderSku,
  renderExtra,
}: {
  lines: InboundLine[];
  posted: boolean;
  renderSku: (line: InboundLine) => ReactNode;
  /** Phần thêm dưới tên hàng (cảnh báo thiếu thông tin SKU). */
  renderExtra?: (line: InboundLine) => ReactNode;
}) {
  const t = useT();
  const doneOf = (line: InboundLine) => (posted ? line.posted : line.scanned);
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
            <th>{t("inbound.detail.colType")}</th>
            <th>{t("inbound.detail.colUnit")}</th>
            <th className="is-num">{t("inbound.receive.colDocument")}</th>
            <th className="is-num">
              {t(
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
                <td>
                  {line.productType ? (
                    <span className="hn-scan-pill">
                      {businessLabel(SKU_TYPE_LABELS, line.productType)}
                    </span>
                  ) : (
                    EMPTY_TEXT
                  )}
                </td>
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
            <td colSpan={4} className="is-num">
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
