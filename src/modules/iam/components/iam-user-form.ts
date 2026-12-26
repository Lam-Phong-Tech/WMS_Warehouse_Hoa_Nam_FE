import type { IamUserStatus } from "@/modules/iam/types/iam.types";
import { IAM_USER_STATUS_LABELS } from "@/shared/constants/business-labels";

/** BE StoreUserRequest: display_name max:255. */
export const DISPLAY_NAME_MAX_LENGTH = 255;
export const ACCOUNT_EMAIL_MAX_LENGTH = 200;
/** BE Grant/Revoke/AssignUserRoleRequest: reason min:5 max:2000. */
export const REASON_MIN_LENGTH = 5;
export const REASON_MAX_LENGTH = 2000;

export const STATUS_OPTIONS: Array<{ value: IamUserStatus; label: string }> = [
  { value: "ACTIVE", label: IAM_USER_STATUS_LABELS.ACTIVE },
  { value: "INACTIVE", label: IAM_USER_STATUS_LABELS.INACTIVE },
  { value: "LOCKED", label: IAM_USER_STATUS_LABELS.LOCKED },
];

export type UserFormState = {
  displayName: string;
  phone: string;
  email: string;
  /** REQ-011: department_id — optional, "" nghĩa là không thuộc phòng ban nào. */
  departmentId: string;
  /** "" = chưa chọn. Thêm mới không chọn sẵn, để không lỡ cấp nhầm quyền. */
  roleId: string;
  /** Mục 14: vai trò kiêm nhiệm ngoài vai trò chính (multi-role). */
  additionalRoleIds: string[];
  scopeRef: string;
  effectiveFrom: string;
  effectiveTo: string;
  status: IamUserStatus;
  password: string;
  /** Yêu cầu nghiệp vụ: mọi lần sửa vai trò/quyền phải ghi lại lý do để truy vết. */
  reason: string;
};

export const EMPTY_FORM: UserFormState = {
  displayName: "",
  phone: "",
  email: "",
  departmentId: "",
  roleId: "",
  additionalRoleIds: [],
  scopeRef: "",
  effectiveFrom: "",
  effectiveTo: "",
  status: "ACTIVE",
  password: "",
  reason: "",
};

/**
 * Các ô nhập có chỗ hiển thị lỗi riêng, theo đúng thứ tự trên form để đưa con
 * trỏ tới ô lỗi đầu tiên. Lỗi server thuộc field nằm ngoài danh sách này sẽ rơi
 * về banner tổng — xem `resolveFormErrors`. Tên field ở dạng camelCase vì
 * `extractFieldErrors` đã chuyển snake_case của BE sang camelCase.
 */
export const USER_FORM_FIELDS = [
  "displayName",
  "email",
  "password",
  "phone",
  "roleId",
  "effectiveFrom",
  "effectiveTo",
  "reason",
] as const satisfies readonly (keyof UserFormState)[];

export type UserFormField = (typeof USER_FORM_FIELDS)[number];

/** Mã ô nhập trên form: displayName → iam-display-name. */
export function userFieldId(field: UserFormField): string {
  return `iam-${field.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
}
