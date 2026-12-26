import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useUpdateIamRole } from "@/modules/iam/hooks/use-iam";
import type { IamRole } from "@/modules/iam/types/iam.types";
import { resolveFormErrors } from "@/shared/api/api-error";
import { ActionButton } from "@/shared/components/actions";
import { useT } from "@/shared/i18n/useT";
import {
  isSystemRole,
  ROLE_TEXT_FIELDS,
  toRoleForm,
  toRolePayload,
  validateRoleForm,
  type IamRoleForm,
  type IamRoleFormErrors,
  focusFirstRoleError,
} from "./iam-role";
import { IamRoleInfoFields } from "./IamRoleInfoFields";

interface Props {
  role: IamRole;
  roles: IamRole[];
  memberCount?: number;
  canManage: boolean;
  deleting: boolean;
  onDelete: () => void;
  onDirtyChange: (dirty: boolean) => void;
  refetchRoles: () => Promise<unknown>;
}

export function IamRoleInfoTab({
  role,
  roles,
  memberCount,
  canManage,
  deleting,
  onDelete,
  onDirtyChange,
  refetchRoles,
}: Props) {
  const t = useT();
  const update = useUpdateIamRole();
  const [patch, setPatch] = useState<Partial<IamRoleForm>>({});
  const [errors, setErrors] = useState<IamRoleFormErrors>({});
  const [saving, setSaving] = useState(false);
  const saved = toRoleForm(role);
  const form = { ...saved, ...patch };
  const dirty = (Object.keys(saved) as (keyof IamRoleForm)[]).some(
    (key) => form[key] !== saved[key],
  );
  const system = isSystemRole(role);
  const editable = canManage && !system;

  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);

  const systemNote = system ? t("iam.roleUi.systemInfoNote") : "";
  useEffect(() => {
    if (!systemNote) return;
    // Thay thông báo lúc mở vai trò, không để hai câu gần giống nhau chồng lên.
    toast.dismiss("iam-role-system");
    toast.info(systemNote, { id: "iam-role-system-info" });
  }, [systemNote]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!editable || !dirty || saving) return;
    const invalid = validateRoleForm(
      form,
      roles.filter((item) => item.role_id !== role.role_id),
      t,
    );
    setErrors(invalid);
    if (Object.keys(invalid).length) {
      focusFirstRoleError(invalid);
      return;
    }
    setSaving(true);
    try {
      await update.mutateAsync({
        roleId: role.role_id,
        payload: toRolePayload(form),
      });
      await refetchRoles();
      setPatch({});
    } catch (error) {
      setErrors(resolveFormErrors(error, ROLE_TEXT_FIELDS).fieldErrors);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      className="hn-inbound-list-card hn-iam-role-info"
      aria-label={t("iam.roleUi.roleInfo")}
      noValidate
      onSubmit={(event) => void submit(event)}
    >
      <IamRoleInfoFields
        form={form}
        errors={errors}
        disabled={!editable || saving}
        onChange={(next) => {
          setPatch((current) => ({ ...current, ...next }));
          setErrors((current) => {
            const rest = { ...current };
            if ("role_name" in next) delete rest.role_name;
            if ("role_code" in next) delete rest.role_code;
            return rest;
          });
        }}
      />
      {editable ? (
        <>
          <div className="hn-iam-role-actions">
            <ActionButton
              kind="cancel"
              disabled={!dirty || saving}
              onClick={() => {
                setPatch({});
                setErrors({});
              }}
            >
              {t("iam.roleUi.reset")}
            </ActionButton>
            <ActionButton
              kind="save"
              className="hn-iam-primary"
              type="submit"
              loading={saving}
              disabled={!dirty}
            >
              {t("iam.roleUi.saveInfo")}
            </ActionButton>
          </div>
          <div className="hn-iam-role-zone">
            <p>
              <strong>{t("iam.roleUi.deleteRole")}</strong>
              <small>
                {memberCount
                  ? t("iam.roleUi.deleteBlocked", { count: memberCount })
                  : t("iam.roleUi.deleteHint")}
              </small>
            </p>
            <ActionButton
              kind="delete"
              disabled={Boolean(memberCount) || saving || deleting}
              onClick={onDelete}
            >
              {t("iam.roleUi.deleteRole")}
            </ActionButton>
          </div>
        </>
      ) : null}
    </form>
  );
}
