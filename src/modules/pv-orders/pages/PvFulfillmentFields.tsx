/** Ô nhập dùng chung của trang Điểm nhận & giao hàng: nhãn trên, ô dưới. */
import { useId, type ReactNode } from "react";
import { UiFormField, UiTextField, type UiTextFieldProps } from "@/shared/ui";
import { normalizeTime } from "./pv-fulfillment-form";

export function LabeledField({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  /** Đặt `id` cho ô nhập để nhãn trỏ tới. */
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <UiFormField label={label} htmlFor={id} required={required}>
      {children(id)}
    </UiFormField>
  );
}

/** Giờ 24h gõ tay; rời ô thì chuẩn hóa "8" hoặc "800" thành "08:00". */
export function TimeField({
  value,
  onChange,
  ariaLabel,
  ...rest
}: Omit<UiTextFieldProps, "value" | "onChange"> & {
  value: string;
  onChange: (value: string) => void;
  ariaLabel?: string;
}) {
  return (
    <UiTextField
      {...rest}
      value={value}
      placeholder="--:--"
      onChange={(event) => onChange(event.target.value)}
      onBlur={() => onChange(normalizeTime(value))}
      slotProps={{
        htmlInput: {
          maxLength: 5,
          inputMode: "numeric",
          "aria-label": ariaLabel,
        },
      }}
    />
  );
}
