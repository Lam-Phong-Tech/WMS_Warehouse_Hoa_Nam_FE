import { Link } from "react-router-dom";
import { Stack, UiAlert, UiDialog, UiIcon } from "@/shared/ui";
import { ROUTES } from "@/shared/constants/routes";
import { ActionButton } from "@/shared/components/actions";
import { useT } from "@/shared/i18n/useT";
import "@/modules/inbound/pages/inbound-scan-drawer.css";
import type { InboundMisaFailure } from "@/modules/inbound/services/inboundMisaService";
import type { InboundMisaMissing } from "@/modules/inbound/types/misa";

/** create: chưa có phiếu · draft: phiếu vẫn là nháp · edit: phiếu đã gửi, sửa không lưu. */
export type InboundMisaFailMode = "create" | "draft" | "edit";

const KEEP_KEY = {
  create: "inbound.misa.fail.keepCreate",
  draft: "inbound.misa.fail.keepDraft",
  edit: "inbound.misa.fail.keepEdit",
} as const;

const MISSING_TITLE_KEY = {
  create: "inbound.misa.fail.missingTitleCreate",
  draft: "inbound.misa.fail.missingTitleDraft",
  edit: "inbound.misa.fail.missingTitleEdit",
} as const;

/** Lỗi thuộc dòng hàng có tên ngắn; lỗi khác (kho, chi nhánh…) hiện nguyên câu của BE. */
const ITEM_KEYS = {
  MISSING_PRICE: "inbound.misa.fail.itemPrice",
  SKU_NOT_LINKED: "inbound.misa.fail.itemNotLinked",
  UNIT_MISMATCH: "inbound.misa.fail.itemUnit",
  MISSING_VAT: "inbound.misa.fail.itemVat",
} as const;
/** Số mã hàng hiện trên một thẻ trước khi gộp thành "+n". */
const MAX_CHIPS = 6;

function skuPath(id: string): string {
  return `${ROUTES.MASTER_DATA}?${new URLSearchParams({ sku_id: id })}`;
}

function MissingItem({
  row,
  index,
  skuIdOf,
  onFixPrice,
}: {
  row: InboundMisaMissing;
  index: number;
  skuIdOf?: (code: string) => string | undefined;
  onFixPrice?: () => void;
}) {
  const t = useT();
  const skus = row.skus ?? [];
  const lines = row.line_nos ?? [];
  const titleKey = skus.length
    ? ITEM_KEYS[row.code as keyof typeof ITEM_KEYS]
    : undefined;
  const price = row.code === "MISSING_PRICE";
  /** Thiếu ở danh mục mã hàng: mở mã hàng ở tab mới để không mất form đang nhập. */
  const linkOf = (code: string) =>
    price || !titleKey ? undefined : skuIdOf?.(code);
  const single = skus.length === 1 ? linkOf(skus[0]) : undefined;
  return (
    <li className="hn-inbound-misa-fail__item">
      <span className="hn-inbound-misa-fail__no" aria-hidden="true">
        {index}
      </span>
      <div className="hn-inbound-misa-fail__text">
        <b>{titleKey ? t(titleKey) : row.message}</b>
        {titleKey ? (
          <div className="hn-inbound-misa-fail__meta">
            {lines.length ? (
              <span>
                {t("inbound.misa.fail.itemLines", {
                  lines:
                    lines.slice(0, MAX_CHIPS).join(", ") +
                    (lines.length > MAX_CHIPS ? "…" : ""),
                })}
              </span>
            ) : null}
            {skus.slice(0, MAX_CHIPS).map((code) => {
              const id = single ? undefined : linkOf(code);
              return id ? (
                <Link
                  key={code}
                  className="hn-inbound-misa-fail__chip"
                  to={skuPath(id)}
                  target="_blank"
                  rel="noopener"
                >
                  {code}
                </Link>
              ) : (
                <span key={code} className="hn-inbound-misa-fail__chip">
                  {code}
                </span>
              );
            })}
            {skus.length > MAX_CHIPS ? (
              <span>+{skus.length - MAX_CHIPS}</span>
            ) : null}
          </div>
        ) : null}
      </div>
      {price && onFixPrice ? (
        <button
          type="button"
          className="hn-inbound-misa-fail__go"
          onClick={onFixPrice}
        >
          {t("inbound.misa.fail.fixPrice")}
        </button>
      ) : single ? (
        <Link
          className="hn-inbound-misa-fail__go"
          to={skuPath(single)}
          target="_blank"
          rel="noopener"
        >
          {t("inbound.misa.fail.openSku")}
        </Link>
      ) : null}
    </li>
  );
}

/** "Chưa tạo được phiếu nhập": MISA chưa nhận đề nghị nên phiếu chưa được tạo. */
export function InboundMisaFailDialog({
  failure,
  mode,
  canPrice,
  busy,
  onBack,
  onRetry,
  onSaveDraft,
  skuIdOf,
  onFixPrice,
}: {
  failure: InboundMisaFailure;
  mode: InboundMisaFailMode;
  canPrice: boolean;
  busy?: boolean;
  onBack: () => void;
  onRetry: () => void;
  /** Không truyền khi phiếu đã có sẵn (nháp đã lưu / phiếu đã gửi). */
  onSaveDraft?: () => void;
  /** Tìm ID mã hàng để mở chi tiết; không truyền thì chỉ hiện mã. */
  skuIdOf?: (code: string) => string | undefined;
  /** Đóng hộp và đưa con trỏ tới ô đơn giá còn trống. */
  onFixPrice?: () => void;
}) {
  const t = useT();
  const missing = failure.kind === "missing";
  const unknown = failure.kind === "unknown";
  /** Không xem được giá thì việc nên làm là Lưu nháp, còn lại là quay lại sửa. */
  const draftFirst = missing && !canPrice && Boolean(onSaveDraft) && !unknown;
  return (
    <UiDialog
      open
      className="hn-inbound-misa-fail"
      onClose={busy ? undefined : onBack}
      closeButton={{
        label: t("common.close"),
        onClick: onBack,
        disabled: busy,
      }}
      maxWidth="sm"
      fullWidth
      title={
        missing ? (
          <span className="hn-inbound-misa-fail__head">
            <span className="hn-inbound-misa-fail__icon" aria-hidden="true">
              <UiIcon name="exclamation" />
            </span>
            {t(MISSING_TITLE_KEY[mode], { count: failure.missing.length })}
          </span>
        ) : (
          t(
            mode === "edit"
              ? "inbound.misa.fail.titleEdit"
              : "inbound.misa.fail.title",
          )
        )
      }
      actions={
        <>
          {/* Chưa rõ phiếu đã tạo hay chưa thì không cho lưu nháp: dễ thành hai phiếu. */}
          {onSaveDraft && !unknown ? (
            <ActionButton
              kind="save"
              appearance="tonal"
              className={draftFirst ? undefined : "is-secondary"}
              disabled={busy}
              onClick={onSaveDraft}
            >
              {t("inbound.misa.footer.saveDraft")}
            </ActionButton>
          ) : null}
          <ActionButton
            kind="back"
            appearance="tonal"
            className={missing && !draftFirst ? "is-primary" : undefined}
            disabled={busy}
            onClick={onBack}
          >
            {t("inbound.misa.fail.back")}
          </ActionButton>
          {missing ? null : (
            <ActionButton
              kind="refresh"
              loading={busy}
              disabled={busy}
              onClick={onRetry}
            >
              {t("inbound.misa.fail.retry")}
            </ActionButton>
          )}
        </>
      }
    >
      <Stack spacing={1.5}>
        {missing ? (
          <>
            <div className="hn-inbound-misa-fail__hint">
              {t(
                mode === "edit"
                  ? "inbound.misa.fail.missingHintEdit"
                  : canPrice
                    ? "inbound.misa.fail.missingHintPrice"
                    : "inbound.misa.fail.missingHintNoPrice",
              )}
            </div>
            <ul className="hn-inbound-misa-fail__list">
              {failure.missing.map((row, index) => (
                <MissingItem
                  key={`${row.code}-${row.message}`}
                  row={row}
                  index={index + 1}
                  skuIdOf={skuIdOf}
                  onFixPrice={onFixPrice}
                />
              ))}
            </ul>
          </>
        ) : (
          <UiAlert
            tone="error"
            title={
              failure.kind === "rejected"
                ? t("inbound.misa.fail.rejectedTitle")
                : failure.kind === "unreachable"
                  ? t("inbound.misa.fail.unreachableTitle")
                  : unknown
                    ? t("inbound.misa.fail.unknownTitle")
                    : failure.message
            }
          >
            {failure.misaMessage ? (
              <>
                <div>{t("inbound.misa.fail.misaMessage")}</div>
                <div className="hn-inbound-misa-mono">
                  {failure.misaMessage}
                </div>
              </>
            ) : null}
            {failure.kind === "rejected" ? (
              <div>{t("inbound.misa.fail.rejectedHint")}</div>
            ) : null}
            {failure.kind === "unreachable" ? (
              <div>{t("inbound.misa.fail.unreachableHint")}</div>
            ) : null}
            {unknown ? <div>{t("inbound.misa.fail.unknownHint")}</div> : null}
          </UiAlert>
        )}
        {unknown ? null : (
          <div className="hn-inbound-misa-help">{t(KEEP_KEY[mode])}</div>
        )}
      </Stack>
    </UiDialog>
  );
}

/** "Đã tạo phiếu NK…": MISA đã nhận đề nghị, bước tiếp theo là quét hàng. */
export function InboundMisaCreatedDialog({
  code,
  lineCount,
  quantity,
  onStart,
}: {
  code: string;
  lineCount: number;
  quantity: number;
  onStart: () => void;
}) {
  const t = useT();
  return (
    <UiDialog
      open
      onClose={onStart}
      maxWidth="sm"
      fullWidth
      title={t("inbound.misa.created.title", { code })}
      actions={
        <ActionButton kind="scan" onClick={onStart}>
          {t("inbound.misa.created.start")}
        </ActionButton>
      }
    >
      <Stack spacing={1.5}>
        <UiAlert tone="success" title={t("inbound.misa.created.acceptedTitle")}>
          {t("inbound.misa.created.acceptedBody", {
            lines: lineCount,
            qty: quantity,
          })}
        </UiAlert>
        <UiAlert tone="info" title={t("inbound.misa.created.nextTitle")}>
          {t("inbound.misa.created.nextBody")}
        </UiAlert>
      </Stack>
    </UiDialog>
  );
}
