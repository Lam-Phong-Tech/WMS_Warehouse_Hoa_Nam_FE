import { useLayoutEffect, useRef } from "react";
import { formatPriceText, parsePriceText } from "./inbound-price-text";

/**
 * Ô đơn giá: gõ tới đâu tự thêm dấu chấm hàng nghìn tới đó (1.250.000), phần lẻ dùng
 * dấu phẩy. `value`/`onChange` là chuỗi số thuần ("1250000.5") như state của dòng hàng.
 */
export function InboundPriceInput({
  value,
  onChange,
  disabled,
  placeholder,
  "aria-label": ariaLabel,
}: {
  value: string;
  onChange?: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  "aria-label": string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  /** Số ký tự có nghĩa (chữ số, dấu phẩy) bên trái con trỏ, để đặt lại sau khi thêm dấu chấm. */
  const caret = useRef<number | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (caret.current === null || !el) return;
    let left = caret.current;
    let position = 0;
    while (left > 0 && position < el.value.length) {
      if (el.value[position] !== ".") left -= 1;
      position += 1;
    }
    el.setSelectionRange(position, position);
    caret.current = null;
  });
  return (
    <input
      ref={ref}
      className="hn-inbound-lines__in num wide"
      inputMode="decimal"
      aria-label={ariaLabel}
      value={formatPriceText(value)}
      placeholder={placeholder}
      disabled={disabled}
      onChange={(event) => {
        const el = event.target;
        caret.current = el.value
          .slice(0, el.selectionStart ?? el.value.length)
          .replace(/[^\d,]/g, "").length;
        onChange?.(parsePriceText(el.value));
      }}
    />
  );
}
