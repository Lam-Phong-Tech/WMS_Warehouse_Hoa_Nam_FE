import dayjs from "dayjs";
import { Box, UiFormField, UiVuexyDateField } from "@/shared/ui";
import { ActionIconButton } from "@/shared/components/actions";
import { usePromotionCopy } from "@/modules/master-data/components/promotion-copy";

/** Ô ngày của chứng từ; có `time` thì chọn cả giờ. Ô không bắt buộc có nút xóa. */
export function VoucherDateField({
  label,
  value,
  time,
  required,
  error,
  disabled,
  onChange,
}: {
  label: string;
  /** YYYY-MM-DD, trống là chưa chọn. */
  value: string;
  time?: string;
  required?: boolean;
  error?: string;
  disabled: boolean;
  onChange: (value: string, time: string) => void;
}) {
  const copy = usePromotionCopy();
  return (
    <UiFormField
      label={label}
      required={required}
      error={Boolean(error)}
      helperText={error}
    >
      <Box className="hn-inbound-draft__date" aria-invalid={Boolean(error)}>
        <UiVuexyDateField
          aria-label={label}
          field="inbound-sales-date"
          value={value ? dayjs(`${value}T${time || "00:00:00"}`) : null}
          format={time ? "DD/MM/YYYY HH:mm:ss" : "DD/MM/YYYY"}
          withTime={time !== undefined}
          showToday
          disabled={disabled}
          onChange={(next) =>
            onChange(
              next?.format("YYYY-MM-DD") ?? "",
              next?.format("HH:mm:ss") ?? "",
            )
          }
        />
        {value && !disabled && !required ? (
          <ActionIconButton
            kind="close"
            className="hn-inbound-draft__date-clear"
            label={copy(`Xóa ${label}`, `Clear ${label}`)}
            onClick={() => onChange("", "")}
          />
        ) : null}
      </Box>
    </UiFormField>
  );
}
