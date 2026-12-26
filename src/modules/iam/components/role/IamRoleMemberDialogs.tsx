import { useState } from "react";
import { toast } from "sonner";
import { IamUserAvatar } from "@/modules/iam/components/IamUserAvatar";
import {
  useChangeIamUserRoles,
  type IamUserRoleChange,
} from "@/modules/iam/hooks/use-iam";
import type { IamRole, IamUser } from "@/modules/iam/types/iam.types";
import { getMutationErrorMessage } from "@/shared/api/api-error";
import { ActionButton } from "@/shared/components/actions";
import { useT } from "@/shared/i18n/useT";
import { normalizeVietnamese } from "@/shared/lib/vn-address/vn-address.format";
import { MenuItem, UiAlert, UiIcon, UiTextField } from "@/shared/ui";
import {
  isSystemRole,
  reasonError as checkReason,
  sortRoles,
  userSearchText,
} from "./iam-role";
import {
  IamRoleDialog,
  IamRoleReasonField,
  REASON_FIELD_ID,
} from "./IamRoleDialog";
import { IamRoleSearch } from "./IamRoleSearch";

const ADD_SEARCH_ID = "iam-role-add-search";
const replacementId = (userId: string) => `iam-role-replacement-${userId}`;

function Person({ user, error }: { user: IamUser; error?: string }) {
  return (
    <>
      <IamUserAvatar user={user} />
      <span>
        <strong>{user.display_name}</strong>
        <small>
          {[user.department?.department_name, user.email]
            .filter(Boolean)
            .join(" · ")}
        </small>
        {error ? (
          <small className="hn-iam-role-error" role="alert">
            {error}
          </small>
        ) : null}
      </span>
    </>
  );
}

/** Lý do, lỗi từng người và lượt gửi: giống nhau giữa thêm và gỡ. */
function useMemberChanges() {
  const t = useT();
  const mutation = useChangeIamUserRoles();
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  return {
    reason,
    setReason: (value: string) => {
      setReason(value);
      setReasonError("");
    },
    reasonError,
    /** true khi lý do hợp lệ; `focus` = false nếu đã có ô khác giữ con trỏ. */
    validateReason: (focus: boolean) => {
      const message = checkReason(reason, t);
      setReasonError(message);
      if (message && focus) document.getElementById(REASON_FIELD_ID)?.focus();
      return !message;
    },
    errors,
    setErrors,
    busy: mutation.isPending,
    /** Trả về những người đã đổi xong; ai lỗi thì ghi lỗi ngay tại dòng. */
    submit: async (changes: IamUserRoleChange[]) => {
      const failed = await mutation.mutateAsync({
        changes,
        reason: reason.trim(),
      });
      setErrors(
        Object.fromEntries(
          [...failed].map(([id, error]) => [
            id,
            getMutationErrorMessage(error),
          ]),
        ),
      );
      return changes
        .map((change) => change.userId)
        .filter((id) => !failed.has(id));
    },
  };
}

export function RemoveMembersDialog({
  role,
  roles,
  members,
  onClose,
  onRemoved,
}: {
  role: IamRole;
  roles: IamRole[];
  members: IamUser[];
  onClose: () => void;
  onRemoved: (ids: string[]) => void;
}) {
  const t = useT();
  const form = useMemberChanges();
  // Giữ danh sách lúc mở: người gỡ xong biến khỏi `members` khi dữ liệu tải lại.
  const [opened, setOpened] = useState(members);
  const people = opened.map(
    (user) => members.find((item) => item.user_id === user.user_id) ?? user,
  );
  const [replacements, setReplacements] = useState<Record<string, string>>({});
  const isLone = (user: IamUser) => (user.roles?.length ?? 0) < 2;
  const lone = people.filter(isLone);
  const options = sortRoles(
    roles.filter(
      (item) =>
        item.role_id !== role.role_id &&
        item.status === "ACTIVE" &&
        !isSystemRole(item),
    ),
  );

  const submit = async () => {
    const missing = lone.filter((user) => !replacements[user.user_id]);
    form.setErrors(
      Object.fromEntries(
        missing.map((user) => [user.user_id, t("iam.roleUi.errReplacement")]),
      ),
    );
    const reasonValid = form.validateReason(!missing.length);
    if (missing.length) {
      document.getElementById(replacementId(missing[0].user_id))?.focus();
      return;
    }
    if (!reasonValid) return;
    const removed = await form.submit(
      people.map((user) => ({
        userId: user.user_id,
        change: (current) => {
          const target = current.find((item) => item.role_id === role.role_id);
          if (!target) return current;
          const rest = current.filter((item) => item !== target);
          if (rest.length) return rest;
          const replacement = replacements[user.user_id];
          // Phiên khác vừa gỡ vai trò còn lại: cần chọn vai trò thay thế.
          if (!replacement) throw new Error(t("iam.roleUi.errReplacement"));
          return [{ ...target, role_id: replacement }];
        },
      })),
    );
    if (removed.length) {
      toast.success(
        t("iam.roleUi.membersRemoved", {
          count: removed.length,
          role: role.role_name,
        }),
      );
      onRemoved(removed);
    }
    if (removed.length === people.length) onClose();
    else setOpened(people.filter((user) => !removed.includes(user.user_id)));
  };

  return (
    <IamRoleDialog
      title={t("iam.roleUi.removeTitle", { role: role.role_name })}
      busy={form.busy}
      focusId={lone.length ? replacementId(lone[0].user_id) : REASON_FIELD_ID}
      onClose={onClose}
      action={
        <ActionButton
          kind="delete"
          icon={<UiIcon name="remove-user" />}
          className="hn-iam-role-danger"
          loading={form.busy}
          onClick={() => void submit()}
        >
          {t("iam.roleUi.removeConfirm")}
        </ActionButton>
      }
    >
      {lone.length ? (
        <UiAlert tone="warning">
          {t("iam.roleUi.replacementHint", { count: lone.length })}
        </UiAlert>
      ) : null}
      <ul className="hn-iam-role-options" data-list="people">
        {people.map((user) => (
          <li key={user.user_id}>
            <Person
              user={user}
              error={isLone(user) ? undefined : form.errors[user.user_id]}
            />
            {isLone(user) ? (
              <UiTextField
                select
                id={replacementId(user.user_id)}
                value={replacements[user.user_id] ?? ""}
                disabled={form.busy}
                onChange={(event) => {
                  setReplacements((current) => ({
                    ...current,
                    [user.user_id]: event.target.value,
                  }));
                  form.setErrors(
                    ({ [user.user_id]: _cleared, ...rest }) => rest,
                  );
                }}
                error={Boolean(form.errors[user.user_id])}
                helperText={form.errors[user.user_id]}
                slotProps={{
                  select: {
                    displayEmpty: true,
                    SelectDisplayProps: {
                      "aria-label": t("iam.roleUi.replacementFor", {
                        name: user.display_name,
                      }),
                    },
                    MenuProps: {
                      slotProps: { paper: { className: "hn-iam-menu" } },
                    },
                  },
                }}
              >
                <MenuItem value="" disabled>
                  {t("iam.roleUi.replacementPlaceholder")}
                </MenuItem>
                {options.map((item) => (
                  <MenuItem key={item.role_id} value={item.role_id}>
                    {item.role_name}
                  </MenuItem>
                ))}
              </UiTextField>
            ) : null}
          </li>
        ))}
      </ul>
      <IamRoleReasonField
        value={form.reason}
        error={form.reasonError}
        placeholder={t("iam.roleUi.reasonRemove")}
        disabled={form.busy}
        onChange={form.setReason}
      />
    </IamRoleDialog>
  );
}

export function AddMembersDialog({
  role,
  candidates,
  onClose,
}: {
  role: IamRole;
  candidates: IamUser[];
  onClose: () => void;
}) {
  const t = useT();
  const form = useMemberChanges();
  const [keyword, setKeyword] = useState("");
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [pickError, setPickError] = useState("");
  const search = normalizeVietnamese(keyword);
  const visible = candidates.filter((user) =>
    userSearchText(user).includes(search),
  );

  const submit = async () => {
    const ids = candidates
      .map((user) => user.user_id)
      .filter((id) => picked.has(id));
    setPickError(ids.length ? "" : t("iam.roleUi.errPickMember"));
    const reasonValid = form.validateReason(ids.length > 0);
    if (!ids.length) {
      document.getElementById(ADD_SEARCH_ID)?.focus();
      return;
    }
    if (!reasonValid) return;
    const added = await form.submit(
      ids.map((userId) => ({
        userId,
        change: (current) =>
          current.some((item) => item.role_id === role.role_id)
            ? current
            : [
                ...current,
                {
                  role_id: role.role_id,
                  // Vai trò kiêm nhiệm dùng chung phạm vi dữ liệu với vai trò chính.
                  scope_ref: current[0]?.scope_ref ?? null,
                  effective_from: null,
                  effective_to: null,
                },
              ],
      })),
    );
    if (added.length)
      toast.success(
        t("iam.roleUi.membersAdded", {
          count: added.length,
          role: role.role_name,
        }),
      );
    if (added.length === ids.length) onClose();
    else setPicked(new Set(ids.filter((id) => !added.includes(id))));
  };

  return (
    <IamRoleDialog
      title={t("iam.roleUi.addTitle", { role: role.role_name })}
      busy={form.busy}
      focusId={ADD_SEARCH_ID}
      onClose={onClose}
      action={
        <ActionButton
          kind="create"
          icon={<UiIcon name="plus" />}
          className="hn-iam-primary"
          loading={form.busy}
          onClick={() => void submit()}
        >
          {picked.size
            ? t("iam.roleUi.addCount", { count: picked.size })
            : t("iam.roleUi.addMembers")}
        </ActionButton>
      }
    >
      <p>{t("iam.roleUi.addHint")}</p>
      <div>
        <IamRoleSearch
          id={ADD_SEARCH_ID}
          label={t("iam.roleUi.searchMember")}
          value={keyword}
          onChange={setKeyword}
        />
        {pickError ? (
          <small className="hn-iam-role-error" role="alert">
            {pickError}
          </small>
        ) : null}
      </div>
      <ul className="hn-iam-role-options">
        {visible.map((user) => (
          <li key={user.user_id}>
            <label>
              <input
                type="checkbox"
                aria-label={user.display_name}
                disabled={form.busy}
                checked={picked.has(user.user_id)}
                onChange={() => {
                  setPicked((current) => {
                    const next = new Set(current);
                    if (!next.delete(user.user_id)) next.add(user.user_id);
                    return next;
                  });
                  setPickError("");
                }}
              />
              <Person user={user} error={form.errors[user.user_id]} />
              <small>
                {user.roles?.map((item) => item.role_name).join(", ")}
              </small>
            </label>
          </li>
        ))}
        {visible.length ? null : (
          <li className="hn-iam-role-empty">
            {t(
              candidates.length
                ? "iam.roleUi.noMemberMatch"
                : "iam.roleUi.everyoneHasRole",
            )}
          </li>
        )}
      </ul>
      <IamRoleReasonField
        value={form.reason}
        error={form.reasonError}
        placeholder={t("iam.roleUi.reasonAdd")}
        disabled={form.busy}
        onChange={form.setReason}
      />
    </IamRoleDialog>
  );
}
