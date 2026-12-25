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
      duration: 5000,
      style: { "--hn-toast-duration": "5000ms" },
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

  it("trang bị ẩn thì vòng đếm giờ giữ nguyên chỗ, toast tới lúc ẩn đếm từ đầu", () => {
    installToastDefaults();
    const make = (animationName: string, currentTime: number) => ({
      animationName,
      currentTime,
    });
    const ring = make("hn-toast-countdown", 1200);
    const other = make("hn-spin", 700);
    let running = [ring, other];
    let hidden = false;
    Object.defineProperty(document, "getAnimations", {
      configurable: true,
      value: () => running,
    });
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => hidden,
    });
    const switchTo = (next: boolean) => {
      hidden = next;
      document.dispatchEvent(new Event("visibilitychange"));
    };

    switchTo(true);
    ring.currentTime = 5000;
    other.currentTime = 4500;
    const late = make("hn-toast-countdown", 3000);
    running = [ring, other, late];
    switchTo(false);

    expect(ring.currentTime).toBe(1200);
    expect(late.currentTime).toBe(0);
    expect(other.currentTime).toBe(4500);
    Reflect.deleteProperty(document, "getAnimations");
    Reflect.deleteProperty(document, "hidden");
  });
});
