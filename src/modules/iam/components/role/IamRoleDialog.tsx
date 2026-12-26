import type { ReactNode } from "react";
import { ActionButton } from "@/shared/components/actions";
import { useT } from "@/shared/i18n/useT";
import { UiDialog, UiTextField } from "@/shared/ui";
import { guardBackdropClose } from "@/shared/utils/dialogGuard";
import { REASON_MAX } from "./iam-role";

export const REASON_FIELD_ID = "iam-role-reason";

/** Khung chung cho các hộp thoại của trang Vai trò & quyền. */
export function IamRoleDialog({
  title,
  cancelLabel,
  busy,
  focusId,
  action,
  onClose,
  children,
}: {
  title: string;
  cancelLabel?: string;
  busy: boolean;
  /** Ô nhận con trỏ khi hộp thoại mở xong. */
  focusId: string;
  action: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  const t = useT();
  const close = () => {
    if (!busy) onClose();
  };
  return (
    <UiDialog
      open
      contentReady
      className="hn-iam-dialog hn-iam-label-above hn-iam-role-dialog"
      onClose={guardBackdropClose(close)}
      maxWidth={false}
      slotProps={{
        transition: {
          onEntered: () => document.getElementById(focusId)?.focus(),
        },
      }}
      title={title}
      closeButton={{
        label: t("common.close"),
        onClick: close,
        disabled: busy,
      }}
      actions={
        <>
          <ActionButton kind="cancel" disabled={busy} onClick={close}>
            {cancelLabel ?? t("iam.role.cancel")}
          </ActionButton>
          {action}
        </>
      }
    >
      <div className="hn-iam-role-dialog-body">{children}</div>
    </UiDialog>
  );
}

export function IamRoleReasonField({
  value,
  error,
  placeholder,
  disabled,
  onChange,
}: {
  value: string;
  error: string;
  placeholder: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const t = useT();
  return (
    <UiTextField
      id={REASON_FIELD_ID}
      required
      fullWidth
      multiline
      minRows={2}
      label={t("iam.roleUi.reason")}
      placeholder={placeholder}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
      error={Boolean(error)}
      helperText={error}
      slotProps={{
        inputLabel: { shrink: true },
        htmlInput: { maxLength: REASON_MAX },
      }}
    />
  );
}
