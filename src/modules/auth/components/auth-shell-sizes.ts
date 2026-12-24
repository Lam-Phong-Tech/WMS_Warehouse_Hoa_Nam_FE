/**
 * Kích thước của khung đăng nhập / xác nhận phiên, co theo CHIỀU CAO màn hình để cả
 * trang nằm gọn trong một màn ở desktop và tablet (không phải cuộn).
 *
 * Điện thoại giữ cỡ cố định. Các phần tử con chỉ dùng biến `--auth-*`, không tự đặt cỡ
 * theo breakpoint, để đổi một chỗ là mọi màn auth cùng đổi.
 */
const SHORT_SCREEN = 585;
const TALL_SCREEN = 950;

/** `min` ở màn thấp, `max` ở màn cao, ở giữa thì nội suy theo chiều cao. */
function fluid(min: number, max: number) {
  const slope = (max - min) / (TALL_SCREEN - SHORT_SCREEN);
  return `clamp(${min}px, calc(${min}px + (var(--auth-vh) - ${SHORT_SCREEN}px) * ${slope.toFixed(4)}), ${max}px)`;
}

export const AUTH_SHELL_SIZES = {
  // 100dvh trừ thanh địa chỉ của trình duyệt tablet; máy cũ dùng 100vh.
  "--auth-vh": "100vh",
  "@supports (height: 100dvh)": { "--auth-vh": "100dvh" },
  "--auth-card-w": "500px",
  "--auth-card-y": "26px",
  "--auth-card-x": "23px",
  "--auth-brand": "22px",
  "--auth-brand-gap": "18px",
  "--auth-title": "22px",
  "--auth-subtitle": "15px",
  "--auth-head-gap": "24px",
  "--auth-label": "15px",
  "--auth-field-h": "54px",
  "--auth-input": "16px",
  "--auth-button-h": "56px",
  "--auth-button": "17px",
  "--auth-gap": "16px",
  "--auth-recovery-gap": "16px",
  "--auth-session-gap": "16px",
  "--auth-note-y": "16px",
  "--auth-note-text": "14px",
  "--auth-avatar": "64px",
  "--auth-line-gap": "18px",
  "--auth-row-gap": "10px",
  "--auth-name": "16px",
  "--auth-meta": "15px",
  "@media (min-width:576px)": {
    "--auth-card-w": fluid(500, 580),
    "--auth-card-y": fluid(20, 40),
    "--auth-card-x": fluid(36, 48),
    "--auth-brand": fluid(22, 28),
    "--auth-brand-gap": fluid(10, 24),
    // Tối đa 36px để "Xác nhận phiên đăng nhập" luôn nằm một dòng trong thẻ.
    "--auth-title": `min(${fluid(28, 36)}, 5.4vw)`,
    "--auth-subtitle": fluid(15, 18),
    "--auth-head-gap": fluid(12, 30),
    "--auth-label": fluid(14, 17),
    "--auth-field-h": fluid(44, 60),
    "--auth-input": fluid(16, 18),
    "--auth-button-h": fluid(46, 62),
    "--auth-button": fluid(17, 20),
    "--auth-gap": fluid(8, 18),
    "--auth-recovery-gap": fluid(12, 30),
    "--auth-session-gap": fluid(10, 28),
    "--auth-note-y": fluid(10, 20),
    "--auth-note-text": fluid(14, 16),
    "--auth-avatar": fluid(56, 80),
    "--auth-line-gap": fluid(12, 26),
    "--auth-row-gap": "20px",
    "--auth-name": fluid(19, 23),
    "--auth-meta": fluid(15, 18),
  },
} as const;
