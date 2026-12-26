/**
 * Chốt chỗ MUI chèn style: ngay SAU CSS toàn cục, TRƯỚC mọi CSS nạp theo trang.
 *
 * VÌ SAO: mặc định MUI chèn style vào cuối <head> ở lần render đầu tiên. Bấm menu
 * thì CSS của trang nạp sau nên thắng; F5 tại trang thì CSS của trang có khi nạp
 * trước nên thua. Cùng một ô mà cỡ chữ, lề, màu khác nhau tùy cách mở trang.
 *
 * Thẻ mốc do `@mui/styled-engine` tạo khi được import (ở đầu <head>); gọi hàm này ở
 * main.tsx trước khi nạp chunk trang nào. Dùng cùng `StyledEngineProvider injectFirst`.
 */
export function pinEmotionInsertionPoint(): void {
  const marker = document.querySelector('meta[name="emotion-insertion-point"]');
  if (marker) document.head.append(marker);
}
