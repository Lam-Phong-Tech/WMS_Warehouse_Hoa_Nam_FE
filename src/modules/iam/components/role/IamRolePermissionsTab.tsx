import { useEffect, useMemo, useState } from "react";
import {
  permissionGroup,
  permissionLabel,
} from "@/modules/iam/pages/iam-permission-label";
import { changedPermissionIds } from "@/modules/iam/pages/iam-role-matrix";
import { useSyncIamRolePermissions } from "@/modules/iam/hooks/use-iam";
import { getIamRole } from "@/modules/iam/services/iam.service";
import type { IamPermission, IamRole } from "@/modules/iam/types/iam.types";
import { normalizeError } from "@/shared/api/api-error";
import { ActionButton } from "@/shared/components/actions";
import { ApiErrorAlert } from "@/shared/components/feedback/ApiErrorAlert";
import { useLanguageStore } from "@/shared/i18n/language.store";
import { useT } from "@/shared/i18n/useT";
import { UiAlert } from "@/shared/ui";
import {
  grantedIds,
  isSystemRole,
  permissionIdsOf,
  reasonError as checkReason,
} from "./iam-role";
import {
  IamRoleDialog,
  IamRoleReasonField,
  REASON_FIELD_ID,
} from "./IamRoleDialog";
import { IamRolePermissionPicker } from "./IamRolePermissionPicker";

interface Draft {
  savedIds: string[];
  checkedIds: string[];
}

interface Props {
  role: IamRole;
  roles: IamRole[];
  permissions: IamPermission[];
  /** undefined = chưa tải được danh sách nhân viên. */
  memberCount?: number;
  canEdit: boolean;
  canChange: (permission: IamPermission) => boolean;
  /** Bộ quyền đang chọn dở khi tạo vai trò xong mà bước gán quyền lỗi. */
  initialIds?: string[];
  onDirtyChange: (dirty: boolean) => void;
  refetchRoles: () => Promise<unknown>;
}

export function IamRolePermissionsTab({
  role,
  roles,
  permissions,
  memberCount,
  canEdit,
  canChange,
  initialIds,
  onDirtyChange,
  refetchRoles,
}: Props) {
  const t = useT();
  const language = useLanguageStore((state) => state.language);
  const sync = useSyncIamRolePermissions();
  const currentIds = useMemo(
    () => grantedIds(role, permissions),
    [role, permissions],
  );
  const [draft, setDraft] = useState<Draft | undefined>(
    initialIds && { savedIds: currentIds, checkedIds: initialIds },
  );
  const [reviewing, setReviewing] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState("");
  const [saveError, setSaveError] = useState<unknown>();
  const [conflict, setConflict] = useState(false);
  const [latest, setLatest] = useState<IamRole>();
  const [loadingLatest, setLoadingLatest] = useState(false);
  const [saving, setSaving] = useState(false);

  const savedIds = draft?.savedIds ?? currentIds;
  const checkedIds = draft?.checkedIds ?? currentIds;
  const changedIds = changedPermissionIds(savedIds, checkedIds);
  const added = changedIds.filter((id) => checkedIds.includes(id)).length;
  const dirty = changedIds.length > 0;
  // Máy chủ đã có bộ quyền khác với lúc bắt đầu sửa: không ghi đè.
  const stale =
    !saving &&
    (conflict ||
      Boolean(
        draft && changedPermissionIds(draft.savedIds, currentIds).length > 0,
      ));
  const system = isSystemRole(role);
  const readOnly = !canEdit || system;

  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);

  const reset = () => {
    setDraft(undefined);
    setReviewing(false);
    setReason("");
    setReasonError("");
    setSaveError(undefined);
    setConflict(false);
    setLatest(undefined);
  };
  const findPermission = (id: string) =>
    permissions.find((permission) => permission.permission_id === id) ??
    role.permissions?.find((permission) => permission.permission_id === id);

  const save = async () => {
    if (!dirty || stale || saving) return;
    const message = changedIds.every((id) => {
      const permission = findPermission(id);
      return permission && canChange(permission);
    })
      ? checkReason(reason, t)
      : t("iam.roleUi.cannotChange");
    setReasonError(message);
    if (message) {
      document.getElementById(REASON_FIELD_ID)?.focus();
      return;
    }
    setSaving(true);
    try {
      await sync.mutateAsync({
        roleId: role.role_id,
        permissionIds: [...new Set(checkedIds)].sort(),
        reason: reason.trim(),
      });
      await refetchRoles();
      reset();
    } catch (error) {
      setSaveError(error);
      if ([409, 412, 428].includes(normalizeError(error).status ?? 0))
        setConflict(true);
    } finally {
      setSaving(false);
    }
  };
  const loadLatest = async () => {
    setLoadingLatest(true);
    try {
      setLatest(await getIamRole(role.role_id));
    } catch (error) {
      setSaveError(error);
    } finally {
      setLoadingLatest(false);
    }
  };
  const adoptLatest = async () => {
    await refetchRoles();
    reset();
  };

  const affected =
    memberCount === undefined
      ? t("iam.roleUi.changeSummary", {
          added,
          removed: changedIds.length - added,
        })
      : t("iam.roleUi.changeSummaryMembers", {
          added,
          removed: changedIds.length - added,
          count: memberCount,
        });
  const latestIds = permissionIdsOf(latest);

  return (
    <>
      {system ? (
        <UiAlert tone="info">{t("iam.roleUi.systemNote")}</UiAlert>
      ) : null}
      {stale && !reviewing ? (
        <UiAlert tone="warning" title={t("iam.roleUi.conflictTitle")}>
          {t("iam.roleUi.conflictBody")}
        </UiAlert>
      ) : null}
      <IamRolePermissionPicker
        permissions={permissions}
        sources={roles.filter((item) => item.role_id !== role.role_id)}
        savedIds={savedIds}
        checkedIds={checkedIds}
        readOnly={readOnly}
        locked={stale || saving}
        canChange={canChange}
        onChange={(next) => setDraft({ savedIds, checkedIds: next })}
        footer={
          dirty ? (
            <div className="hn-iam-role-savebar" role="status">
              <p>
                <strong>
                  {t("iam.roleUi.changes", { count: changedIds.length })}
                </strong>
                <small>{affected}</small>
              </p>
              <ActionButton kind="cancel" disabled={saving} onClick={reset}>
                {t("iam.roleUi.reset")}
              </ActionButton>
              <ActionButton
                kind="save"
                className="hn-iam-primary"
                disabled={saving}
                onClick={() => setReviewing(true)}
              >
                {t("iam.roleUi.review")}
              </ActionButton>
            </div>
          ) : null
        }
      />
      {reviewing && dirty ? (
        <IamRoleDialog
          title={t("iam.roleUi.reviewTitle")}
          cancelLabel={t("iam.roleUi.backEdit")}
          busy={saving}
          focusId={REASON_FIELD_ID}
          onClose={() => setReviewing(false)}
          action={
            latest ? (
              <ActionButton
                kind="refresh"
                className="hn-iam-primary"
                onClick={() => void adoptLatest()}
              >
                {t("iam.roleUi.useLatest")}
              </ActionButton>
            ) : (
              <ActionButton
                kind="save"
                className="hn-iam-primary"
                loading={saving}
                disabled={stale}
                onClick={() => void save()}
              >
                {t("iam.roleUi.confirmSave")}
              </ActionButton>
            )
          }
        >
          <p>
            <strong>{role.role_name}</strong>
            {": "}
            {affected}
          </p>
          {stale ? (
            <UiAlert tone="warning" title={t("iam.roleUi.conflictTitle")}>
              <p>{t("iam.roleUi.conflictBody")}</p>
              {latest ? null : (
                <ActionButton
                  kind="refresh"
                  loading={loadingLatest}
                  onClick={() => void loadLatest()}
                >
                  {t("iam.roleUi.loadLatest")}
                </ActionButton>
              )}
            </UiAlert>
          ) : null}
          {saveError ? <ApiErrorAlert error={saveError} /> : null}
          <ul className="hn-iam-role-options" data-list="changes">
            {changedIds.map((id) => {
              const permission = findPermission(id);
              const isAdded = checkedIds.includes(id);
              return (
                <li key={id}>
                  <span>
                    <strong>
                      {permission
                        ? permissionLabel(permission, t, language)
                        : t("iam.role.fallbackModule")}
                    </strong>
                    <small>
                      {latest
                        ? t(
                            latestIds.includes(id)
                              ? "iam.roleUi.latestGranted"
                              : "iam.roleUi.latestMissing",
                          )
                        : permission && permissionGroup(permission, t)}
                    </small>
                  </span>
                  <em data-change={isAdded ? "add" : "remove"}>
                    {t(isAdded ? "iam.roleUi.added" : "iam.roleUi.removed")}
                  </em>
                </li>
              );
            })}
          </ul>
          <IamRoleReasonField
            value={reason}
            error={reasonError}
            placeholder={t("iam.roleUi.reasonPermissions")}
            disabled={saving || stale}
            onChange={(value) => {
              setReason(value);
              setReasonError("");
            }}
          />
        </IamRoleDialog>
      ) : null}
    </>
  );
}
