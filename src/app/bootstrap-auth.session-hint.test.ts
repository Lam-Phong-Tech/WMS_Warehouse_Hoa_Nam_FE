import Cookies from "js-cookie";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { refreshMock } = vi.hoisted(() => ({ refreshMock: vi.fn() }));

vi.mock("@/modules/auth/services/auth.service", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  authService: { refresh: refreshMock },
}));

const HINT = "hn-session-hint";

/** Hồ sơ nhiều quyền: dạng JSON trong cookie dài hơn giới hạn ~4KB của trình duyệt. */
const LARGE_PROFILE = {
  id: "u-admin",
  email: "operator@example.test",
  display_name: "Kho",
  username: "kho",
  roles: [
    {
      role_id: "r1",
      role_code: "SUPER_ADMIN",
      role_name: "Admin",
      scope_ref: null,
    },
  ],
  permissions: Array.from({ length: 200 }, (_, i) => `fixture.permission.${i}`),
  warehouse_scope_ids: [],
};

/**
 * Mở /login khi vẫn còn phiên phải khôi phục phiên, không hiện form.
 *
 * Mỗi test nạp module mới để store trong bộ nhớ trống đúng như lúc vừa tải trang, còn
 * cookie thì mang dấu hiệu của lần đăng nhập trước.
 */
describe("bootstrapAuth · dấu hiệu phiên trên trang công khai", () => {
  let originalPathname: string;

  beforeEach(() => {
    vi.resetModules();
    refreshMock.mockReset();
    originalPathname = window.location.pathname;
    (window.location as { pathname: string }).pathname = "/login";
    Cookies.set(HINT, "1", { path: "/" });
  });

  afterEach(() => {
    (window.location as { pathname: string }).pathname = originalPathname;
    Cookies.remove(HINT, { path: "/" });
    Cookies.remove("erp-auth", { path: "/" });
  });

  it("còn phiên, hồ sơ lớn: khôi phục đăng nhập và lần mở /login sau vẫn khôi phục được", async () => {
    refreshMock.mockResolvedValue({
      access_token: "restored-token",
      user: LARGE_PROFILE,
    });

    for (let load = 1; load <= 2; load += 1) {
      vi.resetModules();
      const { bootstrapAuth } = await import("@/app/bootstrap-auth");
      const { useAuthStore } = await import("@/shared/store/auth.store");
      expect(useAuthStore.getState().user).toBeNull();

      await bootstrapAuth();

      expect(refreshMock).toHaveBeenCalledTimes(load);
      expect(useAuthStore.getState().isAuthenticated).toBe(true);
      expect(useAuthStore.getState().permissionCodes).toHaveLength(200);
      expect(Cookies.get(HINT)).toBe("1");
    }
    expect(document.cookie).not.toContain("operator");
    expect(document.cookie).not.toContain("fixture.permission");
  });

  it("máy chủ báo hết phiên: xoá dấu hiệu để lần sau không gọi thừa", async () => {
    refreshMock.mockRejectedValue({ response: { status: 401 } });
    const { bootstrapAuth } = await import("@/app/bootstrap-auth");

    await bootstrapAuth();
    await bootstrapAuth();

    expect(refreshMock).toHaveBeenCalledTimes(1);
    expect(Cookies.get(HINT)).toBeUndefined();
  });

  it("lỗi mạng: giữ dấu hiệu để còn thử lại", async () => {
    refreshMock.mockRejectedValue(new Error("Network Error"));
    const { bootstrapAuth } = await import("@/app/bootstrap-auth");

    await bootstrapAuth();

    expect(Cookies.get(HINT)).toBe("1");
  });

  it("máy sạch mở /login: không gọi refresh nào", async () => {
    Cookies.remove(HINT, { path: "/" });
    const { bootstrapAuth } = await import("@/app/bootstrap-auth");

    await bootstrapAuth();

    expect(refreshMock).not.toHaveBeenCalled();
    expect(Cookies.get(HINT)).toBeUndefined();
  });

  it("dọn cookie hồ sơ của bản cũ", async () => {
    Cookies.set(
      "erp-auth",
      JSON.stringify({ state: { user: { email: "old@example.test" } } }),
      { path: "/" },
    );
    refreshMock.mockRejectedValue(new Error("Network Error"));
    const { bootstrapAuth } = await import("@/app/bootstrap-auth");

    await bootstrapAuth();

    expect(Cookies.get("erp-auth")).toBeUndefined();
  });
});
