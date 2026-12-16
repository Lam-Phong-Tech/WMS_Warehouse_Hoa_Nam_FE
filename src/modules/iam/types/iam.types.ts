import type { ProfileAvatar } from "@/modules/auth/types/profile.types";

export type IamUserStatus = "ACTIVE" | "INACTIVE" | "LOCKED";
export type IamRoleStatus = "ACTIVE" | "INACTIVE";
export type IamRoleScopeType = "SYSTEM" | "WAREHOUSE" | "FUNCTION";

export interface IamRolePivot {
  scope_ref?: string | null;
  effective_from?: string | null;
  effective_to?: string | null;
}

export interface IamPermission {
  permission_id: string;
  permission_key: string;
  permission_name: string;
  scope_type?: IamRoleScopeType | null;
  status: IamRoleStatus;
  /**
   * BE tính từ chính bảng route lúc chạy (Modules/Auth/app/Support/PermissionEnforcementMap):
   * `false` = mã còn trong danh mục nhưng KHÔNG cổng nào đọc tới, tick vào ma trận
   * IAM-01 không cấp thêm gì. Optional để không vỡ với BE cũ hơn — thiếu trường thì
   * coi như còn hiệu lực.
   */
  is_enforced?: boolean;
  /** Mã canonical thay thế cho một mã đã ngừng hiệu lực (null nếu không phải mã cũ). */
  replaced_by?: string | null;
}

export interface IamRole {
  role_id: string;
  role_code: string;
  role_name: string;
  scope_type?: IamRoleScopeType | null;
  status: IamRoleStatus;
  permissions?: IamPermission[];
  pivot?: IamRolePivot;
}

export interface IamDepartment {
  department_id: string;
  department_code: string;
  department_name: string;
  status: "ACTIVE" | "INACTIVE";
  description?: string | null;
}

export interface IamDepartmentListParams {
  keyword?: string;
  status?: "ACTIVE" | "INACTIVE" | "";
  page?: number;
  per_page?: number;
}

export interface IamUser {
  avatar?: ProfileAvatar | null;
  user_id: string;
  username: string;
  display_name: string;
  email?: string | null;
  phone?: string | null;
  department_id?: string | null;
  /** REQ-011: BE eager-load relation `department` trong user list. */
  department?: {
    department_id: string;
    department_code?: string;
    department_name: string;
  } | null;
  status: IamUserStatus;
  version: number;
  last_login_at?: string | null;
  roles?: IamRole[];
}

export interface IamUserListParams {
  keyword?: string;
  status?: IamUserStatus | "";
  department_id?: string;
  page?: number;
  per_page?: number;
}

export interface IamRoleListParams {
  keyword?: string;
  status?: IamRoleStatus | "";
  scope_type?: IamRoleScopeType | "";
  page?: number;
  per_page?: number;
}

export interface IamPermissionListParams {
  keyword?: string;
  status?: IamRoleStatus | "";
  scope_type?: IamRoleScopeType | "";
  page?: number;
  per_page?: number;
}

export interface IamUserPayload {
  display_name: string;
  email: string;
  phone?: string | null;
  department_id?: string | null;
  password?: string;
  status: IamUserStatus;
}

export interface IamUserUpdatePayload extends IamUserPayload {
  version: number;
}

export interface IamUserSaveInput {
  user: IamUserPayload | IamUserUpdatePayload;
  roleId: string;
}

export interface IamUserRoleAssignment {
  role_id: string;
  scope_ref?: string | null;
  effective_from?: string | null;
  effective_to?: string | null;
}

export interface IamRolePayload {
  role_code: string;
  role_name: string;
  scope_type?: IamRoleScopeType | null;
  status?: IamRoleStatus;
}

export type IamRoleUpdatePayload = Partial<IamRolePayload>;

export interface IamSyncRolePermissionsPayload {
  permission_ids: string[];
  reason: string;
}

/** Quyền cấp riêng cho 1 tài khoản, cộng thêm vào quyền theo role (chỉ cấp thêm, không thu hồi quyền của role). */
export interface IamUserPermissionOverride {
  user_permission_id: string;
  permission_id: string;
  permission_key: string;
  permission_name: string;
  granted_by?: string | null;
  granted_at?: string | null;
}

export interface IamGrantUserPermissionPayload {
  permission_id: string;
  reason: string;
}

export interface IamRevokeUserPermissionPayload {
  reason: string;
}

/**
 * Hai kho HN/HCM — phân quyền theo kho của một người dùng
 * (BE GET/PUT /users/{id}/warehouse-access).
 */
export interface IamUserWarehouseAccessItem {
  warehouse_id: string;
  warehouse_code?: string | null;
  warehouse_name?: string | null;
  warehouse_status?: string | null;
  can_view: boolean;
  can_write: boolean;
  is_default: boolean;
  effective_from: string | null;
  effective_to: string | null;
  is_effective?: boolean;
  exception_reason?: string | null;
  granted_by?: string | null;
  updated_at?: string | null;
}

export interface IamUserWarehouseAccess {
  user_id: string;
  items: IamUserWarehouseAccessItem[];
  /** false = chưa cấu hình, đang theo phạm vi của vai trò (cách cũ). */
  configured: boolean;
  /** null = mọi kho. */
  readable_warehouse_ids: string[] | null;
  writable_warehouse_ids: string[] | null;
  has_view_all: boolean;
  has_write_all: boolean;
  multi_warehouse_write: boolean;
}

export interface IamUserWarehouseAccessPayload {
  items: Array<{
    warehouse_id: string;
    can_view: boolean;
    can_write: boolean;
    is_default: boolean;
    effective_from: string | null;
    effective_to: string | null;
  }>;
  exception_reason?: string | null;
}
