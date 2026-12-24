/**
 * UiPriceField — ô nhập TIỀN: như `UiNumberField` nhưng hiện dấu chấm hàng nghìn
 * ngay khi gõ và sau khi gõ xong (100.000), phần lẻ dùng dấu phẩy (1.250,5).
 *
 * `value`/`onChange` vẫn là chuỗi số thuần ("100000"), nên màn hình validate bằng
 * `checkNumber(value, rule)` và gửi API y như `UiNumberField`.
 */
import type { ChangeEvent } from "react";
import TextField from "@mui/material/TextField";
import { usePriceTextInput } from "@/shared/hooks/usePriceTextInput";
import {
  numberInputMode,
  sanitizeNumberTyping,
} from "@/shared/validation/number-rules";
import type { UiNumberFieldProps } from "./UiNumberField";

export function UiPriceField({
  value,
  onChange,
  rule,
  slotProps,
  ...rest
}: UiNumberFieldProps) {
  const input = usePriceTextInput(value, (next) =>
    onChange(sanitizeNumberTyping(next, rule)),
  );
  const htmlInputProps =
    slotProps && "htmlInput" in slotProps && slotProps.htmlInput
      ? (slotProps.htmlInput as Record<string, unknown>)
      : {};
  return (
    <TextField
      size="small"
      {...rest}
      type="text"
      value={input.value}
      onChange={(event) =>
        input.onChange(event as ChangeEvent<HTMLInputElement>)
      }
      inputRef={input.ref}
      autoComplete="off"
      slotProps={{
        ...slotProps,
        htmlInput: {
          inputMode: numberInputMode(rule),
          ...htmlInputProps,
        },
      }}
    />
  );
}
