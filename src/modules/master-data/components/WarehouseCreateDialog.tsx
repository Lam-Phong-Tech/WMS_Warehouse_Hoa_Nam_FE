import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { createWarehouse } from "@/modules/master-data/services/warehouse.service";
import { getApiErrorMessage, resolveFormErrors } from "@/shared/api/api-error";
import { invalidateMasterDerived } from "@/shared/cache/invalidation";
import { ActionButton } from "@/shared/components/actions";
import { useT } from "@/shared/i18n/useT";
import { useAuthStore } from "@/shared/store/auth.store";
import { Stack, UiAlert, UiDialog, UiText, useUiConfirm } from "@/shared/ui";
import { WarehouseFormFields } from "./WarehouseFormFields";
import {
  WAREHOUSE_CODE_PATTERN,
  WAREHOUSE_FORM_FIELDS,
  validateForm,
  type NewWarehouseValues,
} from "./warehouse-form";

const EMPTY_VALUES: NewWarehouseValues = {
  code: "",
  name: "",
  doc_prefix: "",
  address: "",
  contact_person: "",
  phone: "",
  status: "ACTIVE",
};

export function WarehouseCreateDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const queryClient = useQueryClient();
  const [values, setValues] = useState(EMPTY_VALUES);
  const { confirm, confirmDialog } = useUiConfirm();
  // Cùng luật với form sửa (BA 07/09/2026): trạng thái kho chỉ Super Admin chọn.
  const canChangeStatus = useAuthStore((state) => state.isSuperAdmin);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");

  const mutation = useMutation({
    mutationFn: (next: NewWarehouseValues) =>
      createWarehouse({
        ...next,
        address: next.address || null,
        contact_person: next.contact_person || null,
        phone: next.phone || null,
      }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["warehouse"] }),
        invalidateMasterDerived(queryClient),
      ]),
    // Rỗng có chủ đích: lỗi hiện trong form, không để MutationCache toast thêm.
    onError: () => {},
  });
  const dirty = (Object.keys(values) as Array<keyof NewWarehouseValues>).some(
    (field) => values[field] !== EMPTY_VALUES[field],
  );
  const close = async () => {
    if (mutation.isPending) return;
    if (
      dirty &&
      !(await confirm({
        title: t("masterData.warehouse.discardTitle"),
        content: t("masterData.warehouse.discardBody"),
        confirmText: t("masterData.warehouse.discardOk"),
        cancelText: t("masterData.warehouse.discardCancel"),
        tone: "danger",
      }))
    ) {
      return;
    }
    onClose();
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
      address: values.address.trim(),
      contact_person: values.contact_person.trim(),
      phone: values.phone.trim(),
      status: values.status,
    };
    const nextErrors = validateForm(next, t);
    if (!WAREHOUSE_CODE_PATTERN.test(next.code)) {
      nextErrors.code = t("masterData.warehouse.errCode");
    }
    if (!next.doc_prefix) {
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
        ...Object.keys(WAREHOUSE_FORM_FIELDS),
      ]);
      setErrors(
        Object.fromEntries(
          Object.entries(fieldErrors).map(([field, msg]) => [
            WAREHOUSE_FORM_FIELDS[
              field as keyof typeof WAREHOUSE_FORM_FIELDS
            ] ?? field,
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
    <>
      <UiDialog
        className="hn-settings-dialog hn-warehouse-settings"
        maxWidth="md"
        open
        onClose={() => void close()}
        contentReady
        title={t("masterData.warehouse.createTitle")}
        closeButton={{
          label: t("masterData.warehouse.close"),
          onClick: () => void close(),
          disabled: mutation.isPending,
        }}
        actions={
          <>
            <ActionButton
              className="hn-settings-secondary"
              kind="cancel"
              onClick={() => void close()}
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
          <WarehouseFormFields
            idPrefix="warehouse-create"
            code={values.code}
            onCodeChange={(value) => change("code", value)}
            docPrefixRequired
            values={values}
            errors={errors}
            canChangeStatus={canChangeStatus}
            disabled={mutation.isPending}
            onChange={change}
          />
        </Stack>
      </UiDialog>
      {confirmDialog}
    </>
  );
}
