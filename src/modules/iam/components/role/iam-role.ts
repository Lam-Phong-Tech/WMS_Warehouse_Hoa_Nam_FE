import type { TranslateFn } from "@/shared/i18n/useT";
import { normalizeVietnamese } from "@/shared/lib/vn-address/vn-address.format";
import type { MessageKey } from "@/shared/i18n/messages";
import type {
  IamPermission,
  IamRole,
  IamRolePayload,
  IamRoleScopeType,
  IamRoleStatus,
  IamUser,
} from "@/modules/iam/types/iam.types";

export type IamRoleTab = "permissions" | "members" | "info" | "history";

export interface IamRoleForm {
  role_name: string;
  role_code: string;
  scope_type: IamRoleScopeType;
  status: IamRoleStatus;
}
export type IamRoleFormErrors = Partial<
  Record<"role_name" | "role_code", string>
>;
export const ROLE_TEXT_FIELDS = ["role_name", "role_code"] as const;
/** Trần độ dài khớp BE StoreRoleRequest. */
export const ROLE_TEXT_LIMITS = { role_name: 255, role_code: 100 } as const;

export const REASON_MIN = 5;
export const REASON_MAX = 2000;

export const SCOPE_LABEL_KEYS: Record<IamRoleScopeType, MessageKey> = {
  FUNCTION: "iam.role.scopeFunction",
  WAREHOUSE: "iam.roleUi.scopeWarehouse",
  SYSTEM: "iam.role.scopeSystem",
};
export const STATUS_LABEL_KEYS: Record<IamRoleStatus, MessageKey> = {
  ACTIVE: "iam.role.statusActive",
  INACTIVE: "iam.role.statusInactive",
};

export const isSystemRole = (role: Pick<IamRole, "role_code">) =>
  role.role_code === "SUPER_ADMIN";

export const isSystemUser = (user: IamUser) =>
  Boolean(user.roles?.some(isSystemRole));

export const scopeLabel = (role: IamRole, t: TranslateFn) =>
  t(SCOPE_LABEL_KEYS[role.scope_type ?? "FUNCTION"]);

export const permissionIdsOf = (role?: IamRole) =>
  role?.permissions?.map((permission) => permission.permission_id) ?? [];

/** Quyền còn hiệu lực. Mã đã bỏ (`is_enforced === false`) không hiện và không đếm. */
export const usablePermissions = (permissions: IamPermission[]) =>
  permissions.filter(
    (permission) =>
      permission.status === "ACTIVE" && permission.is_enforced !== false,
  );

/** Vai trò hệ thống bỏ qua danh sách quyền ở máy chủ nên luôn tính là có đủ. */
export function grantedIds(role: IamRole, usable: IamPermission[]): string[] {
  if (isSystemRole(role)) return usable.map((item) => item.permission_id);
  return permissionIdsOf(role);
}

export function countGranted(ids: readonly string[], usable: IamPermission[]) {
  const granted = new Set(ids);
  return usable.filter((item) => granted.has(item.permission_id)).length;
}

/** Theo đúng vai trò nguồn, trừ những quyền người thao tác không được đổi. */
export function copiedPermissionIds(
  source: IamRole,
  currentIds: readonly string[],
  permissions: IamPermission[],
  canChange: (permission: IamPermission) => boolean,
): string[] {
  const wanted = new Set(permissionIdsOf(source));
  const next = new Set(currentIds);
  for (const permission of permissions) {
    if (!canChange(permission)) continue;
    if (wanted.has(permission.permission_id))
      next.add(permission.permission_id);
    else next.delete(permission.permission_id);
  }
  return [...next].sort();
}

export const membersOf = (users: IamUser[], roleId: string) =>
  users.filter((user) => user.roles?.some((role) => role.role_id === roleId));

export const userSearchText = (user: IamUser) =>
  normalizeVietnamese(
    `${user.display_name} ${user.email ?? ""} ${user.username} ${user.department?.department_name ?? ""}`,
  );

export function sortRoles(roles: IamRole[]): IamRole[] {
  const rank = (role: IamRole) =>
    isSystemRole(role) ? 0 : role.status === "ACTIVE" ? 1 : 2;
  return [...roles].sort(
    (a, b) => rank(a) - rank(b) || a.role_name.localeCompare(b.role_name, "vi"),
  );
}

export const toRoleForm = (role: IamRole): IamRoleForm => ({
  role_name: role.role_name,
  role_code: role.role_code,
  scope_type: role.scope_type ?? "FUNCTION",
  status: role.status,
});

export const toRolePayload = (form: IamRoleForm): IamRolePayload => ({
  role_code: form.role_code.trim().toUpperCase(),
  role_name: form.role_name.trim(),
  scope_type: form.scope_type,
  status: form.status,
});

/** "Nhân viên đóng gói" → "NHAN_VIEN_DONG_GOI". */
export const roleCodeFromName = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, ROLE_TEXT_LIMITS.role_code);

export function validateRoleForm(
  form: IamRoleForm,
  otherRoles: IamRole[],
  t: TranslateFn,
): IamRoleFormErrors {
  const errors: IamRoleFormErrors = {};
  const code = form.role_code.trim().toUpperCase();
  if (!form.role_name.trim()) errors.role_name = t("iam.role.errName");
  if (!code) errors.role_code = t("iam.role.errCode");
  else if (!/^[A-Z0-9_.-]+$/.test(code))
    errors.role_code = t("iam.role.errCodeFormat");
  else if (otherRoles.some((role) => role.role_code.toUpperCase() === code))
    errors.role_code = t("iam.roleUi.errCodeTaken");
  return errors;
}

export function reasonError(reason: string, t: TranslateFn): string {
  const { length } = reason.trim();
  if (length < REASON_MIN) return t("iam.role.errReason");
  return length > REASON_MAX ? t("iam.roleUi.reasonTooLong") : "";
}

export const roleFieldId = (field: keyof IamRoleForm) => `iam-role-${field}`;

export function focusFirstRoleError(errors: IamRoleFormErrors) {
  const field = ROLE_TEXT_FIELDS.find((item) => errors[item]);
  if (field) document.getElementById(roleFieldId(field))?.focus();
}
