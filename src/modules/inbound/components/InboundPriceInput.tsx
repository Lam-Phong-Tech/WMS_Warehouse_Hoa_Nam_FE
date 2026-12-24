import { usePriceTextInput } from "@/shared/hooks/usePriceTextInput";

/** Ô đơn giá của dòng hàng: hiện dấu chấm hàng nghìn ngay khi gõ (`usePriceTextInput`). */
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
  const input = usePriceTextInput(value, onChange);
  return (
    <input
      {...input}
      className="hn-inbound-lines__in num wide"
      inputMode="decimal"
      aria-label={ariaLabel}
      placeholder={placeholder}
      disabled={disabled}
    />
  );
}
