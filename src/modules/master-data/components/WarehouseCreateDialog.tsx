import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { createWarehouse } from "@/modules/master-data/services/warehouse.service";
import { getApiErrorMessage, resolveFormErrors } from "@/shared/api/api-error";
import { invalidateMasterDerived } from "@/shared/cache/invalidation";
import { ActionButton } from "@/shared/components/actions";
import { useT } from "@/shared/i18n/useT";
import { Stack, UiAlert, UiDialog, UiText, UiTextField } from "@/shared/ui";
import { WarehouseDocPrefixHint } from "./WarehouseDocPrefixHint";
import {
  DOC_PREFIX_PATTERN,
  WAREHOUSE_CODE_PATTERN,
  type NewWarehouseValues,
} from "./warehouse-form";

export function WarehouseCreateDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const queryClient = useQueryClient();
  const [values, setValues] = useState<NewWarehouseValues>({
    code: "",
    name: "",
    doc_prefix: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");

  const mutation = useMutation({
    mutationFn: (next: NewWarehouseValues) => createWarehouse({ ...next }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["warehouse"] }),
        invalidateMasterDerived(queryClient),
      ]),
    // Rỗng có chủ đích: lỗi hiện trong form, không để MutationCache toast thêm.
    onError: () => {},
  });
  const close = () => {
    if (!mutation.isPending) onClose();
  };
  const change = (field: keyof NewWarehouseValues, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) =>
      current[field] ? { ...current, [field]: "" } : current,
    );
  };

  const submit = async () => {
    const next: NewWarehouseValues = {
      code: values.code.trim().toUpperCase(),
      name: values.name.trim(),
      doc_prefix: values.doc_prefix.trim().toUpperCase(),
    };
    const nextErrors: Record<string, string> = {};
    if (!WAREHOUSE_CODE_PATTERN.test(next.code)) {
      nextErrors.code = t("masterData.warehouse.errCode");
    }
    if (!next.name) nextErrors.name = t("masterData.warehouse.errName");
    if (!DOC_PREFIX_PATTERN.test(next.doc_prefix)) {
      nextErrors.doc_prefix = t("masterData.warehouse.errDocPrefix");
    }
    setErrors(nextErrors);
    setFormError("");
    if (Object.keys(nextErrors).length > 0) return;
    try {
      await mutation.mutateAsync(next);
      toast.success(t("masterData.warehouse.createdTitle"));
      onClose();
    } catch (error) {
      const { fieldErrors, message } = resolveFormErrors(error, [
        "code",
        "name",
        "docPrefix",
      ]);
      setErrors(
        Object.fromEntries(
          Object.entries(fieldErrors).map(([field, msg]) => [
            field === "docPrefix" ? "doc_prefix" : field,
            msg,
          ]),
        ),
      );
      setFormError(
        Object.keys(fieldErrors).length === 0
          ? getApiErrorMessage(error, t("masterData.warehouse.errCreate"))
          : (message ?? ""),
      );
    }
  };

  return (
    <UiDialog
      className="hn-settings-dialog"
      open
      onClose={close}
      contentReady
      title={t("masterData.warehouse.createTitle")}
      closeButton={{
        label: t("masterData.warehouse.close"),
        onClick: close,
        disabled: mutation.isPending,
      }}
      actions={
        <>
          <ActionButton
            className="hn-settings-secondary"
            kind="cancel"
            onClick={close}
            disabled={mutation.isPending}
          >
            {t("masterData.common.cancel")}
          </ActionButton>
          <ActionButton
            className="hn-settings-primary"
            kind="save"
            data-testid="warehouse-create-submit"
            onClick={() => void submit()}
            disabled={mutation.isPending}
          >
            {mutation.isPending
              ? t("masterData.common.saving")
              : t("masterData.warehouse.createSubmit")}
          </ActionButton>
        </>
      }
    >
      <Stack spacing={2}>
        {formError ? <UiAlert tone="error">{formError}</UiAlert> : null}
        <UiText variant="secondary">
          {t("masterData.warehouse.createBody")}
        </UiText>
        <UiTextField
          id="warehouse-create-code"
          label={t("masterData.warehouse.fieldCode")}
          required
          fullWidth
          placeholder="KHO-HCM"
          value={values.code}
          onChange={(event) =>
            change("code", event.target.value.toUpperCase().slice(0, 50))
          }
          error={Boolean(errors.code)}
          helperText={errors.code}
        />
        <UiTextField
          id="warehouse-create-name"
          label={t("masterData.warehouse.fieldName")}
          required
          fullWidth
          placeholder={t("masterData.warehouse.createNamePlaceholder")}
          value={values.name}
          onChange={(event) => change("name", event.target.value)}
          error={Boolean(errors.name)}
          helperText={errors.name}
          slotProps={{ htmlInput: { maxLength: 200 } }}
        />
        <UiTextField
          id="warehouse-create-doc-prefix"
          label={t("masterData.warehouse.fieldDocPrefix")}
          required
          fullWidth
          placeholder="HCM"
          value={values.doc_prefix}
          onChange={(event) =>
            change(
              "doc_prefix",
              event.target.value
                .toUpperCase()
                .replace(/[^A-Z0-9]/g, "")
                .slice(0, 10),
            )
          }
          error={Boolean(errors.doc_prefix)}
          helperText={
            errors.doc_prefix || (
              <WarehouseDocPrefixHint prefix={values.doc_prefix} />
            )
          }
        />
      </Stack>
    </UiDialog>
  );
}
