import type { ReactNode } from "react";
import { IamUserAvatar } from "@/modules/iam/components/IamUserAvatar";
import { IamUserPermissionList } from "@/modules/iam/components/IamUserPermissionList";
import {
  IamUserWarehouseAccessPanel,
  type IamWarehouseOption,
} from "@/modules/iam/components/IamUserWarehouseAccessPanel";
import type { EffectivePermission } from "@/modules/iam/pages/iam-user-permissions";
import type { IamUser, IamUserStatus } from "@/modules/iam/types/iam.types";
import { ActionButton, ActionIconButton } from "@/shared/components/actions";
import {
  IAM_USER_STATUS_LABELS,
  businessLabel,
} from "@/shared/constants/business-labels";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { useT } from "@/shared/i18n/useT";
import {
  UiAlert,
  UiDrawer,
  UiIcon,
  UiStatusBadge,
  UiTabs,
  type UiStatusTone,
} from "@/shared/ui";
import "./iam-label-above.css";
import "./iam-user-detail.css";

export type IamUserDetailTab = "roles" | "permissions" | "warehouses";

export interface IamUserDetailRole {
  id: string;
  name: string;
  scope: string;
  term: string;
  /** false = chưa tới hạn, hết hạn hoặc vai trò đã ngừng: không góp quyền. */
  applicable: boolean;
}

const STATUS_TONES: Record<IamUserStatus, UiStatusTone> = {
  ACTIVE: "success",
  INACTIVE: "warning",
  LOCKED: "error",
};

interface Props {
  open: boolean;
  user: IamUser | null;
  department: string;
  lastLogin: string;
  tab: IamUserDetailTab;
  onTabChange: (tab: IamUserDetailTab) => void;
  roles: IamUserDetailRole[];
  permissions: EffectivePermission[];
  permissionsLoading: boolean;
  overridesFailed: boolean;
  onRetryOverrides: () => void;
  rolesError: string;
  warehouses: IamWarehouseOption[];
  canManage: boolean;
  isSelf: boolean;
  onEdit: () => void;
  onGrant: () => void;
  onRevoke: (permissionId: string) => void;
  onClose: () => void;
}

function Fact({
  icon,
  label,
  children,
}: {
  icon: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <div>
      <UiIcon name={icon} />
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** Chi tiết nhân viên: đầu xanh đậm, ba thẻ Vai trò và phạm vi / Quyền hiệu lực / Phân quyền kho. */
export function IamUserDetailDrawer({
  open,
  user,
  department,
  lastLogin,
  tab,
  onTabChange,
  roles,
  permissions,
  permissionsLoading,
  overridesFailed,
  onRetryOverrides,
  rolesError,
  warehouses,
  canManage,
  isSelf,
  onEdit,
  onGrant,
  onRevoke,
  onClose,
}: Props) {
  const t = useT();
  // Chưa đủ hai nguồn (vai trò, cấp riêng) thì không ghi con số thiếu lên thẻ.
  const complete = !permissionsLoading && !overridesFailed && !rolesError;

  return (
    <UiDrawer
      className="hn-iam-dialog hn-iam-label-above hn-iam-user-detail"
      open={open}
      onClose={onClose}
      width={720}
      slotProps={{
        paper: {
          role: "dialog",
          "aria-modal": true,
          "aria-label": `${t("iam.user.detailTitle")}: ${user?.display_name ?? ""}`,
        },
      }}
      headerEnd={
        user ? (
          <div className="hn-iam-detail-head">
            <IamUserAvatar user={user} large />
            <div className="hn-iam-detail-who">
              <h2>{user.display_name}</h2>
              <p>{department}</p>
              <UiStatusBadge
                tone={STATUS_TONES[user.status] ?? "neutral"}
                label={businessLabel(IAM_USER_STATUS_LABELS, user.status)}
              />
            </div>
            <div className="hn-iam-detail-head-actions">
              <ActionIconButton
                kind="close"
                label={t("common.close")}
                onClick={onClose}
              />
              {canManage ? (
                <ActionButton kind="edit" onClick={onEdit}>
                  {t("iam.user.edit")}
                </ActionButton>
              ) : null}
            </div>
          </div>
        ) : null
      }
    >
      {user ? (
        <>
          <dl className="hn-iam-detail-facts">
            <Fact icon="envelope" label={t("iam.user.fieldLoginEmail")}>
              {user.email || EMPTY_TEXT}
            </Fact>
            <Fact icon="phone-call" label={t("iam.user.fieldPhone")}>
              {user.phone || EMPTY_TEXT}
            </Fact>
            <Fact icon="clock" label={t("iam.user.colLastLogin")}>
              {lastLogin}
            </Fact>
          </dl>
          <UiTabs
            value={tab}
            onChange={(key) => onTabChange(key as IamUserDetailTab)}
            items={[
              { key: "roles", label: t("iam.user.sectionPermissions") },
              {
                key: "permissions",
                label: complete
                  ? t("iam.user.effectiveSection", {
                      count: permissions.length,
                    })
                  : t("iam.userUi.effectiveTitle"),
              },
              { key: "warehouses", label: t("iam.warehouseAccess.tab") },
            ]}
          />
          <div className="hn-iam-detail-panel">
            {tab === "warehouses" ? (
              <IamUserWarehouseAccessPanel
                userId={user.user_id}
                warehouses={warehouses}
                canManage={canManage}
                isSelf={isSelf}
              />
            ) : tab === "permissions" ? (
              <>
                {overridesFailed ? (
                  <UiAlert
                    tone="error"
                    action={
                      <ActionButton kind="refresh" onClick={onRetryOverrides}>
                        {t("iam.user.retry")}
                      </ActionButton>
                    }
                  >
                    {t("iam.userUi.permissionsLoadError")}
                  </UiAlert>
                ) : null}
                {rolesError ? (
                  <UiAlert tone="error">{rolesError}</UiAlert>
                ) : null}
                <IamUserPermissionList
                  permissions={permissions}
                  loading={permissionsLoading}
                  complete={complete}
                  canManage={canManage}
                  onGrant={onGrant}
                  onRevoke={onRevoke}
                />
              </>
            ) : (
              <>
                <div className="hn-iam-detail-table">
                  <table>
                    <thead>
                      <tr>
                        <th>{t("iam.user.colRoleName")}</th>
                        <th>{t("iam.user.fieldDataScope")}</th>
                        <th>{t("iam.user.colValidity")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {roles.map((role, index) => (
                        <tr key={role.id}>
                          <td>
                            <strong>{role.name}</strong>
                            <small>
                              {index === 0
                                ? t("iam.user.fieldMainRole")
                                : t("iam.userUi.extraRole")}
                            </small>
                          </td>
                          <td>{role.scope}</td>
                          <td>
                            {role.term}
                            {role.applicable ? null : (
                              <UiStatusBadge
                                tone="neutral"
                                label={t("iam.warehouseAccess.notEffective")}
                              />
                            )}
                          </td>
                        </tr>
                      ))}
                      {roles.length ? null : (
                        <tr>
                          <td colSpan={3} className="hn-iam-detail-note">
                            {t("iam.user.noRoles")}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                {roles.length ? (
                  <p className="hn-iam-detail-note">
                    {t("iam.userUi.rolesNote")}
                  </p>
                ) : null}
              </>
            )}
          </div>
        </>
      ) : null}
    </UiDrawer>
  );
}
