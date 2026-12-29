import type { ReactNode } from "react";
import { useT } from "@/shared/i18n/useT";
import { UiAutocomplete, UiTextField } from "@/shared/ui";
import type { InboundSupplierOption } from "@/modules/inbound/hooks/use-inbound-supplier-search";
import "./inbound-supplier-fields.css";

/** Nhà cung cấp đang gắn trên phiếu; đọc từ phiếu đã lưu thì chỉ có mã và tên. */
export type SupplierChoice = Pick<
  InboundSupplierOption,
  "value" | "code" | "name"
> &
  Partial<InboundSupplierOption>;

const COLUMN_TEMPLATE =
  "120px minmax(180px, 2fr) 120px minmax(200px, 2fr) 120px 140px";
const TABLE_WIDTH = 1000;

/** Hai ô "Nhà cung cấp (Mã đối tượng)" và "Tên đối tượng"; menu chọn là bảng sáu cột như MISA. */
export function InboundSupplierFields({
  value,
  options,
  onChange,
  onSearch,
  loading,
  required = false,
  disabled = false,
  error = false,
  helperText,
  placeholder,
  noOptionsText,
  renderField,
}: {
  value: SupplierChoice | null;
  options: InboundSupplierOption[];
  onChange: (choice: SupplierChoice | null) => void;
  onSearch: (keyword: string) => void;
  loading?: boolean;
  required?: boolean;
  disabled?: boolean;
  error?: boolean;
  helperText?: ReactNode;
  placeholder?: string;
  noOptionsText?: ReactNode;
  /** Khung chứa của từng ô, theo lưới của form đang dùng. */
  renderField: (field: ReactNode) => ReactNode;
}) {
  const t = useT();
  const rows: SupplierChoice[] =
    value && !options.some((row) => row.value === value.value)
      ? [value, ...options]
      : options;
  return (
    <>
      {renderField(
        <UiAutocomplete
          label={t("inbound.draft.supplierCode")}
          required={required}
          disableClearable={required}
          value={value?.value ?? null}
          onChange={(next) => {
            onChange(rows.find((row) => row.value === next) ?? null);
            // Chọn xong thì lần mở sau hiện lại cả danh sách, không giữ từ khóa cũ.
            onSearch("");
          }}
          options={rows.map((row) => ({
            value: row.value,
            label: row.code || t("inbound.draft.supplierNoCode"),
            description: row.name,
            cells: [
              row.taxCode ?? "",
              row.address ?? "",
              row.phone ?? "",
              t(
                row.isCustomer
                  ? "inbound.draft.supplierTypeBoth"
                  : "inbound.draft.supplierTypeVendor",
              ),
            ],
          }))}
          columns={[
            t("inbound.draft.supplierColCode"),
            t("inbound.draft.supplierName"),
            t("inbound.draft.supplierColTax"),
            t("inbound.draft.supplierColAddress"),
            t("inbound.draft.supplierColPhone"),
            t("inbound.draft.supplierColType"),
          ]}
          columnTemplate={COLUMN_TEMPLATE}
          menuMinWidth={TABLE_WIDTH}
          menuClassName="hn-supplier-menu"
          labelOnly
          filterMode="server"
          onInputChange={onSearch}
          loading={loading}
          disabled={disabled}
          error={error}
          helperText={helperText}
          placeholder={placeholder}
          noOptionsText={noOptionsText}
        />,
      )}
      {renderField(
        <UiTextField
          label={t("inbound.draft.supplierName")}
          fullWidth
          value={value?.name ?? ""}
          helperText={t("inbound.draft.supplierNameAuto")}
          disabled={disabled}
          slotProps={{ htmlInput: { readOnly: true } }}
        />,
      )}
    </>
  );
}
