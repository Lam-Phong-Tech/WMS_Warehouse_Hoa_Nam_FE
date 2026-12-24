import { UiSelect, UiTextField } from "@/shared/ui";
import type { InboundMisaAccount } from "@/modules/inbound/services/inboundMisaService";

/** Chọn trong danh mục tài khoản MISA; chưa đọc được danh mục thì gõ số tài khoản. */
export function MisaAccountInput({
  id,
  label,
  accounts,
  value,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  accounts: Array<Pick<InboundMisaAccount, "number" | "name">>;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  if (accounts.length === 0) {
    return (
      <UiTextField
        id={id}
        fullWidth
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  }
  const options = accounts.map((row) => ({
    value: row.number,
    label: `${row.number} · ${row.name}`,
  }));
  return (
    <UiSelect
      id={id}
      fullWidth
      searchable
      // Tài khoản bắt buộc: xóa ô thì giữ nguyên giá trị đang có.
      clearValue={value}
      aria-label={label}
      value={value}
      disabled={disabled}
      options={
        accounts.some((row) => row.number === value)
          ? options
          : [{ value, label: value }, ...options]
      }
      onChange={onChange}
    />
  );
}
