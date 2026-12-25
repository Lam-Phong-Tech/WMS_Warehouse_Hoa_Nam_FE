import { describe, expect, it, vi } from "vitest";

const base = vi.hoisted(() => ({
  success: vi.fn(() => "id"),
  info: vi.fn(() => "id"),
  warning: vi.fn(() => "id"),
  error: vi.fn(() => "id"),
}));
vi.mock("sonner", () => ({ toast: { ...base } }));

import { toast } from "sonner";
import { installToastDefaults } from "./toast-defaults";

describe("installToastDefaults", () => {
  it("đặt thời gian theo loại, giữ duration nơi gọi truyền vào", () => {
    installToastDefaults();
    installToastDefaults();

    expect(toast.success("Đã lưu")).toBe("id");
    expect(base.success).toHaveBeenCalledTimes(1);
    expect(base.success).toHaveBeenCalledWith("Đã lưu", {
      duration: 3000,
      style: { "--hn-toast-duration": "3000ms" },
    });

    toast.error("Lỗi", { description: "Chi tiết", id: "a" });
    expect(base.error).toHaveBeenCalledWith("Lỗi", {
      description: "Chi tiết",
      id: "a",
      duration: 8000,
      style: { "--hn-toast-duration": "8000ms" },
    });

    // Tóm tắt thông báo hiện tới khi hàng đợi tự đóng: không có vòng đếm giờ.
    toast.info("5 thông báo mới", { duration: Infinity });
    expect(base.info).toHaveBeenCalledWith("5 thông báo mới", {
      duration: Infinity,
      style: { "--hn-toast-duration": "0ms", "--hn-toast-countdown": "none" },
    });
  });
});
