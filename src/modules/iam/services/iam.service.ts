import { API_ENDPOINTS } from "@/shared/api/endpoints";
import { http } from "@/shared/api/http";
import { readAllApiPages } from "@/shared/api/read-all-pages";
import type {
  IamDepartment,
  IamDepartmentListParams,
  IamGrantUserPermissionPayload,
  IamPermission,
  IamPermissionListParams,
  IamRevokeUserPermissionPayload,
  IamRole,
  IamRoleListParams,
  IamRolePayload,
  IamRoleUpdatePayload,
  IamSyncRolePermissionsPayload,
  IamUser,
  IamUserListParams,
  IamUserPayload,
  IamUserPermissionOverride,
  IamUserRoleAssignment,
  IamUserUpdatePayload,
  IamUserWarehouseAccess,
  IamUserWarehouseAccessPayload,
} from "@/modules/iam/types/iam.types";

export interface IamPageResult<T> {
  data: T[];
  meta: Record<string, unknown>;
}

function cleanParams(params: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== undefined && value !== null && value !== "",
    ),
  );
}

export async function getIamUsers(
  params: IamUserListParams,
): Promise<IamPageResult<IamUser>> {
  const result = await http.getPage<IamUser[]>(API_ENDPOINTS.USERS, {
    params: cleanParams({ ...params, per_page: params.per_page ?? 100 }),
  });
  return { data: result.data, meta: result.meta };
}

/** Trang vai trò cần đủ nhân viên để đếm và liệt kê người giữ vai trò. */
export function getAllIamUsers(): Promise<IamUser[]> {
  return readAllApiPages<IamUser>(
    (page) => getIamUsers({ page, per_page: 100 }),
    (user) => user.user_id,
  );
}

export function getIamUser(userId: string): Promise<IamUser> {
  return http.get<IamUser>(`${API_ENDPOINTS.USERS}/${userId}`);
}

export async function getIamRoles(
  params: IamRoleListParams = {},
): Promise<IamPageResult<IamRole>> {
  const result = await http.getPage<IamRole[]>(API_ENDPOINTS.ROLES, {
    params: cleanParams({ ...params, per_page: params.per_page ?? 100 }),
  });
  return { data: result.data, meta: result.meta };
}

/** Local role pickers need the complete catalog, unlike the paginated role table. */
export async function getAllIamRoles(
  params: IamRoleListParams = {},
): Promise<IamPageResult<IamRole>> {
  const data = await readAllApiPages<IamRole>(
    (page) => getIamRoles({ ...params, page }),
    (role) => role.role_id,
  );
  return { data, meta: { total: data.length } };
}

export async function getIamPermissions(
  params: IamPermissionListParams = {},
): Promise<IamPageResult<IamPermission>> {
  const result = await http.getPage<IamPermission[]>(
    API_ENDPOINTS.PERMISSIONS,
    {
      params: cleanParams({ ...params, per_page: params.per_page ?? 100 }),
    },
  );
  return { data: result.data, meta: result.meta };
}

/** Both role matrices and individual grants require the complete catalog. */
export async function getAllIamPermissions(
  params: IamPermissionListParams = {},
): Promise<IamPageResult<IamPermission>> {
  const data = await readAllApiPages<IamPermission>(
    (page) =>
      getIamPermissions({ ...params, page, per_page: params.per_page ?? 100 }),
    (permission) => permission.permission_id,
  );
  return { data, meta: { total: data.length } };
}

/**
 * REQ-011: danh sách Phòng ban chỉ để gán/lọc trên màn User (user đã chủ ý bỏ
 * tab quản lý master Phòng ban nên không có create/update ở FE).
 * GET /departments trả respondPaginated chuẩn.
 */
export async function getIamDepartments(
  params: IamDepartmentListParams = {},
): Promise<IamPageResult<IamDepartment>> {
  const result = await http.getPage<IamDepartment[]>(
    API_ENDPOINTS.DEPARTMENTS,
    {
      params: cleanParams({ ...params, per_page: params.per_page ?? 100 }),
    },
  );
  return { data: result.data, meta: result.meta };
}

export async function getAllIamDepartments(
  params: IamDepartmentListParams = {},
): Promise<IamPageResult<IamDepartment>> {
  const data = await readAllApiPages<IamDepartment>(
    (page) => getIamDepartments({ ...params, page }),
    (department) => department.department_id,
  );
  return { data, meta: { total: data.length } };
}

export interface IamDepartmentPayload {
  department_code: string;
  department_name: string;
  status?: "ACTIVE" | "INACTIVE";
  description?: string | null;
}

/** POST /departments — tạo phòng ban (BR mục 14). BE gate iam.user.manage. */
export function createIamDepartment(
  payload: IamDepartmentPayload,
): Promise<IamDepartment> {
  return http.post<IamDepartment>(API_ENDPOINTS.DEPARTMENTS, payload);
}

/** PATCH /departments/{id} — cập nhật phòng ban. */
export function updateIamDepartment(
  departmentId: string,
  payload: Partial<IamDepartmentPayload>,
): Promise<IamDepartment> {
  return http.patch<IamDepartment>(
    `${API_ENDPOINTS.DEPARTMENTS}/${departmentId}`,
    payload,
  );
}

export function getIamRole(roleId: string): Promise<IamRole> {
  return http.get<IamRole>(`${API_ENDPOINTS.ROLES}/${roleId}`);
}

export function createIamRole(payload: IamRolePayload): Promise<IamRole> {
  return http.post<IamRole>(API_ENDPOINTS.ROLES, payload);
}

export function updateIamRole(
  roleId: string,
  payload: IamRoleUpdatePayload,
): Promise<IamRole> {
  return http.patch<IamRole>(`${API_ENDPOINTS.ROLES}/${roleId}`, payload);
}

/**
 * BE tạo vai trò trước, gán quyền ở lượt gọi thứ hai. Lượt sau lỗi thì vai trò
 * vẫn đã có, nên trả lỗi kèm vai trò để màn hình mở tiếp chứ không tạo lại.
 */
export async function createIamRoleWithPermissions(
  payload: IamRolePayload,
  permissionIds: string[],
  reason: string,
): Promise<{ role: IamRole; permissionsError?: unknown }> {
  const role = await createIamRole(payload);
  if (!permissionIds.length) return { role };
  try {
    return {
      role: await syncIamRolePermissions(role.role_id, {
        permission_ids: permissionIds,
        reason,
      }),
    };
  } catch (permissionsError) {
    return { role, permissionsError };
  }
}

export function deleteIamRole(roleId: string): Promise<void> {
  return http.delete<void>(`${API_ENDPOINTS.ROLES}/${roleId}`);
}

export function syncIamRolePermissions(
  roleId: string,
  payload: IamSyncRolePermissionsPayload,
): Promise<IamRole> {
  return http.post<IamRole>(
    `${API_ENDPOINTS.ROLES}/${roleId}/permissions`,
    payload,
  );
}

export async function getIamUserPermissionOverrides(
  userId: string,
): Promise<IamUserPermissionOverride[]> {
  // BE trả ngày cấp trong `pivot` của quan hệ user_permission.
  const rows = await http.get<
    Array<
      IamUserPermissionOverride & {
        pivot?: Pick<IamUserPermissionOverride, "granted_at" | "granted_by">;
      }
    >
  >(`${API_ENDPOINTS.USERS}/${userId}/permissions`);
  return rows.map(({ pivot, ...row }) => ({
    ...row,
    granted_at: row.granted_at ?? pivot?.granted_at,
    granted_by: row.granted_by ?? pivot?.granted_by,
  }));
}

/** Hai kho HN/HCM: kho được xem / được lập-sửa / mặc định của người dùng. */
export function getIamUserWarehouseAccess(
  userId: string,
): Promise<IamUserWarehouseAccess> {
  return http.get<IamUserWarehouseAccess>(
    `${API_ENDPOINTS.USERS}/${userId}/warehouse-access`,
  );
}

/** Thay toàn bộ phân quyền kho; ghi ở từ 2 kho trở lên phải kèm lý do. */
export function replaceIamUserWarehouseAccess(
  userId: string,
  payload: IamUserWarehouseAccessPayload,
): Promise<IamUserWarehouseAccess> {
  return http.put<IamUserWarehouseAccess>(
    `${API_ENDPOINTS.USERS}/${userId}/warehouse-access`,
    payload,
  );
}

export function grantIamUserPermission(
  userId: string,
  payload: IamGrantUserPermissionPayload,
): Promise<IamUserPermissionOverride[]> {
  return http.post<IamUserPermissionOverride[]>(
    `${API_ENDPOINTS.USERS}/${userId}/permissions`,
    payload,
  );
}

export function revokeIamUserPermission(
  userId: string,
  permissionId: string,
  payload: IamRevokeUserPermissionPayload,
): Promise<IamUserPermissionOverride[]> {
  return http.delete<IamUserPermissionOverride[]>(
    `${API_ENDPOINTS.USERS}/${userId}/permissions/${permissionId}`,
    { data: payload },
  );
}

export function createIamUser(payload: IamUserPayload): Promise<IamUser> {
  return http.post<IamUser>(API_ENDPOINTS.USERS, payload);
}

/**
 * §8.1 IAM "If-Match on update": optimistic lock đi qua header như mọi aggregate
 * khác (412 STALE_VERSION), thay vì chỉ nhét `version` vào body.
 */
export function updateIamUser(
  userId: string,
  payload: IamUserUpdatePayload,
): Promise<IamUser> {
  return http.patch<IamUser>(`${API_ENDPOINTS.USERS}/${userId}`, payload, {
    headers: { "If-Match": String(payload.version) },
  });
}

/**
 * BR-IAM-08 + §8.1 IAM "explicit role/scope assignment": gửi dạng `roles[]` để
 * kèm được scope_ref (id kho) và cửa sổ hiệu lực, thay cho `role_ids[]` chỉ gán
 * được vai trò trần.
 */
export function assignIamUserRole(
  userId: string,
  assignment: IamUserRoleAssignment,
  reason: string,
  /**
   * Mục 14: vai trò BỔ SUNG (kiêm nhiệm) ngoài vai trò chính. BE `assignRoles`
   * dùng sync(roles[]) nên phải gửi ĐỦ cả vai trò chính + bổ sung trong một lần,
   * nếu không các vai trò không gửi sẽ bị gỡ. Vai trò bổ sung dùng chung phạm vi
   * dữ liệu của vai trò chính (hệ thống một kho tổng — REQ-SRS-001).
   */
  extraRoleIds: string[] = [],
): Promise<IamUser> {
  const scopeRef = assignment.scope_ref?.trim() ? assignment.scope_ref : null;
  const primary = {
    role_id: assignment.role_id,
    scope_ref: scopeRef,
    effective_from: assignment.effective_from || null,
    effective_to: assignment.effective_to || null,
  };
  const extras = extraRoleIds
    .filter((roleId) => roleId && roleId !== assignment.role_id)
    .map((roleId) => ({
      role_id: roleId,
      scope_ref: scopeRef,
      effective_from: assignment.effective_from || null,
      effective_to: assignment.effective_to || null,
    }));
  return http.post<IamUser>(`${API_ENDPOINTS.USERS}/${userId}/roles`, {
    roles: [primary, ...extras],
    reason,
  });
}

/**
 * Thêm/gỡ một vai trò của nhân viên từ trang Vai trò & quyền. BE thay TOÀN BỘ
 * danh sách nên phải đọc bản mới nhất rồi gửi lại đủ các vai trò, giữ nguyên
 * phạm vi và thời hạn của những vai trò không đổi. `change` trả về đúng mảng
 * đã nhận khi không có gì để đổi.
 */
export async function changeIamUserRoles(
  userId: string,
  change: (current: IamUserRoleAssignment[]) => IamUserRoleAssignment[],
  reason: string,
): Promise<void> {
  const user = await getIamUser(userId);
  const current = (user.roles ?? []).map((role) => ({
    role_id: role.role_id,
    scope_ref: role.pivot?.scope_ref ?? null,
    effective_from: role.pivot?.effective_from ?? null,
    effective_to: role.pivot?.effective_to ?? null,
  }));
  const roles = change(current);
  if (roles === current) return;
  await http.post<IamUser>(`${API_ENDPOINTS.USERS}/${userId}/roles`, {
    roles,
    reason,
  });
}

export async function createIamUserWithRole(
  payload: IamUserPayload,
  assignment: IamUserRoleAssignment,
  reason: string,
  extraRoleIds: string[] = [],
): Promise<IamUser> {
  const created = await createIamUser(payload);
  return assignIamUserRole(created.user_id, assignment, reason, extraRoleIds);
}

export async function updateIamUserWithRole(
  userId: string,
  payload: IamUserUpdatePayload,
  assignment: IamUserRoleAssignment,
  reason: string,
  current?: IamUserRoleAssignment,
  extraRoleIds: string[] = [],
  currentExtraRoleIds: string[] = [],
): Promise<IamUser> {
  const updated = await updateIamUser(userId, payload);
  // Chỉ gọi endpoint gán role khi role, phạm vi HOẶC tập vai trò bổ sung thực sự
  // đổi. BE chặn tự gán role cho chính mình (SCR-IAM-01, no self-escalation) bất
  // kể giá trị mới là gì, nên gọi lại endpoint này một cách vô ích trên mỗi lần
  // sửa hồ sơ của chính actor (đổi số điện thoại, trạng thái...) sẽ luôn bị 409
  // dù không đổi.
  const sameExtras =
    [...extraRoleIds].sort().join(",") ===
    [...currentExtraRoleIds].sort().join(",");
  const unchanged =
    assignment.role_id === current?.role_id &&
    (assignment.scope_ref || null) === (current?.scope_ref || null) &&
    (assignment.effective_from || null) === (current?.effective_from || null) &&
    (assignment.effective_to || null) === (current?.effective_to || null) &&
    sameExtras;
  if (unchanged) {
    return updated;
  }
  return assignIamUserRole(userId, assignment, reason, extraRoleIds);
}
