import type {
  IamRole,
  IamUserPermissionOverride,
} from "@/modules/iam/types/iam.types";

/** Preview only: route/scope authorization remains on the server. */
export function applicableIamRoles(
  assigned: IamRole[],
  catalog: IamRole[],
  now = Date.now(),
): IamRole[] {
  return assigned.filter((role) => {
    const current =
      catalog.find((item) => item.role_id === role.role_id) ?? role;
    if (current.status !== "ACTIVE") return false;
    const from = role.pivot?.effective_from;
    const to = role.pivot?.effective_to;
    // Date-only assignments use Vietnam business-day boundaries, as the form does.
    const start = from
      ? Date.parse(from.length === 10 ? `${from}T00:00:00+07:00` : from)
      : null;
    const end = to
      ? Date.parse(to.length === 10 ? `${to}T23:59:59.999+07:00` : to)
      : null;
    if (start !== null && (!Number.isFinite(start) || start > now))
      return false;
    if (end !== null && (!Number.isFinite(end) || end < now)) return false;
    return true;
  });
}

export interface EffectivePermission {
  permission_key: string;
  permission_name: string;
  /** Tên các vai trò đang cấp quyền này; rỗng nếu chỉ được cấp riêng. */
  roleNames: string[];
  direct?: IamUserPermissionOverride;
}

/**
 * Quyền hiệu lực = quyền của mọi vai trò đang áp dụng cộng quyền cấp riêng.
 * Ưu tiên danh sách quyền trong danh mục vai trò, thiếu thì dùng bản kèm theo nhân viên.
 */
export function effectivePermissions(
  applicable: IamRole[],
  catalog: IamRole[],
  overrides: IamUserPermissionOverride[],
): EffectivePermission[] {
  const byKey = new Map<string, EffectivePermission>();
  applicable.forEach((role) => {
    const permissions =
      catalog.find((item) => item.role_id === role.role_id)?.permissions ??
      role.permissions ??
      [];
    permissions.forEach((permission) => {
      if (permission.status !== "ACTIVE" || permission.is_enforced === false)
        return;
      const current = byKey.get(permission.permission_key);
      if (!current) {
        byKey.set(permission.permission_key, {
          permission_key: permission.permission_key,
          permission_name: permission.permission_name,
          roleNames: [role.role_name],
        });
      } else if (!current.roleNames.includes(role.role_name)) {
        current.roleNames.push(role.role_name);
      }
    });
  });
  overrides.forEach((direct) => {
    const current = byKey.get(direct.permission_key);
    if (current) current.direct = direct;
    else
      byKey.set(direct.permission_key, {
        permission_key: direct.permission_key,
        permission_name: direct.permission_name || direct.permission_key,
        roleNames: [],
        direct,
      });
  });
  return [...byKey.values()].sort((a, b) =>
    a.permission_key.localeCompare(b.permission_key),
  );
}
