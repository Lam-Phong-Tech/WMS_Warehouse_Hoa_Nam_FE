/**
 * Kích thước của khung đăng nhập / xác nhận phiên, co theo CHIỀU CAO màn hình để cả
 * trang nằm gọn trong một màn ở desktop và tablet (không phải cuộn).
 *
 * Ba bố cục: điện thoại (giữ cỡ cố định), tablet dọc (ảnh trên, thẻ dưới) và chia đôi
 * (desktop, tablet ngang). Các phần tử con chỉ dùng biến `--auth-*`, không tự đặt cỡ
 * theo breakpoint, để đổi một chỗ là mọi màn auth cùng đổi.
 */
export const AUTH_SPLIT =
  "@media (min-width:1280px), (min-width:900px) and (orientation:landscape)";

/** `min` khi `room` ≤ `from`, `max` khi `room` ≥ `to`, ở giữa thì nội suy. */
function fluid(
  room: string,
  min: number,
  max: number,
  from: number,
  to: number,
) {
  const slope = (max - min) / (to - from);
  return `clamp(${min}px, calc(${min}px + (${room} - ${from}px) * ${slope.toFixed(4)}), ${max}px)`;
}
// Tablet dọc: chỉ còn phần chiều cao dưới ảnh.
const portrait = (min: number, max: number) =>
  fluid("(var(--auth-vh) - var(--auth-hero))", min, max, 570, 900);
const split = (min: number, max: number) =>
  fluid("var(--auth-vh)", min, max, 585, 900);

export const AUTH_SHELL_SIZES = {
  // 100dvh trừ thanh địa chỉ của trình duyệt tablet; máy cũ dùng 100vh.
  "--auth-vh": "100vh",
  "@supports (height: 100dvh)": { "--auth-vh": "100dvh" },
  "--auth-hero": "clamp(240px, 57vw, 580px)",
  "--auth-overlap": "30px",
  "--auth-card-y": "30px",
  "--auth-card-x": "23px",
  "--auth-title": "32px",
  "--auth-subtitle": "16px",
  "--auth-head-gap": "24px",
  "--auth-label": "15px",
  "--auth-field-h": "54px",
  "--auth-input": "16px",
  "--auth-button-h": "56px",
  "--auth-button": "17px",
  "--auth-gap": "16px",
  "--auth-recovery-gap": "16px",
  "--auth-session-gap": "22px",
  "--auth-note-y": "20px",
  "--auth-note-text": "14px",
  "--auth-avatar": "80px",
  "--auth-line-gap": "24px",
  "--auth-row-gap": "16px",
  "--auth-name": "20px",
  "--auth-meta": "16px",
  "--auth-footer-gap": "60px",
  "@media (min-width:576px)": {
    // Chữ in sẵn trong ảnh kết thúc ở 47% bề ngang, nên thẻ không được lên quá mức đó.
    "--auth-hero": `clamp(240px, calc(51vw + clamp(0px, (var(--auth-vh) - 1100px) * 0.4, 6vw)), 580px)`,
    "--auth-overlap": portrait(12, 45),
    "--auth-card-y": portrait(22, 46),
    "--auth-card-x": "clamp(36px, 7vw, 62px)",
    "--auth-title": portrait(32, 50),
    "--auth-subtitle": portrait(17, 23),
    "--auth-head-gap": portrait(14, 46),
    "--auth-label": portrait(16, 22),
    "--auth-field-h": portrait(50, 80),
    "--auth-input": portrait(17, 22),
    "--auth-button-h": portrait(52, 74),
    "--auth-button": portrait(18, 25),
    "--auth-gap": portrait(10, 28),
    "--auth-recovery-gap": portrait(12, 28),
    "--auth-session-gap": portrait(12, 40),
    "--auth-note-y": portrait(12, 26),
    "--auth-note-text": portrait(15, 20),
    "--auth-avatar": portrait(64, 80),
    "--auth-line-gap": portrait(14, 40),
    "--auth-row-gap": "24px",
    "--auth-name": portrait(20, 23),
    "--auth-meta": portrait(16, 19),
    "--auth-footer-gap": portrait(12, 60),
  },
  [AUTH_SPLIT]: {
    "--auth-card-y": split(18, 40),
    "--auth-card-x": "clamp(26px, 2.8vw, 40px)",
    // Chặn thêm theo bề ngang để tiêu đề nằm một dòng ở tablet ngang 1024.
    "--auth-title": `min(${split(28, 40)}, 2.6vw)`,
    "--auth-subtitle": `min(${split(15, 19)}, 1.4vw)`,
    "--auth-head-gap": split(12, 30),
    "--auth-label": split(14, 17),
    "--auth-field-h": split(44, 62),
    "--auth-input": split(16, 18),
    "--auth-button-h": split(46, 64),
    "--auth-button": split(17, 20),
    "--auth-gap": split(8, 18),
    "--auth-recovery-gap": split(12, 34),
    "--auth-session-gap": split(10, 28),
    "--auth-note-y": split(10, 20),
    "--auth-note-text": split(14, 16),
    "--auth-avatar": split(56, 80),
    "--auth-line-gap": split(12, 26),
    "--auth-row-gap": "clamp(14px, 1.7vw, 24px)",
    "--auth-name": `min(${split(19, 23)}, 1.75vw)`,
    "--auth-meta": split(15, 19),
    "--auth-page-top": split(58, 96),
    "--auth-page-bottom": split(44, 80),
    "--auth-footer-bottom": split(12, 42),
  },
} as const;
