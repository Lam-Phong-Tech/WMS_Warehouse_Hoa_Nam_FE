import { useState } from "react";
import { IamUserAvatar } from "@/modules/iam/components/IamUserAvatar";
import type { IamRole, IamUser } from "@/modules/iam/types/iam.types";
import { ActionButton } from "@/shared/components/actions";
import { ApiErrorAlert } from "@/shared/components/feedback/ApiErrorAlert";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { useT } from "@/shared/i18n/useT";
import { normalizeVietnamese } from "@/shared/lib/vn-address/vn-address.format";
import { UiIcon } from "@/shared/ui";
import {
  isSystemRole,
  isSystemUser,
  membersOf,
  userSearchText,
} from "./iam-role";
import { AddMembersDialog, RemoveMembersDialog } from "./IamRoleMemberDialogs";
import { IamRoleSearch } from "./IamRoleSearch";

export interface IamRoleUsers {
  data?: IamUser[];
  isError: boolean;
  error: unknown;
  refetch: () => unknown;
}

interface Props {
  role: IamRole;
  roles: IamRole[];
  users: IamRoleUsers;
  canManage: boolean;
  currentUserId?: string;
  isSuperAdmin: boolean;
}

export function IamRoleMembersTab({
  role,
  roles,
  users,
  canManage,
  currentUserId,
  isSuperAdmin,
}: Props) {
  const t = useT();
  const [keyword, setKeyword] = useState("");
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [removing, setRemoving] = useState<string[]>();
  const [adding, setAdding] = useState(false);
  const editable = canManage && !isSystemRole(role);
  const members = membersOf(users.data ?? [], role.role_id);
  const search = normalizeVietnamese(keyword);
  const visible = members.filter((user) =>
    userSearchText(user).includes(search),
  );
  /** Máy chủ chặn tự đổi vai trò của mình và đổi vai trò của quản trị hệ thống. */
  const lockedReason = (user: IamUser) => {
    if (user.user_id === currentUserId) return t("iam.roleUi.selfLocked");
    if (!isSuperAdmin && isSystemUser(user))
      return t("iam.roleUi.systemUserLocked");
    return undefined;
  };
  const removable = visible.filter((user) => !lockedReason(user));
  // Người vừa được gỡ (hoặc bị ẩn khi tìm) không còn nằm trong lựa chọn.
  const picked = removable.filter((user) => selected.has(user.user_id));
  const pick = (ids: string[], on: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
      return next;
    });

  if (users.isError)
    return (
      <ApiErrorAlert
        error={users.error}
        title={t("iam.roleUi.loadMembersError")}
        onRetry={() => void users.refetch()}
      />
    );

  return (
    <>
      <div className="hn-iam-role-toolbar">
        <IamRoleSearch
          label={t("iam.roleUi.searchMember")}
          value={keyword}
          onChange={setKeyword}
        />
        {editable ? (
          <>
            {picked.length ? (
              <ActionButton
                kind="delete"
                icon={<UiIcon name="remove-user" />}
                onClick={() => setRemoving(picked.map((user) => user.user_id))}
              >
                {t("iam.roleUi.removeSelected", { count: picked.length })}
              </ActionButton>
            ) : null}
            <ActionButton
              kind="create"
              icon={<UiIcon name="plus" />}
              className="hn-iam-primary"
              disabled={!users.data}
              onClick={() => setAdding(true)}
            >
              {t("iam.roleUi.addMembers")}
            </ActionButton>
          </>
        ) : null}
      </div>
      <section
        className="hn-inbound-list-card"
        aria-label={t("iam.roleUi.memberList")}
      >
        <div className="hn-inbound-table-region">
          <table className="hn-inbound-table hn-iam-role-members">
            <thead>
              <tr>
                {editable ? (
                  <th className="hn-iam-role-check">
                    <input
                      type="checkbox"
                      aria-label={t("iam.roleUi.selectAllMembers")}
                      disabled={!removable.length}
                      checked={
                        picked.length > 0 && picked.length === removable.length
                      }
                      ref={(node) => {
                        if (node)
                          node.indeterminate =
                            picked.length > 0 &&
                            picked.length < removable.length;
                      }}
                      onChange={(event) =>
                        pick(
                          removable.map((user) => user.user_id),
                          event.target.checked,
                        )
                      }
                    />
                  </th>
                ) : null}
                <th>{t("iam.user.colUser")}</th>
                <th className="hn-iam-role-col-optional">
                  {t("iam.user.colDepartment")}
                </th>
                <th>{t("iam.roleUi.otherRoles")}</th>
                {editable ? (
                  <th className="hn-inbound-col-actions">
                    {t("shared.table.actionsColumn")}
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {visible.map((user) => {
                const others = (user.roles ?? []).filter(
                  (item) => item.role_id !== role.role_id,
                );
                const locked = lockedReason(user);
                return (
                  <tr key={user.user_id}>
                    {editable ? (
                      <td className="hn-iam-role-check">
                        <input
                          type="checkbox"
                          aria-label={t("iam.roleUi.selectMember", {
                            name: user.display_name,
                          })}
                          title={locked}
                          disabled={Boolean(locked)}
                          checked={!locked && selected.has(user.user_id)}
                          onChange={(event) =>
                            pick([user.user_id], event.target.checked)
                          }
                        />
                      </td>
                    ) : null}
                    <td className="hn-inbound-code">
                      <div className="hn-iam-identity">
                        <IamUserAvatar user={user} />
                        <div>
                          <span className="hn-iam-user-name">
                            {user.display_name}
                            {user.user_id === currentUserId
                              ? ` ${t("iam.roleUi.you")}`
                              : ""}
                          </span>
                          {user.email ? (
                            <span
                              className="hn-iam-user-sub"
                              title={user.email}
                            >
                              {user.email}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </td>
                    <td
                      className="hn-iam-role-col-optional"
                      data-label={t("iam.user.colDepartment")}
                    >
                      {user.department?.department_name ?? EMPTY_TEXT}
                    </td>
                    <td data-label={t("iam.roleUi.otherRoles")}>
                      {others.length ? (
                        others.map((item) => item.role_name).join(", ")
                      ) : (
                        <span className="hn-iam-role-pill">
                          {t("iam.roleUi.onlyRole")}
                        </span>
                      )}
                    </td>
                    {editable ? (
                      <td className="hn-inbound-actions-cell">
                        <div className="hn-inbound-row-view">
                          <button
                            type="button"
                            className="hn-iam-role-remove"
                            aria-label={t("iam.roleUi.removeMember", {
                              name: user.display_name,
                            })}
                            title={locked}
                            disabled={Boolean(locked)}
                            onClick={() => setRemoving([user.user_id])}
                          >
                            {t("iam.roleUi.remove")}
                          </button>
                        </div>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {visible.length ? null : (
            <p className="hn-iam-role-empty" role="status">
              {t(
                !users.data
                  ? "common.loadingData"
                  : members.length
                    ? "iam.roleUi.noMemberMatch"
                    : "iam.roleUi.noMembers",
              )}
            </p>
          )}
        </div>
        <footer className="hn-iam-role-footer">
          {t("iam.roleUi.members", { count: visible.length })}
        </footer>
      </section>
      {removing ? (
        <RemoveMembersDialog
          role={role}
          roles={roles}
          members={members.filter((user) => removing.includes(user.user_id))}
          onClose={() => setRemoving(undefined)}
          onRemoved={(ids) => pick(ids, false)}
        />
      ) : null}
      {adding ? (
        <AddMembersDialog
          role={role}
          candidates={(users.data ?? []).filter(
            (user) => !members.includes(user) && !lockedReason(user),
          )}
          onClose={() => setAdding(false)}
        />
      ) : null}
    </>
  );
}
