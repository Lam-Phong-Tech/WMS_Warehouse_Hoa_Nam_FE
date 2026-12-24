import { usePriceTextInput } from "@/shared/hooks/usePriceTextInput";

/** Ô đơn giá của dòng hàng: hiện dấu chấm hàng nghìn ngay khi gõ (`usePriceTextInput`). */
export function InboundPriceInput({
  value,
  onChange,
  disabled,
  placeholder,
  className = "wide",
  readOnly,
  onBlur,
  "aria-label": ariaLabel,
}: {
  value: string;
  onChange?: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  /** Bề rộng ô: "wide" cho tiền, trống cho số lượng và phần trăm. */
  className?: string;
  readOnly?: boolean;
  onBlur?: () => void;
  "aria-label": string;
}) {
  const input = usePriceTextInput(value, onChange);
  return (
    <input
      {...input}
      className={`hn-inbound-lines__in num ${className}`.trim()}
      inputMode="decimal"
      aria-label={ariaLabel}
      placeholder={placeholder}
      disabled={disabled}
      readOnly={readOnly}
      onFocus={(event) => event.target.select()}
      onBlur={onBlur}
    />
  );
}
