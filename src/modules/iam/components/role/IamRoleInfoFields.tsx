import { useT } from "@/shared/i18n/useT";
import { MenuItem, UiTextField } from "@/shared/ui";
import type {
  IamRoleScopeType,
  IamRoleStatus,
} from "@/modules/iam/types/iam.types";
import {
  ROLE_TEXT_LIMITS,
  SCOPE_LABEL_KEYS,
  STATUS_LABEL_KEYS,
  roleFieldId,
  type IamRoleForm,
  type IamRoleFormErrors,
} from "./iam-role";

const MENU_PROPS = {
  slotProps: { paper: { className: "hn-iam-menu" } },
};

/** Bốn ô thông tin vai trò, dùng chung cho trang tạo và thẻ Thông tin vai trò. */
export function IamRoleInfoFields({
  form,
  errors,
  disabled,
  codeHint,
  onChange,
}: {
  form: IamRoleForm;
  errors: IamRoleFormErrors;
  disabled: boolean;
  codeHint?: string;
  onChange: (patch: Partial<IamRoleForm>) => void;
}) {
  const t = useT();
  return (
    <div className="hn-iam-role-fields hn-iam-label-above">
      <UiTextField
        id={roleFieldId("role_name")}
        required
        fullWidth
        autoComplete="off"
        label={t("iam.role.fieldName")}
        placeholder={t("iam.role.namePlaceholder")}
        value={form.role_name}
        disabled={disabled}
        onChange={(event) => onChange({ role_name: event.target.value })}
        error={Boolean(errors.role_name)}
        helperText={errors.role_name}
        slotProps={{
          inputLabel: { shrink: true },
          htmlInput: { maxLength: ROLE_TEXT_LIMITS.role_name },
        }}
      />
      <UiTextField
        id={roleFieldId("role_code")}
        required
        fullWidth
        autoComplete="off"
        label={t("iam.role.fieldCode")}
        placeholder={t("iam.role.codePlaceholder")}
        value={form.role_code}
        disabled={disabled}
        onChange={(event) => onChange({ role_code: event.target.value })}
        error={Boolean(errors.role_code)}
        helperText={errors.role_code || codeHint}
        slotProps={{
          inputLabel: { shrink: true },
          htmlInput: { maxLength: ROLE_TEXT_LIMITS.role_code },
        }}
      />
      <UiTextField
        id={roleFieldId("scope_type")}
        select
        fullWidth
        label={t("iam.roleUi.fieldScope")}
        value={form.scope_type}
        disabled={disabled}
        onChange={(event) =>
          onChange({ scope_type: event.target.value as IamRoleScopeType })
        }
        slotProps={{
          inputLabel: { shrink: true },
          select: { MenuProps: MENU_PROPS },
        }}
      >
        {Object.entries(SCOPE_LABEL_KEYS).map(([value, label]) => (
          <MenuItem key={value} value={value}>
            {t(label)}
          </MenuItem>
        ))}
      </UiTextField>
      <UiTextField
        id={roleFieldId("status")}
        select
        fullWidth
        label={t("iam.role.fieldStatus")}
        value={form.status}
        disabled={disabled}
        onChange={(event) =>
          onChange({ status: event.target.value as IamRoleStatus })
        }
        slotProps={{
          inputLabel: { shrink: true },
          select: { MenuProps: MENU_PROPS },
        }}
      >
        {Object.entries(STATUS_LABEL_KEYS).map(([value, label]) => (
          <MenuItem key={value} value={value}>
            {t(label)}
          </MenuItem>
        ))}
      </UiTextField>
    </div>
  );
}
