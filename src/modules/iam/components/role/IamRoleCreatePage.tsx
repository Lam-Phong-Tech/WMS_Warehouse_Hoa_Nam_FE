import { useEffect, useRef, useState } from "react";
import { useCreateIamRole } from "@/modules/iam/hooks/use-iam";
import type { IamPermission, IamRole } from "@/modules/iam/types/iam.types";
import { resolveFormErrors } from "@/shared/api/api-error";
import { ActionButton } from "@/shared/components/actions";
import { useFitPageToViewport } from "@/shared/hooks/useFitPageToViewport";
import { useT } from "@/shared/i18n/useT";
import { UiAlert, UiIcon } from "@/shared/ui";
import {
  copiedPermissionIds,
  countGranted,
  focusFirstRoleError,
  ROLE_TEXT_FIELDS,
  roleCodeFromName,
  toRolePayload,
  validateRoleForm,
  type IamRoleForm,
  type IamRoleFormErrors,
} from "./iam-role";
import { IamRoleBackLink } from "./IamRoleBackLink";
import { IamRoleInfoFields } from "./IamRoleInfoFields";
import { IamRolePermissionPicker } from "./IamRolePermissionPicker";

interface Props {
  roles: IamRole[];
  permissions: IamPermission[];
  /** Tạo bằng cách sao chép vai trò có sẵn. */
  source?: IamRole;
  canChange: (permission: IamPermission) => boolean;
  onBack: () => void;
  onDirtyChange: (dirty: boolean) => void;
  /** `unsavedIds` có khi vai trò đã tạo nhưng bước gán quyền bị lỗi. */
  onCreated: (role: IamRole, unsavedIds?: string[]) => void;
}

export function IamRoleCreatePage({
  roles,
  permissions,
  source,
  canChange,
  onBack,
  onDirtyChange,
  onCreated,
}: Props) {
  const t = useT();
  const create = useCreateIamRole();
  const pageRef = useRef<HTMLDivElement>(null);
  useFitPageToViewport(pageRef);
  const [initialIds] = useState(() =>
    source ? copiedPermissionIds(source, [], permissions, canChange) : [],
  );
  const [form, setForm] = useState<IamRoleForm>(() => ({
    role_name: "",
    role_code: "",
    scope_type: source?.scope_type ?? "FUNCTION",
    status: "ACTIVE",
  }));
  const [ownCode, setOwnCode] = useState(false);
  const [errors, setErrors] = useState<IamRoleFormErrors>({});
  const [message, setMessage] = useState("");
  const [checkedIds, setCheckedIds] = useState(initialIds);
  const dirty =
    Boolean(form.role_name || form.role_code) ||
    checkedIds.join() !== initialIds.join();
  const saving = create.isPending;

  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);

  const change = (patch: Partial<IamRoleForm>) => {
    const next = { ...patch };
    if ("role_code" in patch) setOwnCode(Boolean(patch.role_code));
    else if (patch.role_name !== undefined && !ownCode)
      next.role_code = roleCodeFromName(patch.role_name);
    setForm((current) => ({ ...current, ...next }));
    setErrors((current) => {
      const rest = { ...current };
      if ("role_name" in next) delete rest.role_name;
      if ("role_code" in next) delete rest.role_code;
      return rest;
    });
  };

  const submit = async () => {
    if (saving) return;
    const invalid = validateRoleForm(form, roles, t);
    setErrors(invalid);
    setMessage("");
    if (Object.keys(invalid).length) {
      focusFirstRoleError(invalid);
      return;
    }
    try {
      const { role, permissionsError } = await create.mutateAsync({
        payload: toRolePayload(form),
        permissionIds: checkedIds,
        reason: t("iam.roleUi.createReason"),
      });
      onCreated(role, permissionsError ? checkedIds : undefined);
    } catch (error) {
      const resolved = resolveFormErrors(error, ROLE_TEXT_FIELDS);
      setErrors(resolved.fieldErrors);
      setMessage(resolved.message ?? "");
    }
  };

  return (
    <div
      ref={pageRef}
      className="hn-mvp-source-screen hn-inbound-list hn-directory-list hn-iam-roles hn-iam-role-page"
    >
      <header className="hn-iam-role-header">
        <IamRoleBackLink onClick={onBack} />
        <h1>{t("iam.roleUi.create")}</h1>
        {source ? (
          <p>{t("iam.roleUi.copiedFrom", { name: source.role_name })}</p>
        ) : null}
      </header>
      {message ? <UiAlert tone="error">{message}</UiAlert> : null}
      <section
        className="hn-iam-role-create-info"
        aria-label={t("iam.roleUi.roleInfo")}
      >
        <IamRoleInfoFields
          form={form}
          errors={errors}
          disabled={saving}
          codeHint={t("iam.roleUi.codeHint")}
          onChange={change}
        />
      </section>
      <IamRolePermissionPicker
        permissions={permissions}
        sources={roles}
        checkedIds={checkedIds}
        readOnly={false}
        locked={saving}
        canChange={canChange}
        onChange={setCheckedIds}
        footer={
          <div className="hn-iam-role-actions">
            <p role="status">
              {t("iam.roleUi.selectedCount", {
                checked: countGranted(checkedIds, permissions),
                total: permissions.length,
              })}
            </p>
            <ActionButton kind="cancel" disabled={saving} onClick={onBack}>
              {t("iam.role.cancel")}
            </ActionButton>
            <ActionButton
              kind="create"
              icon={<UiIcon name="plus" />}
              className="hn-iam-primary"
              loading={saving}
              onClick={() => void submit()}
            >
              {t("iam.roleUi.create")}
            </ActionButton>
          </div>
        }
      />
    </div>
  );
}
