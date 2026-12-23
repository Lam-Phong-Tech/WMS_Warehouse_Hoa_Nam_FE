import { Stack, UiAlert, UiDialog } from "@/shared/ui";
import { ActionButton } from "@/shared/components/actions";
import { useT } from "@/shared/i18n/useT";
import "@/modules/inbound/pages/inbound-scan-drawer.css";
import type { InboundMisaFailure } from "@/modules/inbound/services/inboundMisaService";

/** create: chưa có phiếu · draft: phiếu vẫn là nháp · edit: phiếu đã gửi, sửa không lưu. */
export type InboundMisaFailMode = "create" | "draft" | "edit";

const KEEP_KEY = {
  create: "inbound.misa.fail.keepCreate",
  draft: "inbound.misa.fail.keepDraft",
  edit: "inbound.misa.fail.keepEdit",
} as const;

/** "Chưa tạo được phiếu nhập": MISA chưa nhận đề nghị nên phiếu chưa được tạo. */
export function InboundMisaFailDialog({
  failure,
  mode,
  canPrice,
  busy,
  onBack,
  onRetry,
  onSaveDraft,
}: {
  failure: InboundMisaFailure;
  mode: InboundMisaFailMode;
  canPrice: boolean;
  busy?: boolean;
  onBack: () => void;
  onRetry: () => void;
  /** Không truyền khi phiếu đã có sẵn (nháp đã lưu / phiếu đã gửi). */
  onSaveDraft?: () => void;
}) {
  const t = useT();
  const missing = failure.kind === "missing";
  const unknown = failure.kind === "unknown";
  return (
    <UiDialog
      open
      onClose={busy ? undefined : onBack}
      closeButton={{
        label: t("common.close"),
        onClick: onBack,
        disabled: busy,
      }}
      maxWidth="sm"
      fullWidth
      title={t(
        mode === "edit"
          ? "inbound.misa.fail.titleEdit"
          : "inbound.misa.fail.title",
      )}
      actions={
        <>
          {/* Chưa rõ phiếu đã tạo hay chưa thì không cho lưu nháp: dễ thành hai phiếu. */}
          {onSaveDraft && !unknown ? (
            <ActionButton
              kind="save"
              appearance="tonal"
              disabled={busy}
              onClick={onSaveDraft}
            >
              {t("inbound.misa.footer.saveDraft")}
            </ActionButton>
          ) : null}
          <ActionButton
            kind="back"
            appearance={missing ? undefined : "tonal"}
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
        <UiAlert
          tone="error"
          title={
            missing
              ? t("inbound.misa.fail.missingTitle")
              : failure.kind === "rejected"
                ? t("inbound.misa.fail.rejectedTitle")
                : failure.kind === "unreachable"
                  ? t("inbound.misa.fail.unreachableTitle")
                  : unknown
                    ? t("inbound.misa.fail.unknownTitle")
                    : failure.message
          }
        >
          {missing ? (
            <>
              {failure.missing.map((row) => (
                <div key={`${row.code}-${row.message}`}>{row.message}</div>
              ))}
              <div>
                {t(
                  canPrice
                    ? "inbound.misa.fail.missingHintPrice"
                    : "inbound.misa.fail.missingHintNoPrice",
                )}
              </div>
            </>
          ) : null}
          {failure.misaMessage ? (
            <>
              <div>{t("inbound.misa.fail.misaMessage")}</div>
              <div className="hn-inbound-misa-mono">{failure.misaMessage}</div>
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
