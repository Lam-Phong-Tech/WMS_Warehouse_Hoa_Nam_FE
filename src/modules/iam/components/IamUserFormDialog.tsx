import { useEffect, useRef, useState, type FormEvent } from "react";
import { IamDateField } from "@/modules/iam/components/IamDateField";
import {
  ACCOUNT_EMAIL_MAX_LENGTH,
  DISPLAY_NAME_MAX_LENGTH,
  REASON_MAX_LENGTH,
  STATUS_OPTIONS,
  userFieldId,
  type UserFormField,
  type UserFormState,
} from "@/modules/iam/components/iam-user-form";
import type { IamUserStatus } from "@/modules/iam/types/iam.types";
import { NEW_PASSWORD_MAX_LENGTH } from "@/modules/auth/schemas/change-password.schema";
import { ActionButton } from "@/shared/components/actions";
import { useT } from "@/shared/i18n/useT";
import {
  MenuItem,
  UiAlert,
  UiAutocomplete,
  UiDialog,
  UiIcon,
  UiIconButton,
  UiTextField,
  type UiAutocompleteOption,
} from "@/shared/ui";
import { guardBackdropClose } from "@/shared/utils/dialogGuard";
import "./iam-label-above.css";
import "./iam-user-form.css";

const FORM_ID = "iam-user-form";
/** Nhãn đứng yên phía trên ô, nên chữ gợi ý trong ô luôn hiện. */
const LABEL_ABOVE = { inputLabel: { shrink: true } } as const;

export interface IamUserFormDialogProps {
  open: boolean;
  editing: boolean;
  /** Đang sửa chính tài khoản của mình: không được tự đổi vai trò, phạm vi. */
  editingSelf: boolean;
  saving: boolean;
  form: UserFormState;
  errors: Partial<Record<string, string>>;
  /** Lỗi không thuộc ô nào. */
  message: string;
  departments: UiAutocompleteOption[];
  departmentsLoading: boolean;
  roles: UiAutocompleteOption[];
  warehouses: UiAutocompleteOption[];
  dateBounds: { min: string; max: string };
  /** Ô lỗi cần đưa con trỏ tới; mỗi lần báo lỗi là một object mới. */
  invalid: { field: UserFormField } | null;
  onChange: <K extends keyof UserFormState>(
    key: K,
    value: UserFormState[K],
  ) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
}

/** Ô mật khẩu có nút hiện/ẩn; đóng form là ẩn lại. */
function PasswordField({
  editing,
  saving,
  value,
  error,
  onChange,
}: {
  editing: boolean;
  saving: boolean;
  value: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  const t = useT();
  const [revealed, setRevealed] = useState(false);
  const revealLabel = t(
    revealed ? "auth.personal.hidePassword" : "auth.personal.showPassword",
  );
  return (
    <UiTextField
      id={userFieldId("password")}
      label={
        editing
          ? t("iam.user.fieldPasswordReset")
          : t("iam.user.fieldPasswordNew")
      }
      required={!editing}
      type={revealed ? "text" : "password"}
      fullWidth
      value={value}
      onChange={(event) => onChange(event.target.value)}
      autoComplete="new-password"
      placeholder={editing ? t("iam.user.passwordKeepHint") : undefined}
      disabled={saving}
      error={Boolean(error)}
      helperText={error || t("iam.user.passwordRuleHint")}
      slotProps={{
        ...LABEL_ABOVE,
        htmlInput: { maxLength: NEW_PASSWORD_MAX_LENGTH },
        input: {
          endAdornment: (
            <UiIconButton
              aria-label={revealLabel}
              title={revealLabel}
              disabled={saving}
              onClick={() => setRevealed((current) => !current)}
            >
              <UiIcon name={revealed ? "eye-crossed" : "eye"} size="sm" />
            </UiIconButton>
          ),
        },
      }}
    />
  );
}

/** Thêm/sửa nhân viên: tài khoản bên trái, vai trò và phạm vi bên phải. */
export function IamUserFormDialog({
  open,
  editing,
  editingSelf,
  saving,
  form,
  errors,
  message,
  departments,
  departmentsLoading,
  roles,
  warehouses,
  dateBounds,
  invalid,
  onChange,
  onSubmit,
  onClose,
}: IamUserFormDialogProps) {
  const t = useT();
  const messageRef = useRef<HTMLDivElement>(null);
  const roleLocked = saving || editingSelf;

  useEffect(() => {
    // Ô nhập bị khóa trong lúc lưu nên phải chờ mở lại mới nhận được con trỏ.
    if (!open || saving || !invalid) return;
    document.getElementById(userFieldId(invalid.field))?.focus();
  }, [open, saving, invalid]);

  useEffect(() => {
    if (message) messageRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [message]);

  return (
    <UiDialog
      className="hn-iam-dialog hn-iam-label-above hn-iam-user-form"
      open={open}
      onClose={guardBackdropClose(onClose)}
      maxWidth={false}
      slotProps={{
        transition: {
          // Lúc mới dựng hộp thoại còn ẩn nên autoFocus không ăn.
          onEntered: () =>
            document.getElementById(userFieldId("displayName"))?.focus(),
        },
      }}
      contentReady
      title={editing ? t("iam.user.dialogEdit") : t("iam.user.dialogCreate")}
      closeButton={{
        label: t("common.close"),
        onClick: onClose,
        disabled: saving,
      }}
      actions={
        <>
          <span className="hn-iam-user-form-note">
            <b aria-hidden="true">*</b> {t("iam.user.requiredNote")}
          </span>
          <ActionButton kind="cancel" onClick={onClose} disabled={saving}>
            {t("iam.user.cancel")}
          </ActionButton>
          <ActionButton
            kind="save"
            className="hn-iam-primary"
            disabled={saving}
            type="submit"
            form={FORM_ID}
          >
            {saving ? t("iam.user.saving") : t("iam.user.submit")}
          </ActionButton>
        </>
      }
    >
      <form id={FORM_ID} onSubmit={onSubmit} noValidate>
        {message ? (
          <div ref={messageRef} className="hn-iam-user-form-message">
            <UiAlert tone="error">{message}</UiAlert>
          </div>
        ) : null}
        <div className="hn-iam-user-form-columns">
          <section aria-labelledby="iam-user-form-account">
            <h3 id="iam-user-form-account">
              <UiIcon name="user" size="sm" />
              {t("iam.user.sectionAccount")}
            </h3>
            <UiTextField
              id={userFieldId("displayName")}
              label={t("iam.user.fieldDisplayName")}
              required
              fullWidth
              value={form.displayName}
              onChange={(event) => onChange("displayName", event.target.value)}
              autoComplete="off"
              disabled={saving}
              error={Boolean(errors.displayName)}
              helperText={errors.displayName}
              slotProps={{
                ...LABEL_ABOVE,
                htmlInput: { maxLength: DISPLAY_NAME_MAX_LENGTH },
              }}
            />
            <UiTextField
              id={userFieldId("email")}
              label={t("iam.user.fieldLoginEmail")}
              type="email"
              required
              fullWidth
              value={form.email}
              onChange={(event) => onChange("email", event.target.value)}
              autoComplete="off"
              disabled={saving}
              error={Boolean(errors.email)}
              helperText={errors.email}
              slotProps={{
                ...LABEL_ABOVE,
                htmlInput: { maxLength: ACCOUNT_EMAIL_MAX_LENGTH },
              }}
            />
            <PasswordField
              editing={editing}
              saving={saving}
              value={form.password}
              error={errors.password}
              onChange={(value) => onChange("password", value)}
            />
            <div className="hn-iam-user-form-pair">
              <UiTextField
                id={userFieldId("phone")}
                label={t("iam.user.fieldPhone")}
                fullWidth
                value={form.phone}
                onChange={(event) =>
                  onChange(
                    "phone",
                    event.target.value.replace(/\D/g, "").slice(0, 10),
                  )
                }
                placeholder={t("iam.user.phonePlaceholder")}
                autoComplete="off"
                disabled={saving}
                error={Boolean(errors.phone)}
                helperText={errors.phone}
                slotProps={{
                  ...LABEL_ABOVE,
                  htmlInput: { inputMode: "numeric", maxLength: 10 },
                }}
              />
              <UiTextField
                id="iam-status"
                select
                label={t("iam.user.colStatus")}
                required
                fullWidth
                value={form.status}
                onChange={(event) =>
                  onChange("status", event.target.value as IamUserStatus)
                }
                disabled={saving}
                slotProps={{
                  ...LABEL_ABOVE,
                  select: {
                    MenuProps: {
                      slotProps: { paper: { className: "hn-iam-menu" } },
                    },
                  },
                }}
              >
                {STATUS_OPTIONS.map((status) => (
                  <MenuItem key={status.value} value={status.value}>
                    {status.label}
                  </MenuItem>
                ))}
              </UiTextField>
            </div>
            <UiAutocomplete
              id="iam-department"
              shrinkLabel
              menuClassName="hn-iam-menu"
              data-testid="iam-department"
              label={t("iam.user.colDepartment")}
              value={form.departmentId || null}
              onChange={(next) =>
                onChange("departmentId", next == null ? "" : String(next))
              }
              disabled={saving || departmentsLoading}
              placeholder={t("iam.user.noDepartment")}
              options={departments}
            />
          </section>

          <section aria-labelledby="iam-user-form-access">
            <h3 id="iam-user-form-access">
              <UiIcon name="shield-check" size="sm" />
              {t("iam.user.sectionPermissions")}
            </h3>
            <UiAutocomplete
              id={userFieldId("roleId")}
              shrinkLabel
              menuClassName="hn-iam-menu"
              data-testid="iam-role"
              label={t("iam.user.fieldMainRole")}
              required
              value={form.roleId || null}
              onChange={(next) =>
                onChange("roleId", next == null ? "" : String(next))
              }
              disabled={roleLocked || roles.length === 0}
              error={Boolean(errors.roleId)}
              helperText={
                errors.roleId ||
                (editingSelf ? t("iam.user.noSelfRoleChange") : undefined)
              }
              placeholder={t("iam.user.pickRole")}
              options={roles}
            />
            <UiAutocomplete
              id="iam-extra-roles"
              shrinkLabel
              menuClassName="hn-iam-menu"
              data-testid="iam-extra-roles"
              multiple
              label={t("iam.user.fieldExtraRoles")}
              value={form.additionalRoleIds}
              onChange={(next) =>
                onChange("additionalRoleIds", next.map(String))
              }
              disabled={roleLocked || roles.length === 0}
              placeholder={
                form.additionalRoleIds.length === 0
                  ? t("iam.user.noExtraRoles")
                  : undefined
              }
              options={roles.filter((role) => role.value !== form.roleId)}
            />
            {/*
              Không đánh dấu bắt buộc: scopeRef rỗng = "Toàn hệ thống" là lựa
              chọn THẬT (BE roles.*.scope_ref nullable), phải chọn lại được.
            */}
            <UiAutocomplete
              id="iam-scope"
              shrinkLabel
              menuClassName="hn-iam-menu"
              data-testid="iam-scope"
              label={t("iam.user.fieldDataScope")}
              value={form.scopeRef}
              onChange={(next) =>
                onChange("scopeRef", next == null ? "" : String(next))
              }
              disabled={roleLocked}
              options={[
                { value: "", label: t("iam.user.scopeAllSystem") },
                ...warehouses,
              ]}
            />
            <div className="hn-iam-user-form-pair">
              <IamDateField
                id={userFieldId("effectiveFrom")}
                label={t("iam.user.fieldValidFrom")}
                value={form.effectiveFrom}
                onChange={(value) => onChange("effectiveFrom", value)}
                disabled={roleLocked}
                error={Boolean(errors.effectiveFrom)}
                helperText={errors.effectiveFrom}
                min={dateBounds.min}
                max={dateBounds.max}
              />
              <IamDateField
                id={userFieldId("effectiveTo")}
                label={t("iam.user.fieldValidTo")}
                placeholder={t("iam.user.noEndDate")}
                value={form.effectiveTo}
                onChange={(value) => onChange("effectiveTo", value)}
                disabled={roleLocked}
                error={Boolean(errors.effectiveTo)}
                helperText={errors.effectiveTo}
                min={
                  form.effectiveFrom > dateBounds.min
                    ? form.effectiveFrom
                    : dateBounds.min
                }
                max={dateBounds.max}
              />
            </div>
            <UiTextField
              id={userFieldId("reason")}
              label={t("iam.user.fieldUpdateReason")}
              required
              fullWidth
              value={form.reason}
              onChange={(event) => onChange("reason", event.target.value)}
              placeholder={
                editing
                  ? t("iam.user.updateReasonPlaceholder")
                  : t("iam.user.createReasonPlaceholder")
              }
              autoComplete="off"
              disabled={saving}
              error={Boolean(errors.reason)}
              helperText={errors.reason || t("iam.user.updateReasonHint")}
              slotProps={{
                ...LABEL_ABOVE,
                htmlInput: { maxLength: REASON_MAX_LENGTH },
              }}
            />
          </section>
        </div>
      </form>
    </UiDialog>
  );
}
