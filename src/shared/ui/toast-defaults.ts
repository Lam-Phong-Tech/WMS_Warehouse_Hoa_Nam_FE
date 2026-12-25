import type { CSSProperties } from "react";
import { toast } from "sonner";

/** Thành công/thông tin chỉ cần liếc qua; lỗi/cảnh báo phải kịp đọc và xử lý. */
export const TOAST_DURATION = {
  success: 3000,
  info: 3000,
  warning: 8000,
  error: 8000,
} as const;

let installed = false;

/**
 * Sonner chỉ nhận một `duration` cho cả Toaster, nên thời gian theo loại được
 * đặt ngay tại `toast.*`. Cùng con số đó đi vào `--hn-toast-duration` để vòng
 * đếm giờ (src/index.css) luôn khớp lúc toast thật sự tắt. Nơi gọi tự truyền
 * `duration` thì vẫn được giữ nguyên.
 */
export function installToastDefaults(): void {
  if (installed) return;
  installed = true;
  for (const type of ["success", "info", "warning", "error"] as const) {
    const show = toast[type];
    toast[type] = (message, data) => {
      const duration = data?.duration ?? TOAST_DURATION[type];
      const timing = {
        "--hn-toast-duration": Number.isFinite(duration)
          ? `${duration}ms`
          : "0ms",
        ...(Number.isFinite(duration)
          ? {}
          : { "--hn-toast-countdown": "none" }),
      } as CSSProperties;
      return show(message, {
        ...data,
        duration,
        style: { ...timing, ...data?.style },
      });
    };
  }
}
