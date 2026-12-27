import Cookies from "js-cookie";

/**
 * DẤU HIỆU "trình duyệt này đã đăng nhập" — không phải credential, không có thông tin
 * người dùng, chỉ là số `1`.
 *
 * Phiên thật là cookie HttpOnly `wms_refresh_token` mà JavaScript không đọc được. Dấu
 * hiệu này cho trang công khai (/login) biết có đáng gọi `/auth/refresh` để khôi phục
 * phiên hay không; máy chủ vẫn là nơi quyết định phiên còn hiệu lực.
 *
 * Trước 27/12/2026 vai trò này do cookie `erp-auth` giữ, kèm cả hồ sơ người dùng. Hồ sơ
 * của tài khoản nhiều quyền vượt ~4KB nên trình duyệt lặng lẽ bỏ lần ghi, và /login hiện
 * form dù vẫn còn phiên. Đừng đưa hồ sơ hay quyền trở lại đây: chúng lấy từ máy chủ sau
 * mỗi lần refresh và chỉ nằm trong bộ nhớ.
 */
export const SESSION_HINT_COOKIE = "hn-session-hint";

const LEGACY_PROFILE_COOKIE = "erp-auth";

/** Bằng thời hạn mặc định của refresh token (BE `REFRESH_TOKEN_TTL_MINUTES` = 14 ngày). */
const SESSION_HINT_DAYS = 14;

export function hasSessionHint(): boolean {
  return Cookies.get(SESSION_HINT_COOKIE) === "1";
}

/** Gọi khi máy chủ vừa cấp phiên; refresh token xoay vòng nên hạn cũng tính lại từ đầu. */
export function rememberSessionHint(): void {
  Cookies.set(SESSION_HINT_COOKIE, "1", {
    expires: SESSION_HINT_DAYS,
    sameSite: "Lax",
    secure:
      typeof window !== "undefined" && window.location.protocol === "https:",
    path: "/",
  });
}

export function clearSessionHint(): void {
  Cookies.remove(SESSION_HINT_COOKIE, { path: "/" });
}

/** Dọn hồ sơ người dùng mà các bản cũ để lại trên máy dùng chung. */
export function removeLegacyProfileCookie(): void {
  Cookies.remove(LEGACY_PROFILE_COOKIE, { path: "/" });
}
