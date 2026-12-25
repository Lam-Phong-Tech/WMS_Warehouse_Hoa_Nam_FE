import type { CSSProperties } from "react";
import { toast } from "sonner";

/** Thành công/thông tin chỉ cần liếc qua; lỗi/cảnh báo phải kịp đọc và xử lý. */
export const TOAST_DURATION = {
  success: 5000,
  info: 5000,
  warning: 8000,
  error: 8000,
} as const;

let installed = false;

/**
 * Sonner ngừng đếm khi trang bị ẩn (chuyển tab, cửa sổ khác che) nhưng animation
 * CSS vẫn trôi, nên lúc quay lại vòng đã hết mà toast còn đó. Ghi lại vị trí lúc
 * ẩn rồi đặt lại khi trang hiện; toast tới trong lúc ẩn thì đếm từ đầu.
 */
function keepCountdownInSync(): void {
  const countdowns = () =>
    (document.getAnimations?.() ?? []).filter(
      (animation) =>
        "animationName" in animation &&
        animation.animationName === "hn-toast-countdown",
    );
  let hiddenAt = new Map<Animation, Animation["currentTime"]>();
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      hiddenAt = new Map(countdowns().map((item) => [item, item.currentTime]));
      return;
    }
    for (const item of countdowns()) item.currentTime = hiddenAt.get(item) ?? 0;
    hiddenAt.clear();
  });
}

/**
 * Sonner chỉ nhận một `duration` cho cả Toaster, nên thời gian theo loại được
 * đặt ngay tại `toast.*`. Cùng con số đó đi vào `--hn-toast-duration` để vòng
 * đếm giờ (src/index.css) luôn khớp lúc toast thật sự tắt. Nơi gọi tự truyền
 * `duration` thì vẫn được giữ nguyên.
 */
export function installToastDefaults(): void {
  if (installed) return;
  installed = true;
  keepCountdownInSync();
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
