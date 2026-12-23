import type { MasterStatus } from "@/modules/master-data/types/mvp-master.types";
import { useT } from "@/shared/i18n/useT";
import { Grid, MenuItem, UiAddressField, UiTextField } from "@/shared/ui";
import { WarehouseDocPrefixHint } from "./WarehouseDocPrefixHint";
import { statusOptions, type WarehouseFormValues } from "./warehouse-form";

/** Các ô nhập của kho, dùng chung cho form Thêm và form Sửa để hai form luôn giống nhau. */
export function WarehouseFormFields({
  idPrefix,
  code,
  onCodeChange,
  docPrefixRequired = false,
  values,
  errors,
  canChangeStatus,
  disabled,
  onChange,
}: {
  idPrefix: string;
  code: string;
  /** Bỏ trống = mã kho chỉ đọc (kho đã tạo không đổi mã). */
  onCodeChange?: (value: string) => void;
  docPrefixRequired?: boolean;
  values: WarehouseFormValues;
  errors: Record<string, string>;
  canChangeStatus: boolean;
  disabled: boolean;
  onChange: (field: keyof WarehouseFormValues, value: string) => void;
}) {
  const t = useT();
  // Kho đang tạo chưa có gì để "vẫn sửa được": nói gọn là kho sẽ hoạt động ngay.
  const statusLockedHint = onCodeChange
    ? t("masterData.warehouse.createStatusLocked")
    : t("masterData.warehouse.statusSuperAdminOnly");
  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12, md: 6 }}>
        <UiTextField
          id={`${idPrefix}-code`}
          label={t("masterData.warehouse.fieldCode")}
          required={Boolean(onCodeChange)}
          fullWidth
          placeholder={onCodeChange ? "KHO-HCM" : undefined}
          value={code}
          onChange={(event) =>
            onCodeChange?.(event.target.value.toUpperCase().slice(0, 50))
          }
          disabled={disabled || !onCodeChange}
          error={Boolean(errors.code)}
          helperText={errors.code}
        />
      </Grid>
      <Grid size={{ xs: 12, md: 6 }}>
        <UiTextField
          id={`${idPrefix}-name`}
          slotProps={{ htmlInput: { maxLength: 200 } }}
          label={t("masterData.warehouse.fieldName")}
          required
          fullWidth
          placeholder={t(
            onCodeChange
              ? "masterData.warehouse.createNamePlaceholder"
              : "masterData.warehouse.namePlaceholder",
          )}
          value={values.name}
          onChange={(event) => onChange("name", event.target.value)}
          disabled={disabled}
          error={Boolean(errors.name)}
          helperText={errors.name}
        />
      </Grid>
      <Grid size={{ xs: 12, md: 6 }}>
        <UiTextField
          id={`${idPrefix}-doc-prefix`}
          label={t("masterData.warehouse.fieldDocPrefix")}
          required={docPrefixRequired}
          fullWidth
          value={values.doc_prefix ?? ""}
          onChange={(event) =>
            onChange(
              "doc_prefix",
              event.target.value
                .toUpperCase()
                .replace(/[^A-Z0-9]/g, "")
                .slice(0, 10),
            )
          }
          disabled={disabled}
          error={Boolean(errors.doc_prefix)}
          helperText={
            errors.doc_prefix || (
              <WarehouseDocPrefixHint prefix={values.doc_prefix ?? ""} />
            )
          }
          slotProps={{ htmlInput: { maxLength: 10 } }}
        />
      </Grid>
      <Grid size={{ xs: 12, md: 6 }}>
        <UiTextField
          id={`${idPrefix}-status`}
          select
          slotProps={{
            select: {
              MenuProps: {
                slotProps: { paper: { className: "hn-settings-menu" } },
              },
            },
          }}
          label={t("masterData.status.label")}
          required
          fullWidth
          disabled={disabled || !canChangeStatus}
          helperText={
            errors.status || (canChangeStatus ? undefined : statusLockedHint)
          }
          value={values.status}
          onChange={(event) =>
            onChange("status", event.target.value as MasterStatus)
          }
          error={Boolean(errors.status)}
        >
          {statusOptions(t).map((option) => (
            <MenuItem key={option.value} value={option.value}>
              {option.label}
            </MenuItem>
          ))}
        </UiTextField>
      </Grid>
      <Grid size={12}>
        <UiAddressField
          id={`${idPrefix}-address`}
          data-testid={`${idPrefix}-address`}
          label={t("masterData.warehouse.fieldAddress")}
          value={values.address ?? ""}
          onChange={(value) => onChange("address", value)}
          disabled={disabled}
          error={Boolean(errors.address)}
          helperText={errors.address}
        />
      </Grid>
      <Grid size={{ xs: 12, md: 6 }}>
        <UiTextField
          id={`${idPrefix}-contact-person`}
          label={t("masterData.warehouse.fieldContact")}
          fullWidth
          value={values.contact_person ?? ""}
          onChange={(event) => onChange("contact_person", event.target.value)}
          disabled={disabled}
          error={Boolean(errors.contact_person)}
          helperText={errors.contact_person}
          slotProps={{ htmlInput: { maxLength: 200 } }}
        />
      </Grid>
      <Grid size={{ xs: 12, md: 6 }}>
        <UiTextField
          id={`${idPrefix}-phone`}
          label={t("masterData.warehouse.fieldPhone")}
          fullWidth
          value={values.phone ?? ""}
          onChange={(event) =>
            onChange(
              "phone",
              event.target.value.replace(/\D/g, "").slice(0, 10),
            )
          }
          disabled={disabled}
          error={Boolean(errors.phone)}
          helperText={errors.phone}
          slotProps={{
            htmlInput: { inputMode: "numeric", maxLength: 10 },
          }}
        />
      </Grid>
    </Grid>
  );
}
