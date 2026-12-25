import "./notification-glyph.css";

/** Hai dấu tích của nút "Đọc hết"; dấu sau lấy màu từ `--read-all-back`. */
export function ReadAllIcon() {
  return (
    <svg className="read-all-icon" viewBox="0 0 32 32" aria-hidden="true">
      <path className="is-back" d="m2.5 17 6 6L20 10" />
      <path d="m13.5 21 2 2L28.5 9.5" />
    </svg>
  );
}
