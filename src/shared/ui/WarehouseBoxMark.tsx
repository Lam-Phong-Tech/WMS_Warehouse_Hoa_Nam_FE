/**
 * Logo F1 của sidebar (chốt 16/12/2026): thùng hàng 3D nét trắng trên nền
 * vuông bo góc. Màu nền đổi theo kho đang chọn ở menu chọn kho.
 *
 * Chỉ dùng ở sidebar. Favicon/PWA/màn đăng nhập vẫn dùng BrandMark
 * (`/favicon.svg`) — đổi chúng cần sinh lại PNG PWA, là việc riêng.
 */
export function WarehouseBoxMark({
  size = 30,
  color,
  className,
}: {
  size?: number;
  color: string;
  className?: string;
}) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 40 40"
      aria-hidden="true"
      focusable="false"
      style={{ display: "block", flexShrink: 0 }}
    >
      <rect width="40" height="40" rx="8" fill={color} />
      <path
        d="M20 8 L31 14 V26 L20 32 L9 26 V14 Z M9 14 L20 20 L31 14 M20 20 V32"
        fill="none"
        stroke="#fff"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}
