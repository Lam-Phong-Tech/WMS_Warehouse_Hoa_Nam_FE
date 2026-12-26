import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  isSystemRole,
  membersOf,
  usablePermissions,
  type IamRoleTab,
} from "@/modules/iam/components/role/iam-role";
import { IamRoleCreatePage } from "@/modules/iam/components/role/IamRoleCreatePage";
import { IamRoleDetailPage } from "@/modules/iam/components/role/IamRoleDetailPage";
import { IamRoleHistoryTab } from "@/modules/iam/components/role/IamRoleHistoryTab";
import { IamRoleInfoTab } from "@/modules/iam/components/role/IamRoleInfoTab";
import { IamRoleMembersTab } from "@/modules/iam/components/role/IamRoleMembersTab";
import { IamRolePermissionsTab } from "@/modules/iam/components/role/IamRolePermissionsTab";
import {
  IamRoleTable,
  type IamRoleFilters,
} from "@/modules/iam/components/role/IamRoleTable";
import {
  useAllIamUsers,
  useDeleteIamRole,
  useIamPermissions,
  useIamRoles,
  useUpdateIamRole,
} from "@/modules/iam/hooks/use-iam";
import type { IamPermission, IamRole } from "@/modules/iam/types/iam.types";
import { ActionButton } from "@/shared/components/actions";
import { ApiErrorAlert } from "@/shared/components/feedback/ApiErrorAlert";
import { useCan } from "@/shared/components/permission";
import { WMS_PERMISSION_CATALOG as P } from "@/shared/constants/wms-permissions";
import { useFitPageToViewport } from "@/shared/hooks/useFitPageToViewport";
import { useT } from "@/shared/i18n/useT";
import { useAuthStore } from "@/shared/store/auth.store";
import { UiIcon, useUiConfirm } from "@/shared/ui";
import { canChangePermission } from "./iam-role-matrix";
import "@/modules/inbound/pages/inbound-list.css";
import "@/modules/master-data/pages/directory-list.css";
import "./iam-users.css";
import "@/modules/iam/components/iam-label-above.css";
import "./iam-user-list.css";
import "./iam-role.css";

type View =
  | { kind: "list" }
  | { kind: "create"; source?: IamRole }
  | {
      kind: "role";
      /** Bản lúc mở, dùng khi danh sách chưa tải lại kịp sau khi tạo. */
      role: IamRole;
      tab: IamRoleTab;
      unsavedIds?: string[];
    };

const LIST: View = { kind: "list" };

export function IamRolePermissionScreen({
  navigation,
}: {
  /** Nút về Danh sách nhân viên, đứng đầu nhóm nút của danh sách vai trò. */
  navigation?: ReactNode;
}) {
  const t = useT();
  const canManage = useCan(P.IAM_ROLE_MANAGE);
  const canManageUsers = useCan(P.IAM_USER_MANAGE);
  const canViewPermissions = useCan(P.IAM_PERMISSION_VIEW);
  const canViewAudit = useCan(P.AUDIT_LOG_VIEW);
  const isSuperAdmin = useAuthStore((state) => state.isSuperAdmin);
  const ownPermissions = useAuthStore((state) => state.permissionCodes);
  const currentUserId = useAuthStore((state) => state.profile?.user_id);
  const { confirm, confirmDialog } = useUiConfirm();
  const rolesQuery = useIamRoles();
  const permissionsQuery = useIamPermissions({ per_page: 100 });
  const usersQuery = useAllIamUsers();
  const updateRole = useUpdateIamRole();
  const deleteRole = useDeleteIamRole();
  const [view, setView] = useState<View>(LIST);
  const [dirty, setDirty] = useState(false);
  const [filters, setFilters] = useState<IamRoleFilters>({
    keyword: "",
    status: "",
    page: 1,
    perPage: 20,
  });
  const listRef = useRef<HTMLDivElement>(null);
  useFitPageToViewport(listRef, view.kind === "list");

  const roles = rolesQuery.data;
  const users = usersQuery.data;
  const permissions = useMemo(
    () => usablePermissions(permissionsQuery.data ?? []),
    [permissionsQuery.data],
  );
  const canChange = useCallback(
    (permission: IamPermission) =>
      canChangePermission(permission, isSuperAdmin, ownPermissions),
    [isSuperAdmin, ownPermissions],
  );
  const memberCount = (role: IamRole) =>
    users && membersOf(users, role.role_id).length;
  const refetchRoles = () => rolesQuery.refetch();

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const go = (next: View) => {
    setDirty(false);
    setView(next);
  };
  const leave = async (next: View) => {
    if (
      dirty &&
      !(await confirm({
        title: t("iam.roleUi.leaveTitle"),
        content: t("iam.roleUi.leaveBody"),
        confirmText: t("iam.roleUi.leave"),
        cancelText: t("iam.roleUi.stay"),
        tone: "danger",
      }))
    )
      return;
    go(next);
  };

  const toggleStatus = async (role: IamRole) => {
    if (!canManage || isSystemRole(role) || updateRole.isPending) return;
    const active = role.status === "ACTIVE";
    const count = memberCount(role) ?? 0;
    const accepted = await confirm({
      title: t(
        active ? "iam.roleUi.deactivateTitle" : "iam.roleUi.activateTitle",
      ),
      content: t(
        active ? "iam.roleUi.deactivateBody" : "iam.roleUi.activateBody",
        { count, name: role.role_name },
      ),
      confirmText: t(active ? "iam.roleUi.deactivate" : "iam.roleUi.activate"),
      cancelText: t("iam.role.cancel"),
      tone: active ? "danger" : "primary",
    });
    if (!accepted) return;
    updateRole.mutate({
      roleId: role.role_id,
      payload: { status: active ? "INACTIVE" : "ACTIVE" },
    });
  };
  const removeRole = async (role: IamRole) => {
    if (!canManage || isSystemRole(role) || deleteRole.isPending) return;
    const accepted = await confirm({
      title: t("iam.role.deleteTitle"),
      content: t("iam.roleUi.deleteBody", { name: role.role_name }),
      confirmText: t("iam.roleUi.deleteRole"),
      cancelText: t("iam.role.cancel"),
      tone: "danger",
    });
    if (!accepted) return;
    deleteRole.mutate(role.role_id, { onSuccess: () => go(LIST) });
  };

  const permissionsProblem = permissionsQuery.isError ? (
    <ApiErrorAlert
      error={permissionsQuery.error}
      title={t("iam.roleUi.loadError")}
      onRetry={() => void permissionsQuery.refetch()}
    />
  ) : permissionsQuery.isPending ? (
    <p className="hn-iam-role-empty" role="status">
      {t("common.loadingData")}
    </p>
  ) : null;

  if (view.kind === "create")
    return (
      <>
        <IamRoleCreatePage
          roles={roles ?? []}
          permissions={permissions}
          source={view.source}
          canChange={canChange}
          onBack={() => void leave(LIST)}
          onDirtyChange={setDirty}
          onCreated={(role, unsavedIds) =>
            go({
              kind: "role",
              role,
              tab: unsavedIds ? "permissions" : "members",
              unsavedIds,
            })
          }
        />
        {confirmDialog}
      </>
    );

  if (view.kind === "role") {
    const role =
      roles?.find((item) => item.role_id === view.role.role_id) ?? view.role;
    const count = memberCount(role);
    return (
      <>
        <IamRoleDetailPage
          role={role}
          permissions={permissions}
          memberCount={count}
          tab={view.tab}
          onTabChange={(tab) => void leave({ kind: "role", role, tab })}
          onBack={() => void leave(LIST)}
        >
          {view.tab === "permissions" ? (
            (permissionsProblem ?? (
              <IamRolePermissionsTab
                key={role.role_id}
                role={role}
                roles={roles ?? []}
                permissions={permissions}
                memberCount={count}
                canEdit={canManage && canViewPermissions}
                canChange={canChange}
                initialIds={view.unsavedIds}
                onDirtyChange={setDirty}
                refetchRoles={refetchRoles}
              />
            ))
          ) : view.tab === "members" ? (
            <IamRoleMembersTab
              role={role}
              roles={roles ?? []}
              users={usersQuery}
              canManage={canManageUsers}
              currentUserId={currentUserId}
              isSuperAdmin={isSuperAdmin}
            />
          ) : view.tab === "info" ? (
            <IamRoleInfoTab
              role={role}
              roles={roles ?? []}
              memberCount={count}
              canManage={canManage}
              deleting={deleteRole.isPending}
              onDelete={() => void removeRole(role)}
              onDirtyChange={setDirty}
              refetchRoles={refetchRoles}
            />
          ) : (
            <IamRoleHistoryTab
              role={role}
              permissions={permissionsQuery.data ?? []}
              allowed={canViewAudit}
            />
          )}
        </IamRoleDetailPage>
        {confirmDialog}
      </>
    );
  }

  return (
    <div
      ref={listRef}
      className="hn-mvp-source-screen hn-inbound-list hn-directory-list hn-iam-roles hn-iam-role-list"
      data-mvp-screen="IAM-01-ROLES"
    >
      <header className="hn-inbound-header">
        <div>
          <h1>{t("iam.roleUi.title")}</h1>
        </div>
        {navigation || canManage ? (
          <div className="hn-inbound-header-actions">
            {navigation}
            {canManage ? (
              <ActionButton
                kind="create"
                icon={<UiIcon name="plus" />}
                className="hn-iam-primary hn-inbound-create"
                disabled={!roles || !permissionsQuery.data}
                onClick={() => go({ kind: "create" })}
              >
                {t("iam.roleUi.create")}
              </ActionButton>
            ) : null}
          </div>
        ) : null}
      </header>
      <IamRoleTable
        roles={roles}
        error={rolesQuery.isError ? rolesQuery.error : undefined}
        fetching={rolesQuery.isFetching}
        onRetry={() => void rolesQuery.refetch()}
        permissions={permissions}
        memberCount={memberCount}
        canManage={canManage}
        filters={filters}
        onFiltersChange={(patch) =>
          setFilters((current) => ({ ...current, ...patch }))
        }
        onOpen={(role, tab) => go({ kind: "role", role, tab })}
        onDuplicate={(source) => go({ kind: "create", source })}
        onToggleStatus={(role) => void toggleStatus(role)}
        onDelete={(role) => void removeRole(role)}
      />
      {confirmDialog}
    </div>
  );
}
