import { useEffect, useMemo, useState } from "react";
import { AppPageHeader } from "@/app/layouts/AppPageHeader";
import "@/shared/ui/sku-aligned-settings.css";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { invalidateMasterDerived } from "@/shared/cache/invalidation";
import { useWarehouseDirectory } from "@/shared/data/reference-queries";
import {
  createWarehouse,
  fetchWarehouse,
  updateWarehouse,
} from "@/modules/master-data/services/warehouse.service";
import type { MasterStatus } from "@/modules/master-data/types/mvp-master.types";
import {
  getApiErrorMessage,
  isForbiddenErrorCode,
  normalizeError,
  resolveFormErrors,
} from "@/shared/api/api-error";
import { useT, type TranslateFn } from "@/shared/i18n/useT";
import { useCan } from "@/shared/components/permission";
import { useAuthStore } from "@/shared/store/auth.store";
import { WMS_PERMISSION_CATALOG as P } from "@/shared/constants/wms-permissions";
import { formatDateTime } from "@/shared/utils/format-date";
import { validatePhone } from "@/shared/constants/validation.constants";
import { ActionButton } from "@/shared/components/actions";
import { InboundMisaSettingsPanel } from "@/modules/inbound/components/InboundMisaSettingsPanel";
import {
  Box,
  Grid,
  MenuItem,
  Skeleton,
  Stack,
  UiAddressField,
  UiAlert,
  UiAutocomplete,
  UiCard,
  UiDialog,
  UiTabs,
  UiText,
  UiTextField,
} from "@/shared/ui";

interface WarehouseRecord {
  id: string;
  code: string;
  name: string;
  address: string;
  contact_person: string;
  phone: string;
  doc_prefix: string;
  status: MasterStatus;
}

interface WarehouseFormValues {
  name: string;
  doc_prefix?: string;
  address?: string;
  contact_person?: string;
  phone?: string;
  status: MasterStatus;
}

/**
 * Các ô nhập có chỗ hiển thị lỗi riêng (`error` + `helperText`) trên form.
 * Lỗi server thuộc field ngoài danh sách này rơi về banner tổng — xem
 * `resolveFormErrors`. Khoá bên trái là tên camelCase mà `extractFieldErrors`
 * trả về, giá trị bên phải là tên field mà `fieldErrors` của form này đang
 * dùng; thiếu bước map lại thì lỗi sẽ không khớp ô nào và biến mất.
 */
const WAREHOUSE_FORM_FIELDS = {
  name: "name",
  address: "address",
  contactPerson: "contact_person",
  phone: "phone",
  docPrefix: "doc_prefix",
  status: "status",
} as const satisfies Record<string, keyof WarehouseFormValues>;

/** Tiền tố số phiếu theo kho (PN-HN-…, PX-HCM-…) — cùng luật với BE. */
const DOC_PREFIX_PATTERN = /^[A-Z][A-Z0-9]{0,9}$/;
const WAREHOUSE_CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{0,49}$/;

interface NewWarehouseValues {
  code: string;
  name: string;
  doc_prefix: string;
}

const statusOptions = (
  t: TranslateFn,
): Array<{ value: MasterStatus; label: string }> => [
  { value: "ACTIVE", label: t("masterData.status.operating") },
  { value: "INACTIVE", label: t("masterData.status.notOperating") },
];

function text(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}

function toWarehouse(row: Record<string, unknown>): WarehouseRecord {
  const status = text(row.status).toUpperCase();
  return {
    id: text(row.id ?? row.warehouse_id),
    code: text(row.code ?? row.warehouse_code),
    name: text(row.name ?? row.warehouse_name),
    address: text(row.address),
    contact_person: text(row.contact_person),
    phone: text(row.phone),
    doc_prefix: text(row.doc_prefix),
    status: status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
  };
}

function saveErrorMessage(error: unknown, t: TranslateFn): string {
  const normalized = normalizeError(error);
  if (normalized.code === "WAREHOUSE_DOC_PREFIX_LOCKED") {
    return t("masterData.warehouse.errPrefixLocked");
  }
  if (normalized.code === "STATE_CONFLICT") {
    return t("masterData.warehouse.errOneActive");
  }
  if (normalized.status === 403 || isForbiddenErrorCode(normalized.code)) {
    return t("masterData.warehouse.errOutOfScope");
  }
  return getApiErrorMessage(error, t("masterData.warehouse.errSave"));
}

function validateForm(
  values: WarehouseFormValues,
  t: TranslateFn,
): Record<string, string> {
  const errors: Record<string, string> = {};
  const name = values.name.trim();
  if (!name) errors.name = t("masterData.warehouse.errName");
  else if (name.length > 200)
    errors.name = t("masterData.warehouse.errNameLength");
  if (!values.status) errors.status = t("masterData.status.chooseStatus");
  if ((values.address ?? "").length > 500) {
    errors.address = t("masterData.warehouse.errAddressLength");
  }
  if ((values.contact_person ?? "").length > 200) {
    errors.contact_person = t("masterData.warehouse.errContactLength");
  }
  const docPrefix = (values.doc_prefix ?? "").trim();
  if (docPrefix && !DOC_PREFIX_PATTERN.test(docPrefix)) {
    errors.doc_prefix = t("masterData.warehouse.errDocPrefix");
  }
  const phone = (values.phone ?? "").trim();
  if (phone) {
    // Luật SĐT dùng chung (10 số, đầu số VN) — thay regex chép tay để mọi màn
    // báo cùng một thông điệp.
    const phoneCheck = validatePhone(phone);
    if (!phoneCheck.isValid) {
      errors.phone =
        phoneCheck.errorMessage ?? t("masterData.warehouse.errPhoneFormat");
    }
  }
  return errors;
}

export function WarehouseConfigScreen() {
  const t = useT();
  const queryClient = useQueryClient();
  const canManage = useCan(P.WAREHOUSE_MANAGE);
  /** Kế toán, quản lý (quyền giá nhập) cấu hình gửi phiếu nhập sang MISA. */
  const canMisa = useCan("inbound.price.manage");
  const [tab, setTab] = useState<"warehouse" | "misa">("warehouse");
  /**
   * BA 07/09/2026 — bật/tắt kho CHỈ Super Admin, tách khỏi `warehouse.manage`.
   *
   * Không dùng `useCan` được: đây không phải một mã quyền mà là chính vai trò. Cổng
   * thật nằm ở BE (WarehouseController::update trả 403 ACCESS_DENIED); chỗ này chỉ để
   * người không đủ quyền không bấm vào rồi mới biết.
   */
  const canChangeStatus = useAuthStore((state) => state.isSuperAdmin);

  const [selectedId, setSelectedId] = useState("");
  const [saveError, setSaveError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [savedAt, setSavedAt] = useState("");
  const [formValues, setFormValues] = useState<WarehouseFormValues>({
    name: "",
    address: "",
    contact_person: "",
    phone: "",
    doc_prefix: "",
    status: "ACTIVE",
  });
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [createValues, setCreateValues] = useState<NewWarehouseValues>({
    code: "",
    name: "",
    doc_prefix: "",
  });
  const [createErrors, setCreateErrors] = useState<Record<string, string>>({});
  const [createError, setCreateError] = useState("");

  // per_page 50 -> danh mục dùng chung (200): bao trùm giá trị cũ nên không màn
  // hình nào mất dữ liệu, đổi lại gộp được với mọi nơi khác cùng hỏi danh mục kho.
  const listQuery = useWarehouseDirectory();

  const warehouses = useMemo(
    () => (listQuery.data ?? []).map(toWarehouse).filter((row) => row.id),
    [listQuery.data],
  );

  const resolvedId =
    warehouses.find((row) => row.id === selectedId)?.id ??
    warehouses.find((row) => row.status === "ACTIVE")?.id ??
    warehouses[0]?.id ??
    "";

  const detailQuery = useQuery({
    queryKey: ["warehouse", "detail", resolvedId],
    queryFn: () => fetchWarehouse(resolvedId),
    enabled: Boolean(resolvedId),
  });

  const warehouse = useMemo(
    () => (detailQuery.data ? toWarehouse(detailQuery.data) : null),
    [detailQuery.data],
  );

  useEffect(() => {
    if (!warehouse) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- State follows a changed external input or route.
    setFormValues({
      name: warehouse.name,
      address: warehouse.address,
      contact_person: warehouse.contact_person,
      phone: warehouse.phone,
      doc_prefix: warehouse.doc_prefix,
      status: warehouse.status,
    });
  }, [warehouse]);

  const saveMutation = useMutation({
    mutationFn: (values: WarehouseFormValues) =>
      updateWarehouse(resolvedId, {
        name: values.name.trim(),
        address: values.address?.trim() || null,
        contact_person: values.contact_person?.trim() || null,
        phone: values.phone?.trim() || null,
        // Chỉ gửi khi người dùng đổi: BE khoá đổi tiền tố khi kho đã có phiếu, gửi
        // nguyên giá trị cũ thì vô hại nhưng gửi chuỗi rỗng sẽ xoá tiền tố.
        ...((values.doc_prefix ?? "") !== (warehouse?.doc_prefix ?? "")
          ? { doc_prefix: values.doc_prefix?.trim() || null }
          : {}),
        status: values.status,
      }),
    // Danh mục kho dùng chung nằm ở `["ref","warehouses",...]`. Chỉ vô hiệu
    // `["warehouse"]` thì dropdown ở mọi màn khác vẫn giữ tên cũ tới 30 phút,
    // và bản đã ghi xuống IndexedDB còn giữ lâu hơn.
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["warehouse"] }),
        invalidateMasterDerived(queryClient),
      ]),
    // Rỗng có chủ đích: màn này chủ ý chỉ hiện banner lỗi dưới form
    // (setSaveError), không toast. Thiếu onError thì global MutationCache
    // (query-client.ts) vẫn tự bắn thêm 1 toast ngoài ý muốn, chồng lên banner.
    onError: () => {},
  });

  const doSave = async () => {
    setSaveError("");
    setSavedAt("");
    const values: WarehouseFormValues = {
      ...formValues,
      name: formValues.name.trim(),
    };
    const errors = validateForm(values, t);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    try {
      await saveMutation.mutateAsync(values);
      setSavedAt(formatDateTime(new Date().toISOString()));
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
        // riêng của màn này (chỉ một kho hoạt động, ngoài phạm vi dữ liệu...).
        setSaveError(saveErrorMessage(error, t));
        return;
      }
      setFieldErrors((current) => ({
        ...current,
        ...Object.fromEntries(
          Object.entries(serverFieldErrors).map(([field, msg]) => [
            WAREHOUSE_FORM_FIELDS[field as keyof typeof WAREHOUSE_FORM_FIELDS],
            msg,
          ]),
        ),
      }));
      setSaveError(message ?? "");
    }
  };

  const createMutation = useMutation({
    mutationFn: (values: NewWarehouseValues) =>
      createWarehouse({
        code: values.code.trim(),
        name: values.name.trim(),
        doc_prefix: values.doc_prefix.trim(),
      }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["warehouse"] }),
        invalidateMasterDerived(queryClient),
      ]),
    onError: () => {},
  });

  const openCreate = () => {
    setCreateValues({ code: "", name: "", doc_prefix: "" });
    setCreateErrors({});
    setCreateError("");
    setCreateOpen(true);
  };

  const submitCreate = async () => {
    const values: NewWarehouseValues = {
      code: createValues.code.trim().toUpperCase(),
      name: createValues.name.trim(),
      doc_prefix: createValues.doc_prefix.trim().toUpperCase(),
    };
    const errors: Record<string, string> = {};
    if (!WAREHOUSE_CODE_PATTERN.test(values.code)) {
      errors.code = t("masterData.warehouse.errCode");
    }
    if (!values.name) errors.name = t("masterData.warehouse.errName");
    if (!DOC_PREFIX_PATTERN.test(values.doc_prefix)) {
      errors.doc_prefix = t("masterData.warehouse.errDocPrefix");
    }
    if (Object.keys(errors).length > 0) {
      setCreateErrors(errors);
      return;
    }
    setCreateErrors({});
    setCreateError("");
    try {
      const created = await createMutation.mutateAsync(values);
      const createdId = text(created.id ?? created.warehouse_id);
      if (createdId) setSelectedId(createdId);
      setCreateOpen(false);
    } catch (error) {
      const { fieldErrors: serverFieldErrors, message } = resolveFormErrors(
        error,
        ["code", "name", "docPrefix"],
      );
      setCreateErrors(
        Object.fromEntries(
          Object.entries(serverFieldErrors).map(([field, msg]) => [
            field === "docPrefix" ? "doc_prefix" : field,
            msg,
          ]),
        ),
      );
      setCreateError(
        Object.keys(serverFieldErrors).length === 0
          ? getApiErrorMessage(error, t("masterData.warehouse.errCreate"))
          : (message ?? ""),
      );
    }
  };

  const handleSubmit = async () => {
    if (statusChanged) {
      setConfirmOpen(true);
      return;
    }
    await doSave();
  };

  const confirmStatusChange = async () => {
    setConfirmOpen(false);
    await doSave();
  };

  const listError = listQuery.error
    ? getApiErrorMessage(listQuery.error, t("masterData.warehouse.errLoadList"))
    : "";
  const detailError = detailQuery.error
    ? getApiErrorMessage(
        detailQuery.error,
        t("masterData.warehouse.errLoadDetail"),
      )
    : "";

  const statusChanged =
    Boolean(warehouse) &&
    Boolean(formValues.status) &&
    formValues.status !== warehouse?.status;

  /**
   * Hai chiều đổi trạng thái có hậu quả khác hẳn nhau nên hộp xác nhận phải nói đúng
   * việc sắp xảy ra: tạm dừng = đóng băng ghi toàn hệ thống, mở lại = nhận ghi trở lại.
   * Dùng chung một câu "Đổi trạng thái kho?" thì người bấm Đồng ý không biết mình vừa
   * làm gì — mà đây là thao tác dừng cả kho.
   */
  const pausing = statusChanged && formValues.status === "INACTIVE";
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

  const fieldsDisabled = !canManage || saveMutation.isPending;

  return (
    <>
      <Stack
        className="hn-settings-screen hn-warehouse-settings"
        sx={{ width: "100%" }}
      >
        <AppPageHeader
          showEyebrow={false}
          showDescription={false}
          showContextBadges={false}
          actions={
            tab === "misa" ? null : (
              <>
                {canManage ? (
                  <ActionButton
                    className="hn-settings-secondary"
                    kind="create"
                    data-testid="warehouse-create-open"
                    onClick={openCreate}
                    disabled={createMutation.isPending}
                  >
                    {t("masterData.warehouse.createButton")}
                  </ActionButton>
                ) : null}
                <ActionButton
                  className="hn-settings-primary"
                  kind="save"
                  onClick={() => void handleSubmit()}
                  disabled={!canManage || !resolvedId || saveMutation.isPending}
                >
                  {saveMutation.isPending
                    ? t("masterData.common.saving")
                    : t("masterData.warehouse.submit")}
                </ActionButton>
              </>
            )
          }
        />

        {canMisa ? (
          <UiTabs
            aria-label={t("inbound.misa.config.tab")}
            value={tab}
            onChange={(key) => setTab(key === "misa" ? "misa" : "warehouse")}
            items={[
              {
                key: "warehouse",
                label: t("inbound.misa.config.tabWarehouse"),
              },
              { key: "misa", label: t("inbound.misa.config.tab") },
            ]}
          />
        ) : null}
        {tab === "misa" ? (
          <InboundMisaSettingsPanel />
        ) : (
          <>
            {listError ? <UiAlert tone="error">{listError}</UiAlert> : null}
            {detailError ? <UiAlert tone="error">{detailError}</UiAlert> : null}
            {saveError ? <UiAlert tone="error">{saveError}</UiAlert> : null}
            {savedAt ? (
              <UiAlert
                tone="success"
                title={t("masterData.warehouse.savedTitle")}
              >
                {t("masterData.warehouse.savedAt", { time: savedAt })}
              </UiAlert>
            ) : null}

            {!listQuery.isLoading && warehouses.length === 0 && !listError ? (
              <UiAlert
                tone="warning"
                title={t("masterData.warehouse.noneTitle")}
              >
                {t("masterData.warehouse.noneBody")}
              </UiAlert>
            ) : null}

            {/*
          KHÔNG lặp lại cảnh báo "kho đang tạm dừng" ở đây. Nó là trạng thái TOÀN HỆ
          THỐNG nên do shell dựng một lần cho mọi màn (AppLayout -> WarehousePausedBanner);
          màn này nằm trong shell đó, thêm nữa là hiện hai dải giống hệt nhau chồng lên
          nhau — đã thấy tận mắt khi chụp màn hình preview.

          Trạng thái hiện tại của kho vẫn đọc được ở ô "Trạng thái" trong form.
        */}

            {warehouses.length > 1 ? (
              <UiAlert
                tone="info"
                title={t("masterData.warehouse.multipleTitle", {
                  count: warehouses.length,
                })}
              >
                {t("masterData.warehouse.multipleBody")}
              </UiAlert>
            ) : null}

            <UiCard className="hn-settings-card">
              {listQuery.isLoading || detailQuery.isLoading ? (
                <Stack spacing={1}>
                  {Array.from({ length: 6 }).map((_, index) => (
                    <Skeleton key={index} variant="text" height={28} />
                  ))}
                </Stack>
              ) : !warehouse ? (
                <UiText className="hn-settings-muted" variant="secondary">
                  {t("masterData.warehouse.empty")}
                </UiText>
              ) : (
                <>
                  {warehouses.length > 1 ? (
                    <Grid container sx={{ mb: 2 }}>
                      <Grid size={{ xs: 12, md: 6 }}>
                        <UiAutocomplete
                          menuClassName="hn-settings-menu"
                          data-testid="warehouse-select"
                          label={t("masterData.warehouse.pick")}
                          value={resolvedId}
                          onChange={(next) => {
                            if (next == null) return;
                            setSelectedId(String(next));
                            setSaveError("");
                            setSavedAt("");
                            setFieldErrors({});
                          }}
                          options={warehouses.map((row) => ({
                            value: row.id,
                            label: row.code + " · " + row.name,
                          }))}
                        />
                      </Grid>
                    </Grid>
                  ) : null}

                  <Grid container spacing={2}>
                    <Grid size={{ xs: 12, md: 6 }}>
                      <UiTextField
                        id="warehouse-name"
                        slotProps={{ htmlInput: { maxLength: 200 } }}
                        label={t("masterData.warehouse.fieldName")}
                        required
                        fullWidth
                        placeholder={t("masterData.warehouse.namePlaceholder")}
                        value={formValues.name}
                        onChange={(event) => {
                          const value = event.target.value;
                          setFormValues((current) => ({
                            ...current,
                            name: value,
                          }));
                          setFieldErrors((current) =>
                            current.name ? { ...current, name: "" } : current,
                          );
                        }}
                        disabled={fieldsDisabled}
                        error={Boolean(fieldErrors.name)}
                        helperText={fieldErrors.name}
                      />
                    </Grid>
                    <Grid size={{ xs: 12, md: 6 }}>
                      <UiTextField
                        id="warehouse-doc-prefix"
                        label={t("masterData.warehouse.fieldDocPrefix")}
                        fullWidth
                        value={formValues.doc_prefix ?? ""}
                        onChange={(event) => {
                          const value = event.target.value
                            .toUpperCase()
                            .replace(/[^A-Z0-9]/g, "")
                            .slice(0, 10);
                          setFormValues((current) => ({
                            ...current,
                            doc_prefix: value,
                          }));
                          setFieldErrors((current) =>
                            current.doc_prefix
                              ? { ...current, doc_prefix: "" }
                              : current,
                          );
                        }}
                        disabled={fieldsDisabled}
                        error={Boolean(fieldErrors.doc_prefix)}
                        helperText={
                          fieldErrors.doc_prefix ||
                          t("masterData.warehouse.docPrefixHelp")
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
                              slotProps: {
                                paper: { className: "hn-settings-menu" },
                              },
                            },
                          },
                        }}
                        label={t("masterData.status.label")}
                        required
                        fullWidth
                        disabled={fieldsDisabled || !canChangeStatus}
                        helperText={
                          fieldErrors.status ||
                          (canManage && !canChangeStatus
                            ? t("masterData.warehouse.statusSuperAdminOnly")
                            : undefined)
                        }
                        value={formValues.status}
                        onChange={(event) => {
                          const value = event.target.value as MasterStatus;
                          setFormValues((current) => ({
                            ...current,
                            status: value,
                          }));
                          setFieldErrors((current) =>
                            current.status
                              ? { ...current, status: "" }
                              : current,
                          );
                        }}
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
                        value={formValues.address ?? ""}
                        onChange={(value) => {
                          setFormValues((current) => ({
                            ...current,
                            address: value,
                          }));
                          setFieldErrors((current) =>
                            current.address
                              ? { ...current, address: "" }
                              : current,
                          );
                        }}
                        disabled={fieldsDisabled}
                        error={Boolean(fieldErrors.address)}
                        helperText={fieldErrors.address}
                      />
                    </Grid>
                    <Grid size={{ xs: 12, md: 6 }}>
                      <UiTextField
                        id="warehouse-contact-person"
                        label={t("masterData.warehouse.fieldContact")}
                        fullWidth
                        value={formValues.contact_person ?? ""}
                        onChange={(event) => {
                          const value = event.target.value;
                          setFormValues((current) => ({
                            ...current,
                            contact_person: value,
                          }));
                          setFieldErrors((current) =>
                            current.contact_person
                              ? { ...current, contact_person: "" }
                              : current,
                          );
                        }}
                        disabled={fieldsDisabled}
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
                        value={formValues.phone ?? ""}
                        onChange={(event) => {
                          const value = event.target.value
                            .replace(/\D/g, "")
                            .slice(0, 10);
                          setFormValues((current) => ({
                            ...current,
                            phone: value,
                          }));
                          setFieldErrors((current) =>
                            current.phone ? { ...current, phone: "" } : current,
                          );
                        }}
                        disabled={fieldsDisabled}
                        error={Boolean(fieldErrors.phone)}
                        helperText={fieldErrors.phone}
                        slotProps={{
                          htmlInput: { inputMode: "numeric", maxLength: 10 },
                        }}
                      />
                    </Grid>
                  </Grid>

                  {!canManage ? (
                    <Box sx={{ mt: 2 }}>
                      <UiText className="hn-settings-muted" variant="secondary">
                        {t("masterData.warehouse.readOnlyNotice")}
                      </UiText>
                    </Box>
                  ) : null}
                </>
              )}
            </UiCard>
          </>
        )}

        <UiDialog
          className="hn-settings-dialog"
          open={confirmOpen}
          onClose={() => setConfirmOpen(false)}
          maxWidth="xs"
          fullWidth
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
                onClick={() => void confirmStatusChange()}
              >
                {confirmCopy.ok}
              </ActionButton>
            </>
          }
        >
          <UiText variant="body">{confirmCopy.body}</UiText>
        </UiDialog>

        <UiDialog
          className="hn-settings-dialog"
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          maxWidth="sm"
          fullWidth
          title={t("masterData.warehouse.createTitle")}
          actions={
            <>
              <ActionButton
                className="hn-settings-secondary"
                kind="cancel"
                onClick={() => setCreateOpen(false)}
              >
                {t("masterData.common.cancel")}
              </ActionButton>
              <ActionButton
                className="hn-settings-primary"
                kind="save"
                data-testid="warehouse-create-submit"
                onClick={() => void submitCreate()}
                disabled={createMutation.isPending}
              >
                {createMutation.isPending
                  ? t("masterData.common.saving")
                  : t("masterData.warehouse.createSubmit")}
              </ActionButton>
            </>
          }
        >
          <Stack spacing={2}>
            {createError ? <UiAlert tone="error">{createError}</UiAlert> : null}
            <UiText variant="secondary">
              {t("masterData.warehouse.createBody")}
            </UiText>
            <UiTextField
              id="warehouse-create-code"
              label={t("masterData.warehouse.fieldCode")}
              required
              fullWidth
              placeholder="KHO-HCM"
              value={createValues.code}
              onChange={(event) => {
                const value = event.target.value.toUpperCase().slice(0, 50);
                setCreateValues((current) => ({ ...current, code: value }));
              }}
              error={Boolean(createErrors.code)}
              helperText={createErrors.code}
            />
            <UiTextField
              id="warehouse-create-name"
              label={t("masterData.warehouse.fieldName")}
              required
              fullWidth
              placeholder={t("masterData.warehouse.createNamePlaceholder")}
              value={createValues.name}
              onChange={(event) => {
                const value = event.target.value;
                setCreateValues((current) => ({ ...current, name: value }));
              }}
              error={Boolean(createErrors.name)}
              helperText={createErrors.name}
              slotProps={{ htmlInput: { maxLength: 200 } }}
            />
            <UiTextField
              id="warehouse-create-doc-prefix"
              label={t("masterData.warehouse.fieldDocPrefix")}
              required
              fullWidth
              placeholder="HCM"
              value={createValues.doc_prefix}
              onChange={(event) => {
                const value = event.target.value
                  .toUpperCase()
                  .replace(/[^A-Z0-9]/g, "")
                  .slice(0, 10);
                setCreateValues((current) => ({
                  ...current,
                  doc_prefix: value,
                }));
              }}
              error={Boolean(createErrors.doc_prefix)}
              helperText={
                createErrors.doc_prefix ||
                t("masterData.warehouse.docPrefixHelp")
              }
            />
          </Stack>
        </UiDialog>
      </Stack>
    </>
  );
}
