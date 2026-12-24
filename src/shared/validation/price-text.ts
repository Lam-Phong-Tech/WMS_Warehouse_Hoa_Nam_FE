/** "1250000.5" → "1.250.000,5" (kiểu Việt Nam: chấm hàng nghìn, phẩy phần lẻ). */
export function formatPriceText(raw: string): string {
  const [whole, ...rest] = raw.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return rest.length ? `${grouped},${rest.join("")}` : grouped;
}

/** Chữ người dùng gõ → chuỗi số thuần; tối đa 4 số lẻ như cột đơn giá của CSDL. */
export function parsePriceText(text: string): string {
  const [whole, ...rest] = text.replace(/[^\d,]/g, "").split(",");
  const digits = whole.replace(/^0+(?=\d)/, "");
  return rest.length ? `${digits || "0"}.${rest.join("").slice(0, 4)}` : digits;
}
