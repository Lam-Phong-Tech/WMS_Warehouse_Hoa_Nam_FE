import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { createWarehouse } from "@/modules/master-data/services/warehouse.service";
import { useWarehouseMisa } from "@/modules/master-data/hooks/use-warehouse-misa";
import type { WarehouseMisaCreateResult } from "@/modules/master-data/services/warehouse-misa.service";
import { getApiErrorMessage, resolveFormErrors } from "@/shared/api/api-error";
import { invalidateMasterDerived } from "@/shared/cache/invalidation";
import { ActionButton } from "@/shared/components/actions";
import { useT } from "@/shared/i18n/useT";
import { useAuthStore } from "@/shared/store/auth.store";
import {
  MenuItem,
  Stack,
  UiAlert,
  UiDialog,
  UiText,
  UiTextField,
  useUiConfirm,
} from "@/shared/ui";
import { WarehouseFormFields } from "./WarehouseFormFields";
import {
  WAREHOUSE_CODE_PATTERN,
  WAREHOUSE_FORM_FIELDS,
  validateForm,
  type NewWarehouseValues,
} from "./warehouse-form";

/** Giá trị "không tạo trên MISA", tách khỏi rỗng (chưa chọn). */
const NO_MISA = "none";
type SubmitValues = NewWarehouseValues & { misa: string };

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
  const misaStatus = useWarehouseMisa();
  const [misaChoice, setMisaChoice] = useState("");
  const targets = (misaStatus.data?.connections ?? []).filter(
    (connection) => connection.can_edit,
  );
  const writeEnabled = misaStatus.data?.write_enabled ?? false;
  // Một kết nối thì chọn sẵn; nhiều kết nối thì bắt chọn vì MISA không cho xóa kho.
  const misa = !writeEnabled
    ? NO_MISA
    : misaChoice || (targets.length === 1 ? targets[0].key : "");

  const mutation = useMutation({
    mutationFn: ({ misa: target, ...next }: SubmitValues) =>
      createWarehouse({
        ...next,
        ...(target ? { misa_connection: target } : {}),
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
    if (targets.length > 0 && !misa) {
      nextErrors.misa = t("masterData.warehouse.misaCreateRequired");
    }
    setErrors(nextErrors);
    setFormError("");
    if (Object.keys(nextErrors).length > 0) return;
    try {
      const created = await mutation.mutateAsync({
        ...next,
        misa: targets.length > 0 && misa !== NO_MISA ? misa : "",
      });
      const result = created.misa as WarehouseMisaCreateResult | undefined;
      toast.success(t("masterData.warehouse.createdTitle"));
      // Kho đã có trên WMS nên không giữ form lại; gửi lại ở cột Kho MISA.
      if (result?.state === "FAILED") {
        toast.warning(
          t("masterData.warehouse.misaCreateFailed", {
            message: result.message ?? "",
          }),
        );
      }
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
              // Chưa biết có kết nối MISA hay không thì chưa cho lưu, tránh bỏ sót lựa chọn.
              disabled={mutation.isPending || misaStatus.isLoading}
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
          {targets.length > 0 ? (
            <UiTextField
              id="warehouse-create-misa"
              select
              slotProps={{
                select: {
                  MenuProps: {
                    slotProps: { paper: { className: "hn-settings-menu" } },
                  },
                },
              }}
              label={t("masterData.warehouse.misaCreateLabel")}
              required
              fullWidth
              disabled={mutation.isPending || !writeEnabled}
              value={misa}
              error={Boolean(errors.misa)}
              helperText={
                errors.misa ||
                t(
                  writeEnabled
                    ? "masterData.warehouse.misaCreateHint"
                    : "masterData.warehouse.misaWriteOff",
                )
              }
              onChange={(event) => {
                setMisaChoice(event.target.value);
                setErrors((current) => ({ ...current, misa: "" }));
              }}
            >
              {targets.map((connection) => (
                <MenuItem key={connection.key} value={connection.key}>
                  {connection.name}
                </MenuItem>
              ))}
              <MenuItem value={NO_MISA}>
                {t("masterData.warehouse.misaCreateNone")}
              </MenuItem>
            </UiTextField>
          ) : null}
        </Stack>
      </UiDialog>
      {confirmDialog}
    </>
  );
}
