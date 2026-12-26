import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/shared/api/http", () => ({
  http: { get: vi.fn(), post: vi.fn(), getPage: vi.fn() },
}));

import { http } from "@/shared/api/http";
import {
  changeIamUserRoles,
  createIamRoleWithPermissions,
} from "./iam.service";

const current = {
  role_id: "role-a",
  scope_ref: "warehouse-1",
  effective_from: "2026-01-01T00:00:00+07:00",
  effective_to: "2026-12-31T23:59:59+07:00",
};

describe("changeIamUserRoles", () => {
  beforeEach(() => {
    vi.mocked(http.post).mockReset().mockResolvedValue({});
    vi.mocked(http.get).mockReset();
    vi.mocked(http.get).mockResolvedValue({
      user_id: "user-1",
      roles: [
        {
          role_id: "role-a",
          role_code: "A",
          role_name: "A",
          status: "ACTIVE",
          pivot: { ...current, role_id: undefined },
        },
      ],
    });
  });

  it("đọc bản mới nhất và gửi lại đủ vai trò kèm phạm vi, thời hạn đang có", async () => {
    await changeIamUserRoles(
      "user-1",
      (roles) => [...roles, { role_id: "role-b", scope_ref: "warehouse-1" }],
      "Kiêm nhiệm thêm",
    );
    expect(http.get).toHaveBeenCalledWith("/users/user-1");
    expect(http.post).toHaveBeenCalledWith("/users/user-1/roles", {
      roles: [current, { role_id: "role-b", scope_ref: "warehouse-1" }],
      reason: "Kiêm nhiệm thêm",
    });
  });

  it("không gửi gì khi vai trò không đổi", async () => {
    await changeIamUserRoles("user-1", (roles) => roles, "Không đổi gì");
    expect(http.post).not.toHaveBeenCalled();
  });
});

describe("createIamRoleWithPermissions", () => {
  const payload = { role_code: "NEW", role_name: "Mới" };
  beforeEach(() => vi.mocked(http.post).mockReset());

  it("vẫn trả vai trò đã tạo khi bước gán quyền lỗi", async () => {
    const failure = new Error("offline");
    vi.mocked(http.post)
      .mockResolvedValueOnce({ role_id: "role-new" })
      .mockRejectedValueOnce(failure);
    await expect(
      createIamRoleWithPermissions(payload, ["p-1"], "Cấp quyền ban đầu"),
    ).resolves.toEqual({
      role: { role_id: "role-new" },
      permissionsError: failure,
    });
  });

  it("chỉ gọi một lần khi chưa chọn quyền nào", async () => {
    vi.mocked(http.post).mockResolvedValue({ role_id: "role-new" });
    await createIamRoleWithPermissions(payload, [], "Cấp quyền ban đầu");
    expect(http.post).toHaveBeenCalledTimes(1);
  });
});
