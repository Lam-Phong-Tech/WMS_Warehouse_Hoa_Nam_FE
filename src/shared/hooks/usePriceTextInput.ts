import {
  useLayoutEffect,
  useReducer,
  useRef,
  type ChangeEvent,
  type RefObject,
} from "react";
import {
  formatPriceText,
  parsePriceText,
} from "@/shared/validation/price-text";

/**
 * Ô tiền: gõ tới đâu tự thêm dấu chấm hàng nghìn tới đó (1.250.000), phần lẻ dùng
 * dấu phẩy. `value`/`onChange` là chuỗi số thuần ("1250000.5"); chỉ phần hiển thị
 * có dấu chấm. Con trỏ được giữ đúng chỗ khi sửa giữa số.
 */
export function usePriceTextInput(
  value: string,
  onChange?: (next: string) => void,
): {
  ref: RefObject<HTMLInputElement | null>;
  value: string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
} {
  const ref = useRef<HTMLInputElement>(null);
  /** Số ký tự có nghĩa (chữ số, dấu phẩy) bên trái con trỏ, để đặt lại sau khi thêm dấu chấm. */
  const caret = useRef<number | null>(null);
  // Gõ ký tự bị loại thì giá trị không đổi; vẫn vẽ lại để con trỏ không nhảy về cuối.
  const [, rerender] = useReducer((count: number) => count + 1, 0);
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
  return {
    ref,
    value: formatPriceText(value),
    onChange: (event) => {
      const el = event.target;
      caret.current = el.value
        .slice(0, el.selectionStart ?? el.value.length)
        .replace(/[^\d,]/g, "").length;
      onChange?.(parsePriceText(el.value));
      rerender();
    },
  };
}
