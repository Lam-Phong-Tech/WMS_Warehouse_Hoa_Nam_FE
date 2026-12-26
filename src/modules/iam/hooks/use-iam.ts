import { tStatic } from "@/shared/i18n/useT";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useWarehouseDirectory } from "@/shared/data/reference-queries";
import { toast } from "sonner";
import {
  createIamDepartment,
  changeIamUserRoles,
  createIamRoleWithPermissions,
  createIamUserWithRole,
  deleteIamRole,
  getAllIamDepartments,
  updateIamDepartment,
  type IamDepartmentPayload,
  getAllIamPermissions,
  getIamRole,
  getAllIamRoles,
  getAllIamUsers,
  getIamUserPermissionOverrides,
  getIamUserWarehouseAccess,
  replaceIamUserWarehouseAccess,
  getIamUsers,
  grantIamUserPermission,
  revokeIamUserPermission,
  syncIamRolePermissions,
  updateIamRole,
  updateIamUserWithRole,
} from "@/modules/iam/services/iam.service";
import { getMutationErrorMessage } from "@/shared/api/api-error";
import type {
  IamDepartmentListParams,
  IamGrantUserPermissionPayload,
  IamPermissionListParams,
  IamRoleListParams,
  IamRolePayload,
  IamRoleUpdatePayload,
  IamUserListParams,
  IamUserPayload,
  IamUserRoleAssignment,
  IamUserUpdatePayload,
  IamUserWarehouseAccessPayload,
} from "@/modules/iam/types/iam.types";

export const iamKeys = {
  all: ["iam"] as const,
  users: (params: IamUserListParams) =>
    [...iamKeys.all, "users", params] as const,
  roles: (params: IamRoleListParams = {}) =>
    [...iamKeys.all, "roles", params] as const,
  role: (roleId: string) => [...iamKeys.all, "role", roleId] as const,
  permissions: (params: IamPermissionListParams = {}) =>
    [...iamKeys.all, "permissions", params] as const,
  departments: (params: IamDepartmentListParams = {}) =>
    [...iamKeys.all, "departments", params] as const,
};

/**
 * REQ-011: dropdown Phòng ban trên màn User (lọc + gán khi tạo/sửa).
 * Danh mục ít biến động nên cache 5 phút như danh sách kho.
 */
export function useIamDepartments(params: IamDepartmentListParams = {}) {
  return useQuery({
    queryKey: [...iamKeys.departments(params), "all"],
    queryFn: () => getAllIamDepartments(params),
    select: (result) => result.data,
  });
}

export function useIamUsers(
  params: IamUserListParams,
  options: { keepPrevious?: boolean } = {},
) {
  return useQuery({
    queryKey: iamKeys.users(params),
    queryFn: () => getIamUsers(params),
    // Bảng có phân trang giữ dòng cũ trong lúc tải trang mới, không chớp trắng.
    placeholderData: options.keepPrevious ? keepPreviousData : undefined,
  });
}

/** Keep data as IamRole[] for existing IAM-01 consumers. */
export function useIamRoles(params: IamRoleListParams = {}) {
  return useQuery({
    queryKey: [...iamKeys.roles(params), "all"],
    queryFn: () => getAllIamRoles(params),
    select: (result) => result.data,
  });
}

export function useAllIamUsers() {
  return useQuery({
    queryKey: [...iamKeys.all, "users", "all"],
    queryFn: getAllIamUsers,
  });
}

export interface IamUserRoleChange {
  userId: string;
  change: Parameters<typeof changeIamUserRoles>[1];
}

/**
 * Đổi vai trò lần lượt từng người. Một người lỗi không chặn những người sau;
 * danh sách lỗi trả về để hộp thoại báo đúng dòng nên hook không toast.
 */
export function useChangeIamUserRoles() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      changes,
      reason,
    }: {
      changes: IamUserRoleChange[];
      reason: string;
    }) => {
      const failed = new Map<string, unknown>();
      for (const { userId, change } of changes) {
        try {
          await changeIamUserRoles(userId, change, reason);
        } catch (error) {
          failed.set(userId, error);
        }
      }
      return failed;
    },
    onSettled: () => invalidateIam(queryClient),
  });
}

export function useIamRole(roleId?: string) {
  return useQuery({
    queryKey: roleId ? iamKeys.role(roleId) : [...iamKeys.all, "role", "none"],
    queryFn: () => getIamRole(roleId as string),
    enabled: Boolean(roleId),
  });
}

/**
 * BR-IAM-08: phạm vi dữ liệu (user_roles.scope_ref) trỏ tới kho, nên IAM-02 cần
 * danh sách kho để gán tường minh thay vì chỉ hiển thị scope_type của vai trò.
 */
export function useIamScopeWarehouses() {
  return useWarehouseDirectory();
}

export function useIamPermissions(params: IamPermissionListParams = {}) {
  return useQuery({
    queryKey: [...iamKeys.permissions(params), "all"],
    queryFn: () => getAllIamPermissions(params),
    select: (result) => result.data,
  });
}

function invalidateIam(queryClient: ReturnType<typeof useQueryClient>) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: iamKeys.all }),
    // Đổi vai trò/quyền có thể đổi luôn quyền của CHÍNH người đang thao tác.
    // Làm mới `/auth/me` để permission mới có hiệu lực ngay thay vì chờ hết
    // staleTime — và vì namespace của persisted cache có băm permission, việc
    // này cũng khiến bản cache ứng với bộ quyền cũ không còn được đọc.
    queryClient.invalidateQueries({ queryKey: ["auth"] }),
    // Danh mục kho dùng chung phụ thuộc warehouse-scope của vai trò.
    queryClient.invalidateQueries({ queryKey: ["ref"] }),
  ]);
}

export function useCreateIamRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      payload,
      permissionIds,
      reason,
    }: {
      payload: IamRolePayload;
      permissionIds: string[];
      reason: string;
    }) => createIamRoleWithPermissions(payload, permissionIds, reason),
    onSuccess: ({ permissionsError }) => {
      if (permissionsError)
        toast.error(
          tStatic("iam.roleUi.createdWithoutPermissions", {
            message: getMutationErrorMessage(permissionsError),
          }),
        );
      else toast.success(tStatic("iam.toast.roleCreated"));
      return invalidateIam(queryClient);
    },
  });
}

export function useUpdateIamRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      roleId,
      payload,
    }: {
      roleId: string;
      payload: IamRoleUpdatePayload;
    }) => updateIamRole(roleId, payload),
    onSuccess: () => {
      toast.success(tStatic("iam.toast.roleUpdated"));
      void invalidateIam(queryClient);
    },
    onError: (error) => toast.error(getMutationErrorMessage(error)),
  });
}

export function useDeleteIamRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (roleId: string) => deleteIamRole(roleId),
    onSuccess: () => {
      toast.success(tStatic("iam.toast.roleDeleted"));
      void invalidateIam(queryClient);
    },
    onError: (error) => toast.error(getMutationErrorMessage(error)),
  });
}

export function useCreateIamDepartment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: IamDepartmentPayload) => createIamDepartment(payload),
    onSuccess: () => {
      toast.success(tStatic("iam.toast.departmentCreated"));
      void invalidateIam(queryClient);
    },
    onError: (error) => toast.error(getMutationErrorMessage(error)),
  });
}

export function useUpdateIamDepartment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      departmentId,
      payload,
    }: {
      departmentId: string;
      payload: Partial<IamDepartmentPayload>;
    }) => updateIamDepartment(departmentId, payload),
    onSuccess: () => {
      toast.success(tStatic("iam.toast.departmentUpdated"));
      void invalidateIam(queryClient);
    },
    onError: (error) => toast.error(getMutationErrorMessage(error)),
  });
}

export function useSyncIamRolePermissions() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      roleId,
      permissionIds,
      reason,
    }: {
      roleId: string;
      permissionIds: string[];
      reason: string;
    }) =>
      syncIamRolePermissions(roleId, {
        permission_ids: permissionIds,
        reason,
      }),
    onSuccess: () => {
      toast.success(tStatic("iam.toast.matrixApplied"));
      void invalidateIam(queryClient);
    },
    onError: (error) => toast.error(getMutationErrorMessage(error)),
  });
}

export function useCreateIamUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      payload,
      assignment,
      reason,
      extraRoleIds,
    }: {
      payload: IamUserPayload;
      assignment: IamUserRoleAssignment;
      reason: string;
      extraRoleIds?: string[];
    }) =>
      createIamUserWithRole(payload, assignment, reason, extraRoleIds ?? []),
    onSuccess: () => {
      toast.success(tStatic("iam.toast.userCreated"));
      void invalidateIam(queryClient);
    },
    onError: (error) => {
      toast.error(getMutationErrorMessage(error));
    },
  });
}

export function useUpdateIamUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      userId,
      payload,
      assignment,
      reason,
      currentAssignment,
      extraRoleIds,
      currentExtraRoleIds,
    }: {
      userId: string;
      payload: IamUserUpdatePayload;
      assignment: IamUserRoleAssignment;
      reason: string;
      currentAssignment?: IamUserRoleAssignment;
      extraRoleIds?: string[];
      currentExtraRoleIds?: string[];
    }) =>
      updateIamUserWithRole(
        userId,
        payload,
        assignment,
        reason,
        currentAssignment,
        extraRoleIds ?? [],
        currentExtraRoleIds ?? [],
      ),
    onSuccess: () => {
      toast.success(tStatic("iam.toast.userUpdated"));
      void invalidateIam(queryClient);
    },
    onError: (error) => {
      toast.error(getMutationErrorMessage(error));
    },
  });
}

/** Danh sách quyền cấp riêng (ngoài role) của 1 tài khoản. */
export function useIamUserPermissionOverrides(userId?: string) {
  return useQuery({
    queryKey: [...iamKeys.all, "user-permission-overrides", userId],
    queryFn: () => getIamUserPermissionOverrides(userId as string),
    enabled: Boolean(userId),
  });
}

export function useIamUserWarehouseAccess(userId?: string) {
  return useQuery({
    queryKey: [...iamKeys.all, "user-warehouse-access", userId],
    queryFn: () => getIamUserWarehouseAccess(userId as string),
    enabled: Boolean(userId),
  });
}

/**
 * Lỗi để màn hình tự hiển thị (thiếu lý do khi ghi nhiều kho cần hiện ngay tại
 * ô lý do), nên hook không toast lỗi.
 */
export function useReplaceIamUserWarehouseAccess() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      userId,
      payload,
    }: {
      userId: string;
      payload: IamUserWarehouseAccessPayload;
    }) => replaceIamUserWarehouseAccess(userId, payload),
    onSuccess: () => {
      toast.success(tStatic("iam.warehouseAccess.saved"));
      void invalidateIam(queryClient);
    },
  });
}

export function useGrantIamUserPermission() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      userId,
      payload,
    }: {
      userId: string;
      payload: IamGrantUserPermissionPayload;
    }) => grantIamUserPermission(userId, payload),
    onSuccess: () => {
      toast.success(tStatic("iam.toast.overrideGranted"));
      void invalidateIam(queryClient);
    },
    onError: (error) => toast.error(getMutationErrorMessage(error)),
  });
}

export function useRevokeIamUserPermission() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      userId,
      permissionId,
      reason,
    }: {
      userId: string;
      permissionId: string;
      reason: string;
    }) => revokeIamUserPermission(userId, permissionId, { reason }),
    onSuccess: () => {
      toast.success(tStatic("iam.toast.overrideRevoked"));
      void invalidateIam(queryClient);
    },
    onError: (error) => toast.error(getMutationErrorMessage(error)),
  });
}
