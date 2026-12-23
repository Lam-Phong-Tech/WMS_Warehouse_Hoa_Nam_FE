import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  fetchWarehouse,
  updateWarehouse,
} from "@/modules/master-data/services/warehouse.service";
import type { MasterStatus } from "@/modules/master-data/types/mvp-master.types";
import { getApiErrorMessage, resolveFormErrors } from "@/shared/api/api-error";
import { invalidateMasterDerived } from "@/shared/cache/invalidation";
import { ActionButton } from "@/shared/components/actions";
import { useCan } from "@/shared/components/permission";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { WMS_PERMISSION_CATALOG as P } from "@/shared/constants/wms-permissions";
import { useT } from "@/shared/i18n/useT";
import { useAuthStore } from "@/shared/store/auth.store";
import {
  Grid,
  MenuItem,
  Stack,
  UiAddressField,
  UiAlert,
  UiDescriptions,
  UiDialog,
  UiText,
  UiTextField,
  useUiConfirm,
} from "@/shared/ui";
import { WarehouseDocPrefixHint } from "./WarehouseDocPrefixHint";
import {
  WAREHOUSE_FORM_FIELDS,
  saveErrorMessage,
  statusOptions,
  toWarehouse,
  validateForm,
  warehouseAddressText,
  type WarehouseFormValues,
  type WarehouseRecord,
} from "./warehouse-form";

export type WarehouseDialogMode = "view" | "edit";

function formValuesOf(warehouse: WarehouseRecord): WarehouseFormValues {
  return {
    name: warehouse.name,
    address: warehouse.address,
    contact_person: warehouse.contact_person,
    phone: warehouse.phone,
    doc_prefix: warehouse.doc_prefix,
    status: warehouse.status,
  };
}

/**
 * Xem hoặc sửa một kho. Mọi việc sửa kho nằm trong form này, không nằm trên trang.
 *
 * Mở ngay bằng dòng của bảng (đã đủ mọi trường) rồi đọc lại ngầm bản mới nhất. Trước
 * đây form chờ lượt đọc đó nên người dùng thấy skeleton nháy rồi mới tới nội dung.
 */
export function WarehouseDetailDialog({
  row,
  mode: initialMode,
  onClose,
}: {
  row: WarehouseRecord;
  mode: WarehouseDialogMode;
  onClose: () => void;
}) {
  const t = useT();
  const canManage = useCan(P.WAREHOUSE_MANAGE);
  const [mode, setMode] = useState<WarehouseDialogMode>(
    canManage ? initialMode : "view",
  );
  // Danh mục kho có thể lấy từ cache cũ nên vẫn đọc lại; `background` để lượt đọc
  // này không bật skeleton của trang.
  const detail = useQuery({
    queryKey: ["warehouse", "detail", row.id],
    queryFn: () => fetchWarehouse(row.id),
    gcTime: 0,
    meta: { loading: "background" },
  });
  const warehouse = detail.data ? toWarehouse(detail.data) : row;

  if (mode === "edit") {
    return (
      <WarehouseEditForm
        warehouse={warehouse}
        // Chuyển từ Xem sang Sửa: thay nội dung tại chỗ, không chạy lại hiệu ứng mở.
        animateOpen={initialMode === "edit"}
        onClose={onClose}
      />
    );
  }

  const shown = (value: string) => value || EMPTY_TEXT;
  return (
    <UiDialog
      className="hn-settings-dialog hn-warehouse-settings"
      open
      contentReady
      onClose={onClose}
      closeButton={{ label: t("masterData.warehouse.close"), onClick: onClose }}
      maxWidth="md"
      title={t("masterData.warehouse.viewTitle")}
      actions={
        <>
          <ActionButton
            className="hn-settings-secondary"
            kind="cancel"
            onClick={onClose}
          >
            {t("masterData.warehouse.close")}
          </ActionButton>
          {canManage ? (
            <ActionButton
              className="hn-settings-primary"
              kind="edit"
              onClick={() => setMode("edit")}
            >
              {t("masterData.common.edit")}
            </ActionButton>
          ) : null}
        </>
      }
    >
      <Stack spacing={2}>
        {detail.isError ? (
          <UiAlert
            tone="error"
            action={
              <ActionButton
                kind="refresh"
                onClick={() => void detail.refetch()}
              />
            }
          >
            {getApiErrorMessage(
              detail.error,
              t("masterData.warehouse.errLoadDetail"),
            )}
          </UiAlert>
        ) : null}
        <UiDescriptions
          columns={2}
          items={[
            {
              label: t("masterData.warehouse.fieldCode"),
              value: shown(warehouse.code),
            },
            {
              label: t("masterData.warehouse.fieldName"),
              value: shown(warehouse.name),
            },
            {
              label: t("masterData.warehouse.fieldDocPrefix"),
              value: shown(warehouse.doc_prefix),
            },
            {
              label: t("masterData.status.label"),
              value: statusOptions(t).find(
                (option) => option.value === warehouse.status,
              )?.label,
            },
            {
              label: t("masterData.warehouse.fieldAddress"),
              value: shown(warehouseAddressText(warehouse.address)),
              span: 2,
            },
            {
              label: t("masterData.warehouse.fieldContact"),
              value: shown(warehouse.contact_person),
            },
            {
              label: t("masterData.warehouse.fieldPhone"),
              value: shown(warehouse.phone),
            },
          ]}
        />
        {!canManage ? (
          <UiText className="hn-settings-muted" variant="secondary">
            {t("masterData.warehouse.readOnlyNotice")}
          </UiText>
        ) : null}
      </Stack>
    </UiDialog>
  );
}

function WarehouseEditForm({
  warehouse,
  animateOpen,
  onClose,
}: {
  warehouse: WarehouseRecord;
  animateOpen: boolean;
  onClose: () => void;
}) {
  const t = useT();
  const queryClient = useQueryClient();
  const { confirm, confirmDialog } = useUiConfirm();
  /**
   * BA 07/09/2026 — bật/tắt kho CHỈ Super Admin, tách khỏi `warehouse.manage`.
   *
   * Không dùng `useCan` được: đây không phải một mã quyền mà là chính vai trò. Cổng
   * thật nằm ở BE (WarehouseController::update trả 403 ACCESS_DENIED); chỗ này chỉ để
   * người không đủ quyền không bấm vào rồi mới biết.
   */
  const canChangeStatus = useAuthStore((state) => state.isSuperAdmin);
  // Chỉ giữ các ô người dùng đã sửa: bản đọc ngầm cập nhật những ô còn lại mà
  // không ghi đè nội dung đang gõ.
  const [edits, setEdits] = useState<Partial<WarehouseFormValues>>({});
  const initial = formValuesOf(warehouse);
  const values: WarehouseFormValues = { ...initial, ...edits };
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);

  const mutation = useMutation({
    // Chỉ gửi ô đã đổi: không ghi đè phần người khác vừa sửa, và không đụng tiền tố
    // (BE khoá khi kho đã có phiếu).
    mutationFn: (changes: Record<string, string | null>) =>
      updateWarehouse(warehouse.id, changes),
    // Danh mục kho dùng chung nằm ở `["ref","warehouses",...]`. Chỉ vô hiệu
    // `["warehouse"]` thì dropdown ở mọi màn khác vẫn giữ tên cũ tới 30 phút,
    // và bản đã ghi xuống IndexedDB còn giữ lâu hơn.
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["warehouse"] }),
        invalidateMasterDerived(queryClient),
      ]),
    // Rỗng có chủ đích: lỗi hiện trong form (setSaveError). Thiếu onError thì
    // MutationCache (query-client.ts) bắn thêm 1 toast chồng lên banner.
    onError: () => {},
  });

  const change = (field: keyof WarehouseFormValues, value: string) => {
    setEdits((current) => {
      const next = { ...current, [field]: value };
      if (value === initial[field]) delete next[field];
      return next;
    });
    setFieldErrors((current) =>
      current[field] ? { ...current, [field]: "" } : current,
    );
  };

  const dirty = (Object.keys(initial) as Array<keyof WarehouseFormValues>).some(
    (field) => values[field] !== initial[field],
  );
  const requestClose = async () => {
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

  const save = async () => {
    setSaveError("");
    const errors = validateForm(values, t);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;
    if (!dirty) {
      onClose();
      return;
    }
    try {
      await mutation.mutateAsync(
        Object.fromEntries(
          (Object.keys(edits) as Array<keyof WarehouseFormValues>)
            .filter((field) => values[field] !== initial[field])
            .map((field) => [field, values[field]?.trim() || null]),
        ),
      );
      toast.success(t("masterData.warehouse.savedTitle"));
      onClose();
    } catch (error) {
      // Lỗi nào gắn được vào ô nhập thì hiện ngay dưới ô đó (vd tên kho quá
      // dài), banner chỉ giữ phần không thuộc ô nào — trước đây mọi lỗi đều bị
      // dồn vào banner nên người dùng chỉ thấy câu tổng chung chung.
      const { fieldErrors: serverFieldErrors, message } = resolveFormErrors(
        error,
        Object.keys(WAREHOUSE_FORM_FIELDS),
      );
      if (Object.keys(serverFieldErrors).length === 0) {
        // Không có lỗi nào theo trường: giữ nguyên các thông điệp nghiệp vụ
        // riêng của màn này (tiền tố đã khoá, ngoài phạm vi dữ liệu...).
        setSaveError(saveErrorMessage(error, t));
        return;
      }
      setFieldErrors(
        Object.fromEntries(
          Object.entries(serverFieldErrors).map(([field, msg]) => [
            WAREHOUSE_FORM_FIELDS[field as keyof typeof WAREHOUSE_FORM_FIELDS],
            msg,
          ]),
        ),
      );
      setSaveError(message ?? "");
    }
  };

  const statusChanged = values.status !== initial.status;
  const submit = () => {
    if (statusChanged) setConfirmOpen(true);
    else void save();
  };

  /**
   * Hai chiều đổi trạng thái có hậu quả khác hẳn nhau nên hộp xác nhận phải nói đúng
   * việc sắp xảy ra: tạm dừng = khoá ghi vào kho, mở lại = nhận ghi trở lại. Dùng
   * chung một câu "Đổi trạng thái kho?" thì người bấm Đồng ý không biết mình vừa làm gì.
   */
  const pausing = values.status === "INACTIVE";
  const confirmCopy = pausing
    ? {
        title: t("masterData.warehouse.confirmPauseTitle"),
        body: t("masterData.warehouse.confirmPauseBody"),
        ok: t("masterData.warehouse.confirmPauseOk"),
      }
    : {
        title: t("masterData.warehouse.confirmResumeTitle"),
        body: t("masterData.warehouse.confirmResumeBody"),
        ok: t("masterData.warehouse.confirmResumeOk"),
      };
  const disabled = mutation.isPending;

  return (
    <>
      <UiDialog
        className="hn-settings-dialog hn-warehouse-settings"
        open
        contentReady
        transitionDuration={animateOpen ? undefined : 0}
        onClose={() => void requestClose()}
        maxWidth="md"
        title={t("masterData.warehouse.editTitle")}
        closeButton={{
          label: t("masterData.warehouse.close"),
          onClick: () => void requestClose(),
          disabled,
        }}
        actions={
          <>
            <ActionButton
              className="hn-settings-secondary"
              kind="cancel"
              onClick={() => void requestClose()}
              disabled={disabled}
            >
              {t("masterData.common.cancel")}
            </ActionButton>
            <ActionButton
              className="hn-settings-primary"
              kind="save"
              onClick={submit}
              disabled={disabled}
            >
              {disabled
                ? t("masterData.common.saving")
                : t("masterData.warehouse.submit")}
            </ActionButton>
          </>
        }
      >
        <Stack spacing={2} sx={{ pt: 1 }}>
          {saveError ? <UiAlert tone="error">{saveError}</UiAlert> : null}
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, md: 6 }}>
              <UiTextField
                id="warehouse-code"
                label={t("masterData.warehouse.fieldCode")}
                fullWidth
                value={warehouse.code}
                disabled
              />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <UiTextField
                id="warehouse-name"
                slotProps={{ htmlInput: { maxLength: 200 } }}
                label={t("masterData.warehouse.fieldName")}
                required
                fullWidth
                placeholder={t("masterData.warehouse.namePlaceholder")}
                value={values.name}
                onChange={(event) => change("name", event.target.value)}
                disabled={disabled}
                error={Boolean(fieldErrors.name)}
                helperText={fieldErrors.name}
              />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <UiTextField
                id="warehouse-doc-prefix"
                label={t("masterData.warehouse.fieldDocPrefix")}
                fullWidth
                value={values.doc_prefix ?? ""}
                onChange={(event) =>
                  change(
                    "doc_prefix",
                    event.target.value
                      .toUpperCase()
                      .replace(/[^A-Z0-9]/g, "")
                      .slice(0, 10),
                  )
                }
                disabled={disabled}
                error={Boolean(fieldErrors.doc_prefix)}
                helperText={
                  fieldErrors.doc_prefix || (
                    <WarehouseDocPrefixHint prefix={values.doc_prefix ?? ""} />
                  )
                }
                slotProps={{ htmlInput: { maxLength: 10 } }}
              />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <UiTextField
                id="warehouse-status"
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
                  fieldErrors.status ||
                  (canChangeStatus
                    ? undefined
                    : t("masterData.warehouse.statusSuperAdminOnly"))
                }
                value={values.status}
                onChange={(event) =>
                  change("status", event.target.value as MasterStatus)
                }
                error={Boolean(fieldErrors.status)}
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
                id="warehouse-address"
                data-testid="warehouse-address"
                label={t("masterData.warehouse.fieldAddress")}
                value={values.address ?? ""}
                onChange={(value) => change("address", value)}
                disabled={disabled}
                error={Boolean(fieldErrors.address)}
                helperText={fieldErrors.address}
              />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <UiTextField
                id="warehouse-contact-person"
                label={t("masterData.warehouse.fieldContact")}
                fullWidth
                value={values.contact_person ?? ""}
                onChange={(event) =>
                  change("contact_person", event.target.value)
                }
                disabled={disabled}
                error={Boolean(fieldErrors.contact_person)}
                helperText={fieldErrors.contact_person}
                slotProps={{ htmlInput: { maxLength: 200 } }}
              />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <UiTextField
                id="warehouse-phone"
                label={t("masterData.warehouse.fieldPhone")}
                fullWidth
                value={values.phone ?? ""}
                onChange={(event) =>
                  change(
                    "phone",
                    event.target.value.replace(/\D/g, "").slice(0, 10),
                  )
                }
                disabled={disabled}
                error={Boolean(fieldErrors.phone)}
                helperText={fieldErrors.phone}
                slotProps={{
                  htmlInput: { inputMode: "numeric", maxLength: 10 },
                }}
              />
            </Grid>
          </Grid>
        </Stack>
      </UiDialog>
      <UiDialog
        className="hn-settings-dialog"
        open={confirmOpen}
        contentReady
        onClose={() => setConfirmOpen(false)}
        maxWidth="xs"
        title={confirmCopy.title}
        actions={
          <>
            <ActionButton
              className="hn-settings-secondary"
              kind="cancel"
              onClick={() => setConfirmOpen(false)}
            >
              {t("masterData.common.cancel")}
            </ActionButton>
            <ActionButton
              className="hn-settings-primary"
              kind="confirm"
              data-testid="warehouse-status-confirm"
              onClick={() => {
                setConfirmOpen(false);
                void save();
              }}
            >
              {confirmCopy.ok}
            </ActionButton>
          </>
        }
      >
        <UiText variant="body">{confirmCopy.body}</UiText>
      </UiDialog>
      {confirmDialog}
    </>
  );
}
