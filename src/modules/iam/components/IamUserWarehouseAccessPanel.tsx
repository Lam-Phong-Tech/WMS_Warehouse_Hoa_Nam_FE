import dayjs from "dayjs";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { IamDateField } from "@/modules/iam/components/IamDateField";
import {
  useIamUserWarehouseAccess,
  useReplaceIamUserWarehouseAccess,
} from "@/modules/iam/hooks/use-iam";
import type {
  IamUserWarehouseAccess,
  IamUserWarehouseAccessPayload,
} from "@/modules/iam/types/iam.types";
import { normalizeError } from "@/shared/api/api-error";
import { ActionButton } from "@/shared/components/actions";
import { useT, type TranslateFn } from "@/shared/i18n/useT";
import { UiAlert, UiIcon, UiStatusBadge, UiTextField } from "@/shared/ui";
import { formatDate } from "@/shared/utils/format-date";

/**
 * Hai kho HN/HCM — bảng phân quyền kho của một người dùng
 * (docs/Two_Warehouse_Permission_Plan.md §3.1, §5.1).
 *
 * Mặc định mỗi người chỉ được lập/sửa ở MỘT kho. Cho lập/sửa từ hai kho trở
 * lên là ngoại lệ: màn hình cảnh báo và bắt nhập lý do; BE ghi audit.
 */

export interface IamWarehouseOption {
  id: string;
  label: string;
}

interface DraftRow {
  warehouse_id: string;
  label: string;
  can_view: boolean;
  can_write: boolean;
  is_default: boolean;
  effective_from: string;
  effective_to: string;
}

const MULTI_WRITE_REASON_MIN = 5;

function toDateInput(value?: string | null): string {
  if (!value) return "";
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format("YYYY-MM-DD") : "";
}

function buildDraft(
  access: IamUserWarehouseAccess | undefined,
  warehouses: IamWarehouseOption[],
): DraftRow[] {
  const byId = new Map(
    (access?.items ?? []).map((item) => [item.warehouse_id, item]),
  );
  const ids = [
    ...warehouses.map((warehouse) => warehouse.id),
    // Kho đã gán nhưng không còn trong danh mục chọn (vd đã ngừng dùng).
    ...(access?.items ?? [])
      .map((item) => item.warehouse_id)
      .filter((id) => !warehouses.some((warehouse) => warehouse.id === id)),
  ];
  return ids.map((id) => {
    const item = byId.get(id);
    const label =
      warehouses.find((warehouse) => warehouse.id === id)?.label ||
      item?.warehouse_name ||
      item?.warehouse_code ||
      "";
    return {
      warehouse_id: id,
      label,
      can_view: item?.can_view ?? false,
      can_write: item?.can_write ?? false,
      is_default: item?.is_default ?? false,
      effective_from: toDateInput(item?.effective_from),
      effective_to: toDateInput(item?.effective_to),
    };
  });
}

function validityLabel(
  from: string | null | undefined,
  to: string | null | undefined,
  t: TranslateFn,
): string {
  if (!from && !to) return t("iam.warehouseAccess.noLimit");
  return `${from ? formatDate(from) : "…"} → ${to ? formatDate(to) : "…"}`;
}

function Mark({ on, label }: { on: boolean; label: string }) {
  return on ? (
    <UiIcon name="check" className="hn-iam-detail-yes" aria-label={label} />
  ) : (
    "–"
  );
}

export function IamUserWarehouseAccessPanel({
  userId,
  warehouses,
  canManage,
  isSelf,
}: {
  userId: string;
  warehouses: IamWarehouseOption[];
  canManage: boolean;
  isSelf: boolean;
}) {
  const t = useT();
  const accessQuery = useIamUserWarehouseAccess(userId);
  const replaceAccess = useReplaceIamUserWarehouseAccess();
  const [draft, setDraft] = useState<DraftRow[] | null>(null);
  const [reason, setReason] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reasonError, setReasonError] = useState<string | null>(null);

  const access = accessQuery.data;
  const editing = draft !== null;
  const writeCount = (draft ?? []).filter((row) => row.can_write).length;
  const needsReason = editing && writeCount > 1 && !access?.has_write_all;

  // Báo một lần khi mở thẻ, không lặp lại sau khi hủy điều chỉnh.
  const notConfiguredNote =
    access && !access.configured ? t("iam.warehouseAccess.notConfigured") : "";
  useEffect(() => {
    if (notConfiguredNote)
      toast.info(notConfiguredNote, { id: "iam-warehouse-access" });
  }, [notConfiguredNote]);

  const warehouseNames = useMemo(
    () => new Map(warehouses.map((row) => [row.id, row.label])),
    [warehouses],
  );

  const startEdit = () => {
    setDraft(buildDraft(access, warehouses));
    setReason(
      access?.items.find((item) => item.exception_reason)?.exception_reason ??
        "",
    );
    setErrorMessage(null);
    setReasonError(null);
  };

  const updateRow = (warehouseId: string, patch: Partial<DraftRow>) => {
    setDraft((rows) =>
      (rows ?? []).map((row) => {
        if (row.warehouse_id !== warehouseId) {
          // Chỉ một kho mặc định.
          return patch.is_default ? { ...row, is_default: false } : row;
        }
        const next = { ...row, ...patch };
        // Lập/sửa được thì phải xem được; bỏ xem thì bỏ luôn lập/sửa và mặc định.
        if (patch.can_write) next.can_view = true;
        if (patch.can_view === false) {
          next.can_write = false;
          next.is_default = false;
        }
        if (patch.is_default) next.can_view = true;
        return next;
      }),
    );
  };

  const save = async () => {
    if (!draft) return;
    setErrorMessage(null);
    setReasonError(null);
    const trimmed = reason.trim();
    if (needsReason && trimmed.length < MULTI_WRITE_REASON_MIN) {
      setReasonError(
        t("iam.warehouseAccess.reasonRequired", {
          min: MULTI_WRITE_REASON_MIN,
        }),
      );
      return;
    }
    const payload: IamUserWarehouseAccessPayload = {
      items: draft
        .filter((row) => row.can_view || row.can_write)
        .map((row) => ({
          warehouse_id: row.warehouse_id,
          can_view: row.can_view || row.can_write,
          can_write: row.can_write,
          is_default: row.is_default,
          effective_from: row.effective_from || null,
          effective_to: row.effective_to || null,
        })),
      exception_reason: needsReason ? trimmed : null,
    };
    try {
      await replaceAccess.mutateAsync({ userId, payload });
      setDraft(null);
    } catch (error) {
      const normalized = normalizeError(error);
      if (normalized.code === "MULTI_WAREHOUSE_WRITE_REASON_REQUIRED") {
        setReasonError(normalized.message);
      } else {
        setErrorMessage(normalized.message);
      }
    }
  };

  if (accessQuery.isLoading) {
    return <p>{t("iam.user.loadingData")}</p>;
  }
  if (accessQuery.error || !access) {
    return (
      <UiAlert
        tone="error"
        action={
          <ActionButton kind="refresh" onClick={() => accessQuery.refetch()}>
            {t("iam.user.retry")}
          </ActionButton>
        }
      >
        {t("iam.warehouseAccess.loadError")}
      </UiAlert>
    );
  }

  const roleWide = [
    access.has_view_all ? t("iam.warehouseAccess.roleViewAll") : null,
    access.has_write_all ? t("iam.warehouseAccess.roleWriteAll") : null,
  ].filter(Boolean) as string[];

  return (
    <div className="hn-iam-warehouse-access" data-testid="iam-warehouse-access">
      {roleWide.length ? (
        <p className="hn-iam-warehouse-access__badges">
          {roleWide.map((label) => (
            <UiStatusBadge key={label} tone="info" label={label} />
          ))}
        </p>
      ) : null}
      {access.multi_warehouse_write && !editing && access.configured ? (
        <UiAlert tone="warning">
          {t("iam.warehouseAccess.multiWriteActive")}
        </UiAlert>
      ) : null}

      <div
        className="hn-iam-detail-table"
        role="region"
        aria-label={t("iam.warehouseAccess.tab")}
        data-editing={editing}
      >
        <table>
          <thead>
            <tr>
              <th>{t("iam.warehouseAccess.colWarehouse")}</th>
              <th data-center>{t("iam.warehouseAccess.colView")}</th>
              <th data-center>{t("iam.warehouseAccess.colWrite")}</th>
              <th data-center>{t("iam.warehouseAccess.colDefault")}</th>
              {editing ? (
                <>
                  <th>{t("iam.warehouseAccess.colFrom")}</th>
                  <th>{t("iam.warehouseAccess.colTo")}</th>
                </>
              ) : (
                <th>{t("iam.warehouseAccess.colTerm")}</th>
              )}
            </tr>
          </thead>
          <tbody>
            {editing
              ? (draft ?? []).map((row) => (
                  <tr key={row.warehouse_id}>
                    <td>
                      <strong>{row.label}</strong>
                    </td>
                    <td data-center>
                      <input
                        type="checkbox"
                        checked={row.can_view}
                        aria-label={t("iam.warehouseAccess.ariaView", {
                          name: row.label,
                        })}
                        onChange={(event) =>
                          updateRow(row.warehouse_id, {
                            can_view: event.target.checked,
                          })
                        }
                      />
                    </td>
                    <td data-center>
                      <input
                        type="checkbox"
                        checked={row.can_write}
                        aria-label={t("iam.warehouseAccess.ariaWrite", {
                          name: row.label,
                        })}
                        onChange={(event) =>
                          updateRow(row.warehouse_id, {
                            can_write: event.target.checked,
                          })
                        }
                      />
                    </td>
                    <td data-center>
                      <input
                        type="radio"
                        name={`iam-default-warehouse-${userId}`}
                        checked={row.is_default}
                        aria-label={t("iam.warehouseAccess.ariaDefault", {
                          name: row.label,
                        })}
                        onChange={() =>
                          updateRow(row.warehouse_id, { is_default: true })
                        }
                      />
                    </td>
                    <td>
                      <IamDateField
                        id={`iam-wa-from-${row.warehouse_id}`}
                        label={t("iam.warehouseAccess.colFrom")}
                        placeholder={t("iam.warehouseAccess.noLimit")}
                        value={row.effective_from}
                        disabled={!row.can_view}
                        onChange={(value) =>
                          updateRow(row.warehouse_id, { effective_from: value })
                        }
                      />
                    </td>
                    <td>
                      <IamDateField
                        id={`iam-wa-to-${row.warehouse_id}`}
                        label={t("iam.warehouseAccess.colTo")}
                        placeholder={t("iam.warehouseAccess.noLimit")}
                        value={row.effective_to}
                        disabled={!row.can_view}
                        onChange={(value) =>
                          updateRow(row.warehouse_id, { effective_to: value })
                        }
                      />
                    </td>
                  </tr>
                ))
              : access.items.map((item) => (
                  <tr
                    key={item.warehouse_id}
                    data-effective={item.is_effective !== false}
                  >
                    <td>
                      <strong>
                        {warehouseNames.get(item.warehouse_id) ||
                          item.warehouse_name ||
                          item.warehouse_code}
                      </strong>
                      {item.exception_reason ? (
                        <small>
                          {t("iam.warehouseAccess.reasonNote", {
                            reason: item.exception_reason,
                          })}
                        </small>
                      ) : null}
                    </td>
                    <td data-center>
                      <Mark
                        on={item.can_view}
                        label={t("iam.warehouseAccess.colView")}
                      />
                    </td>
                    <td data-center>
                      <Mark
                        on={item.can_write}
                        label={t("iam.warehouseAccess.colWrite")}
                      />
                    </td>
                    <td data-center>
                      <Mark
                        on={item.is_default}
                        label={t("iam.warehouseAccess.colDefault")}
                      />
                    </td>
                    <td>
                      {validityLabel(item.effective_from, item.effective_to, t)}
                      {item.is_effective === false ? (
                        <UiStatusBadge
                          tone="neutral"
                          label={t("iam.warehouseAccess.notEffective")}
                        />
                      ) : null}
                    </td>
                  </tr>
                ))}
            {!editing && access.items.length === 0 ? (
              <tr>
                <td colSpan={5} className="hn-iam-detail-note">
                  {t("iam.warehouseAccess.empty")}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {needsReason ? (
        <>
          <UiAlert tone="warning">
            {t("iam.warehouseAccess.multiWriteWarning", { count: writeCount })}
          </UiAlert>
          <UiTextField
            label={t("iam.warehouseAccess.reasonLabel")}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            required
            multiline
            fullWidth
            error={Boolean(reasonError)}
            helperText={reasonError ?? t("iam.warehouseAccess.reasonHint")}
            slotProps={{
              htmlInput: { maxLength: 500 },
              inputLabel: { shrink: true },
            }}
            data-testid="iam-warehouse-access-reason"
          />
        </>
      ) : null}
      {errorMessage ? <UiAlert tone="error">{errorMessage}</UiAlert> : null}

      {editing ? (
        <div className="hn-iam-detail-actions">
          <ActionButton
            kind="cancel"
            onClick={() => setDraft(null)}
            disabled={replaceAccess.isPending}
          >
            {t("iam.warehouseAccess.cancel")}
          </ActionButton>
          <ActionButton
            kind="save"
            className="hn-iam-primary"
            onClick={save}
            loading={replaceAccess.isPending}
          >
            {t("iam.warehouseAccess.save")}
          </ActionButton>
        </div>
      ) : (
        <div className="hn-iam-detail-actions">
          <p className="hn-iam-detail-note">{t("iam.warehouseAccess.hint")}</p>
          {canManage ? (
            <ActionButton
              kind="edit"
              onClick={startEdit}
              disabled={isSelf}
              disabledTooltip={
                isSelf ? t("iam.warehouseAccess.noSelfEdit") : undefined
              }
            >
              {t("iam.warehouseAccess.edit")}
            </ActionButton>
          ) : null}
        </div>
      )}
    </div>
  );
}
