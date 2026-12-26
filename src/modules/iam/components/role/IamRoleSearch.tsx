import { useT } from "@/shared/i18n/useT";
import { UiIcon, UiTextField } from "@/shared/ui";

/** Ô tìm có nút xóa, cùng kiểu với ô tìm của các danh sách. */
export function IamRoleSearch({
  id,
  label,
  value,
  onChange,
}: {
  id?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const t = useT();
  return (
    <div className="hn-inbound-search-field">
      <UiIcon name="search" />
      <UiTextField
        id={id}
        fullWidth
        value={value}
        placeholder={label}
        slotProps={{ htmlInput: { "aria-label": label, maxLength: 200 } }}
        onChange={(event) => onChange(event.target.value)}
      />
      {value ? (
        <button
          type="button"
          className="hn-inbound-search-clear"
          aria-label={t("shared.table.clearSearch")}
          onClick={() => onChange("")}
        >
          <UiIcon name="cross-small" size="sm" />
        </button>
      ) : null}
    </div>
  );
}

/** Lọc nhanh vài lựa chọn, bấm một lần là áp dụng. */
export function IamRoleSegments<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="hn-iam-role-segments" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
