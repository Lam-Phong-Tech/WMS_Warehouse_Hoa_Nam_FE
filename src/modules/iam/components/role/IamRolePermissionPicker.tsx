import { useId, useMemo, useState, type ReactNode } from "react";
import {
  permissionGroup,
  permissionLabel,
} from "@/modules/iam/pages/iam-permission-label";
import { changeGroupPermissions } from "@/modules/iam/pages/iam-role-matrix";
import type { IamPermission, IamRole } from "@/modules/iam/types/iam.types";
import { ActionButton } from "@/shared/components/actions";
import { useLanguageStore } from "@/shared/i18n/language.store";
import { useT } from "@/shared/i18n/useT";
import { normalizeVietnamese } from "@/shared/lib/vn-address/vn-address.format";
import {
  copiedPermissionIds,
  countGranted,
  isSystemRole,
  permissionIdsOf,
} from "./iam-role";
import { IamRoleDialog } from "./IamRoleDialog";
import { IamRoleSearch, IamRoleSegments } from "./IamRoleSearch";

type GrantFilter = "all" | "granted" | "missing";
const COPY_GROUP = "iam-role-copy";

/** Quyền xem đứng đầu nhóm, các quyền thao tác theo sau. */
const viewRank = ({ permission_key }: IamPermission) =>
  /^[^.]+\.view$/.test(permission_key)
    ? 0
    : permission_key.endsWith(".view")
      ? 1
      : 2;

interface Props {
  /** Các quyền còn dùng được, đã bỏ mã ngừng hiệu lực. */
  permissions: IamPermission[];
  /** Vai trò có thể lấy quyền sang. */
  sources: IamRole[];
  /** Bộ quyền đang lưu trên máy chủ, để đánh dấu Thêm/Bỏ. Vai trò mới để trống. */
  savedIds?: readonly string[];
  checkedIds: readonly string[];
  readOnly: boolean;
  /** Khóa tạm (đang lưu, đang xung đột). */
  locked?: boolean;
  canChange: (permission: IamPermission) => boolean;
  onChange: (ids: string[]) => void;
  footer?: ReactNode;
}

/** Bảng chọn quyền xếp ngang: mỗi nhóm một hàng, dùng cho cả sửa và tạo vai trò. */
export function IamRolePermissionPicker({
  permissions,
  sources,
  savedIds,
  checkedIds,
  readOnly,
  locked = false,
  canChange,
  onChange,
  footer,
}: Props) {
  const t = useT();
  const language = useLanguageStore((state) => state.language);
  const id = useId();
  const [keyword, setKeyword] = useState("");
  const [filter, setFilter] = useState<GrantFilter>("all");
  const [copying, setCopying] = useState(false);
  const checked = useMemo(() => new Set(checkedIds), [checkedIds]);
  const saved = useMemo(() => new Set(savedIds), [savedIds]);
  const total = permissions.length;
  const granted = countGranted(checkedIds, permissions);

  const groups = useMemo(() => {
    const byName = new Map<
      string,
      { permission: IamPermission; label: string; text: string }[]
    >();
    for (const permission of permissions) {
      const name = permissionGroup(permission, t);
      const label = permissionLabel(permission, t, language);
      const row = {
        permission,
        label,
        text: normalizeVietnamese(
          `${name} ${label} ${permission.permission_key}`,
        ),
      };
      const rows = byName.get(name);
      if (rows) rows.push(row);
      else byName.set(name, [row]);
    }
    for (const rows of byName.values())
      rows.sort(
        (a, b) =>
          viewRank(a.permission) - viewRank(b.permission) ||
          a.permission.permission_key.localeCompare(
            b.permission.permission_key,
          ),
      );
    return [...byName].sort(([a], [b]) => a.localeCompare(b, "vi"));
  }, [permissions, t, language]);

  const search = normalizeVietnamese(keyword);
  const visibleGroups = groups
    .map(([name, rows]) => ({
      name,
      total: rows.length,
      granted: rows.filter((row) => checked.has(row.permission.permission_id))
        .length,
      rows: rows.filter(({ permission, text }) => {
        if (!text.includes(search)) return false;
        if (filter === "all") return true;
        const on = checked.has(permission.permission_id);
        // Vừa bấm đổi thì giữ dòng lại, kẻo ô biến mất ngay dưới con trỏ.
        const changed = savedIds
          ? on !== saved.has(permission.permission_id)
          : false;
        return changed || on === (filter === "granted");
      }),
    }))
    .filter((group) => group.rows.length);

  const disabled = readOnly || locked;
  const toggle = (items: IamPermission[], next: boolean) =>
    onChange(changeGroupPermissions([...checkedIds], items, next, canChange));

  return (
    <>
      <div className="hn-iam-role-toolbar">
        <IamRoleSearch
          label={t("iam.roleUi.searchPermission")}
          value={keyword}
          onChange={setKeyword}
        />
        <IamRoleSegments
          label={t("iam.roleUi.permissionFilter")}
          value={filter}
          onChange={setFilter}
          options={[
            {
              value: "all",
              label: t("iam.roleUi.filterAll", { count: total }),
            },
            {
              value: "granted",
              label: t("iam.roleUi.filterGranted", { count: granted }),
            },
            {
              value: "missing",
              label: t("iam.roleUi.filterMissing", { count: total - granted }),
            },
          ]}
        />
        {readOnly ? null : (
          <ActionButton
            kind="copy"
            disabled={locked || !sources.length}
            onClick={() => setCopying(true)}
          >
            {t("iam.roleUi.copyFrom")}
          </ActionButton>
        )}
      </div>
      <section
        className="hn-inbound-list-card"
        aria-label={t("iam.roleUi.permissionList")}
      >
        <div className="hn-inbound-table-region">
          {visibleGroups.map((group, index) => {
            const items = group.rows.map((row) => row.permission);
            // Ô nhóm chỉ tác động lên những quyền đang hiện mà người này được đổi.
            const editable = items.filter(canChange);
            const scope = editable.length ? editable : items;
            const on = scope.filter((item) =>
              checked.has(item.permission_id),
            ).length;
            const labelId = `${id}-${index}`;
            return (
              <div
                key={group.name}
                className="hn-iam-role-group"
                role="group"
                aria-labelledby={labelId}
              >
                <label>
                  <input
                    type="checkbox"
                    aria-label={t("iam.role.selectGroupAria", {
                      group: group.name,
                    })}
                    disabled={disabled || !editable.length}
                    checked={on === scope.length}
                    ref={(node) => {
                      if (node)
                        node.indeterminate = on > 0 && on < scope.length;
                    }}
                    onChange={() => toggle(items, on !== scope.length)}
                  />
                  <span>
                    <strong id={labelId}>{group.name}</strong>
                    <small>
                      {t("iam.role.groupCount", {
                        checked: group.granted,
                        total: group.total,
                      })}
                    </small>
                  </span>
                </label>
                <div>
                  {group.rows.map(({ permission, label }) => {
                    const key = permission.permission_id;
                    const isOn = checked.has(key);
                    const change =
                      !savedIds || isOn === saved.has(key)
                        ? undefined
                        : isOn
                          ? "add"
                          : "remove";
                    const allowed = canChange(permission);
                    return (
                      <label
                        key={key}
                        className="hn-iam-role-permission"
                        data-change={change}
                        title={
                          readOnly || allowed
                            ? undefined
                            : t("iam.role.noSelfGrantHint")
                        }
                      >
                        <input
                          type="checkbox"
                          aria-label={label}
                          checked={isOn}
                          disabled={disabled || !allowed}
                          onChange={(event) =>
                            toggle([permission], event.target.checked)
                          }
                        />
                        <span>{label}</span>
                        {change ? (
                          <em>
                            {t(
                              change === "add"
                                ? "iam.roleUi.added"
                                : "iam.roleUi.removed",
                            )}
                          </em>
                        ) : null}
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })}
          {visibleGroups.length ? null : (
            <p className="hn-iam-role-empty" role="status">
              {t(
                total
                  ? "iam.userUi.noPermissionMatch"
                  : "iam.roleUi.permissionsEmpty",
              )}
            </p>
          )}
        </div>
        {footer}
      </section>
      {copying ? (
        <CopyDialog
          sources={sources}
          permissions={permissions}
          onClose={() => setCopying(false)}
          onApply={(source) => {
            onChange(
              copiedPermissionIds(source, checkedIds, permissions, canChange),
            );
            setCopying(false);
          }}
        />
      ) : null}
    </>
  );
}

function CopyDialog({
  sources,
  permissions,
  onApply,
  onClose,
}: {
  sources: IamRole[];
  permissions: IamPermission[];
  onApply: (source: IamRole) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [selected, setSelected] = useState<IamRole>();
  const options = sources.filter((role) => !isSystemRole(role));
  return (
    <IamRoleDialog
      title={t("iam.roleUi.copyFrom")}
      busy={false}
      focusId={`${COPY_GROUP}-0`}
      onClose={onClose}
      action={
        <ActionButton
          kind="copy"
          className="hn-iam-primary"
          disabled={!selected}
          onClick={() => selected && onApply(selected)}
        >
          {t("iam.roleUi.copyApply")}
        </ActionButton>
      }
    >
      <p>{t("iam.roleUi.copyHint")}</p>
      <ul className="hn-iam-role-options">
        {options.map((role, index) => (
          <li key={role.role_id}>
            <label>
              <input
                type="radio"
                id={`${COPY_GROUP}-${index}`}
                name={COPY_GROUP}
                aria-label={role.role_name}
                checked={selected?.role_id === role.role_id}
                onChange={() => setSelected(role)}
              />
              <span>
                <strong>{role.role_name}</strong>
                <small>
                  {t("iam.role.groupCount", {
                    checked: countGranted(permissionIdsOf(role), permissions),
                    total: permissions.length,
                  })}
                </small>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </IamRoleDialog>
  );
}
