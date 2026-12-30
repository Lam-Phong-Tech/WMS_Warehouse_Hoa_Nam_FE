import { useState } from "react";
import { toast } from "sonner";
import { Stack, UiDialog, UiTextField } from "@/shared/ui";
import { ActionButton } from "@/shared/components/actions";
import { getApiErrorMessage, resolveFormErrors } from "@/shared/api/api-error";
import { useT } from "@/shared/i18n/useT";
import { useCreateMvpDefect } from "@/modules/master-data/hooks/use-mvp-master";

/** Mô tả bệnh/lỗi mới: dùng chung trần văn bản tự do 2000 (BE không giới hạn). */
const DEFECT_DESCRIPTION_MAX_LENGTH = 2000;

/** Thêm nhanh một bệnh/lỗi vào danh mục ngay trong form tiếp nhận. */
export function IntakeDefectDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (defectId: string) => void;
}) {
  const t = useT();
  const createDefectMutation = useCreateMvpDefect();
  const [newDefectForm, setNewDefectForm] = useState({
    defect_code: "",
    defect_name: "",
    description: "",
  });
  const [newDefectErrors, setNewDefectErrors] = useState<
    Record<string, string>
  >({});

  const handleCreateDefect = async () => {
    const errors: Record<string, string> = {};
    if (!newDefectForm.defect_code.trim()) {
      errors.defect_code = t("warranty.intake.errDefectCode");
    }
    if (!newDefectForm.defect_name.trim()) {
      errors.defect_name = t("warranty.intake.errDefectName");
    }
    if (
      newDefectForm.description.trim().length > DEFECT_DESCRIPTION_MAX_LENGTH
    ) {
      errors.description = t("shared.validation.textMaxLength", {
        max: DEFECT_DESCRIPTION_MAX_LENGTH,
      });
    }
    if (Object.keys(errors).length > 0) {
      setNewDefectErrors(errors);
      return;
    }
    try {
      const created = await createDefectMutation.mutateAsync({
        defect_code: newDefectForm.defect_code.trim(),
        defect_name: newDefectForm.defect_name.trim(),
        description: newDefectForm.description.trim() || null,
        status: "ACTIVE",
      });
      onCreated(created.defect_id);
      toast.success(
        t("warranty.intake.defectAdded", { code: created.defect_code }),
      );
      onClose();
      setNewDefectForm({ defect_code: "", defect_name: "", description: "" });
      setNewDefectErrors({});
    } catch (error) {
      const { fieldErrors } = resolveFormErrors(error, [
        "defect_code",
        "defect_name",
        "description",
      ]);
      setNewDefectErrors(fieldErrors);
      toast.error(
        getApiErrorMessage(error, t("warranty.intake.defectAddError")),
      );
    }
  };

  return (
    <UiDialog
      className="hn-war-dialog"
      contentReady
      open={open}
      maxWidth="xs"
      fullWidth
      title={t("warranty.intake.defectDialogTitle")}
      closeButton={{ label: t("common.close"), onClick: onClose }}
      actions={
        <>
          <ActionButton
            kind="cancel"
            onClick={onClose}
            disabled={createDefectMutation.isPending}
          >
            {t("warranty.intake.cancel")}
          </ActionButton>
          <ActionButton
            kind="save"
            disabled={createDefectMutation.isPending}
            onClick={() => void handleCreateDefect()}
          >
            {createDefectMutation.isPending
              ? t("warranty.intake.defectSaving")
              : t("warranty.intake.defectSave")}
          </ActionButton>
        </>
      }
    >
      <Stack spacing={2} sx={{ pt: 1 }}>
        <UiTextField
          fullWidth
          required
          label={t("warranty.intake.defectCode")}
          value={newDefectForm.defect_code}
          onChange={(event) =>
            setNewDefectForm((current) => ({
              ...current,
              defect_code: event.target.value,
            }))
          }
          error={Boolean(newDefectErrors.defect_code)}
          helperText={newDefectErrors.defect_code}
          slotProps={{ htmlInput: { maxLength: 80 } }}
        />
        <UiTextField
          fullWidth
          required
          label={t("warranty.intake.defectName")}
          value={newDefectForm.defect_name}
          onChange={(event) =>
            setNewDefectForm((current) => ({
              ...current,
              defect_name: event.target.value,
            }))
          }
          error={Boolean(newDefectErrors.defect_name)}
          helperText={newDefectErrors.defect_name}
          slotProps={{ htmlInput: { maxLength: 200 } }}
        />
        <UiTextField
          fullWidth
          multiline
          minRows={2}
          label={t("warranty.intake.defectDescription")}
          value={newDefectForm.description}
          onChange={(event) =>
            setNewDefectForm((current) => ({
              ...current,
              description: event.target.value,
            }))
          }
          error={Boolean(newDefectErrors.description)}
          helperText={newDefectErrors.description}
          slotProps={{
            htmlInput: { maxLength: DEFECT_DESCRIPTION_MAX_LENGTH },
          }}
        />
      </Stack>
    </UiDialog>
  );
}
