/**
 * Thêm / sửa một điểm nhận hàng. Khi sửa chỉ gửi trường đã đổi kèm phiên bản mới
 * nhất, nên không ghi đè phần người khác vừa sửa.
 */
import { useState } from "react";
import { toast } from "sonner";
import { UiButton, UiNumberField, UiSelect, UiTextField } from "@/shared/ui";
import { ActionIconButton } from "@/shared/components/actions";
import {
  getMutationErrorMessage,
  normalizeError,
} from "@/shared/api/api-error";
import { useT } from "@/shared/i18n/useT";
import type { NumberRule } from "@/shared/validation/number-rules";
import {
  useSavePvPickupPoint,
  useWarehouseOptions,
} from "@/modules/pv-orders/hooks/use-pv-orders";
import type {
  PvPickupPoint,
  PvPickupPointPayload,
} from "@/modules/pv-orders/types/pv-orders.types";
import { PvDetailDrawer } from "./PvDetailDrawer";
import { LabeledField, TimeField } from "./PvFulfillmentFields";
import { isTime } from "./pv-fulfillment-form";
import { PointStatusChip } from "./pv-orders-ui";
import { firstErrors, isStale, key } from "./pv-orders-utils";

export const NEW_POINT = "new";
const READY_AFTER: PvPickupPoint["ready_after"][] = [
  "SAME_DAY_4H",
  "NEXT_DAY",
  "TWO_DAYS",
];
const SORT_RULE: NumberRule = { min: 0, max: 9999, integer: true };

const toForm = (point: PvPickupPoint | null) => ({
  code: point?.code ?? "",
  name: point?.name ?? "",
  address: point?.address ?? "",
  phone: point?.phone ?? "",
  maps_url: point?.maps_url ?? "",
  warehouse_id: point?.warehouse.id ?? "",
  open_days: point?.open_days ?? "1111110",
  open_time: point?.open_time ?? "08:00",
  close_time: point?.close_time ?? "17:30",
  ready_after: point?.ready_after ?? "SAME_DAY_4H",
  is_visible: point?.is_visible ?? true,
  sort_order: String(point?.sort_order ?? 0),
});
type PointForm = ReturnType<typeof toForm>;

export function PvPickupPointDrawer({
  openId,
  points,
  onStale,
  onClose,
}: {
  /** id điểm nhận, NEW_POINT khi thêm mới, null là đóng. */
  openId: string | null;
  points: PvPickupPoint[];
  onStale: () => void;
  onClose: () => void;
}) {
  return (
    <PvDetailDrawer openId={openId} onClose={onClose}>
      {(shownId, titleId) => (
        <PointEditor
          key={`${shownId}-${openId === null}`}
          point={points.find((point) => point.id === shownId) ?? null}
          titleId={titleId}
          onStale={onStale}
          onClose={onClose}
        />
      )}
    </PvDetailDrawer>
  );
}

function PointEditor({
  point,
  titleId,
  onStale,
  onClose,
}: {
  point: PvPickupPoint | null;
  titleId: string;
  onStale: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const save = useSavePvPickupPoint();
  const warehouses = useWarehouseOptions();
  const [initial] = useState(() => toForm(point));
  const [form, setForm] = useState<PointForm>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = <K extends keyof PointForm>(field: K, value: PointForm[K]) => {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors(({ [field]: _fixed, ...rest }) => rest);
  };
  const changed = (Object.keys(form) as (keyof PointForm)[]).filter(
    (field) => form[field] !== initial[field],
  );

  const validate = () => {
    const found: Record<string, string> = {};
    for (const field of ["name", "address", "code", "warehouse_id"] as const) {
      if (!form[field].trim()) {
        found[field] = t("pvOrders.fulfillment.required");
      }
    }
    for (const field of ["open_time", "close_time"] as const) {
      if (!isTime(form[field])) {
        found[field] = t("pvOrders.fulfillment.timeError");
      }
    }
    if (
      !found.open_time &&
      !found.close_time &&
      form.open_time >= form.close_time
    ) {
      found.close_time = t("pvOrders.fulfillment.closeTimeError");
    }
    return found;
  };

  const submit = () => {
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    const all: PvPickupPointPayload = {
      ...form,
      phone: form.phone.trim() || null,
      maps_url: form.maps_url.trim() || null,
      sort_order: Number(form.sort_order) || 0,
    };
    // BE chỉ so được giờ mở với giờ đóng khi có đủ cả hai.
    const fields = new Set<string>([...changed, "open_time", "close_time"]);
    const payload = point
      ? Object.fromEntries(
          Object.entries(all).filter(([field]) => fields.has(field)),
        )
      : all;
    save.mutate(
      { id: point?.id, version: point?.version, payload },
      {
        onSuccess: () => {
          toast.success(t("pvOrders.fulfillment.pointSaved"));
          onClose();
        },
        onError: (error) => {
          if (isStale(error)) {
            toast.error(t("pvOrders.common.stale"));
            onStale();
            return;
          }
          setErrors(firstErrors(normalizeError(error).errors));
          toast.error(getMutationErrorMessage(error));
        },
      },
    );
  };

  const textField = ({
    field,
    label,
    maxLength,
    required,
  }: {
    field: "name" | "address" | "code" | "phone" | "maps_url";
    label: string;
    maxLength: number;
    required?: boolean;
  }) => (
    <LabeledField label={label} required={required}>
      {(id) => (
        <UiTextField
          id={id}
          value={form[field]}
          fullWidth
          error={Boolean(errors[field])}
          helperText={errors[field]}
          slotProps={{ htmlInput: { maxLength } }}
          onChange={(event) =>
            set(
              field,
              field === "code"
                ? event.target.value.toUpperCase()
                : event.target.value,
            )
          }
        />
      )}
    </LabeledField>
  );
  const timeField = (field: "open_time" | "close_time", label: string) => (
    <LabeledField label={label} required>
      {(id) => (
        <TimeField
          id={id}
          value={form[field]}
          fullWidth
          error={Boolean(errors[field])}
          helperText={errors[field]}
          onChange={(value) => set(field, value)}
        />
      )}
    </LabeledField>
  );

  return (
    <div className="hn-inbound-scan-shell">
      <header className="hn-inbound-scan-header">
        <h2>
          <span id={titleId}>
            {point ? point.name : t("pvOrders.fulfillment.addPoint")}
          </span>
          {point ? <small>{point.code}</small> : null}
        </h2>
        <div className="hn-inbound-scan-header-actions">
          {point ? <PointStatusChip visible={point.is_visible} /> : null}
          <ActionIconButton
            kind="close"
            label={t("pvOrders.common.close")}
            onClick={onClose}
          />
        </div>
      </header>
      <div className="hn-inbound-scan-body">
        <div className="hn-inbound-tab-panel hn-pvo-form">
          <section>
            <h3>{t("pvOrders.fulfillment.sectionStore")}</h3>
            <div className="hn-pvo-form__fields">
              {textField({
                field: "name",
                label: t("pvOrders.fulfillment.name"),
                maxLength: 160,
                required: true,
              })}
              {textField({
                field: "address",
                label: t("pvOrders.fulfillment.address"),
                maxLength: 500,
                required: true,
              })}
              <div className="hn-pvo-form__pair">
                {textField({
                  field: "code",
                  label: t("pvOrders.fulfillment.code"),
                  maxLength: 32,
                  required: true,
                })}
                {textField({
                  field: "phone",
                  label: t("pvOrders.fulfillment.phone"),
                  maxLength: 32,
                })}
              </div>
              {textField({
                field: "maps_url",
                label: t("pvOrders.fulfillment.mapsUrl"),
                maxLength: 500,
              })}
            </div>
          </section>
          <section>
            <h3>{t("pvOrders.fulfillment.sectionHours")}</h3>
            <div className="hn-pvo-form__fields">
              <div className="hn-pvo-form__pair">
                {timeField("open_time", t("pvOrders.fulfillment.openTime"))}
                {timeField("close_time", t("pvOrders.fulfillment.closeTime"))}
              </div>
              <div
                className="hn-pvo-days"
                role="group"
                aria-label={t("pvOrders.fulfillment.openDays")}
              >
                {[...form.open_days].map((value, index) => (
                  <button
                    key={index}
                    type="button"
                    aria-pressed={value === "1"}
                    onClick={() =>
                      set(
                        "open_days",
                        [...form.open_days]
                          .map((day, i) =>
                            i === index ? (day === "1" ? "0" : "1") : day,
                          )
                          .join(""),
                      )
                    }
                  >
                    {t(key(`pvOrders.fulfillment.day${index + 1}`))}
                  </button>
                ))}
              </div>
            </div>
          </section>
          <section>
            <h3>{t("pvOrders.fulfillment.sectionStock")}</h3>
            <div className="hn-pvo-form__fields hn-pvo-form__pair">
              <LabeledField
                label={t("pvOrders.fulfillment.warehouse")}
                required
              >
                {(id) => (
                  <UiSelect
                    id={id}
                    aria-label={t("pvOrders.fulfillment.warehouse")}
                    value={form.warehouse_id}
                    options={warehouses}
                    fullWidth
                    error={Boolean(errors.warehouse_id)}
                    helperText={errors.warehouse_id}
                    onChange={(value) => set("warehouse_id", value)}
                  />
                )}
              </LabeledField>
              <LabeledField label={t("pvOrders.fulfillment.readyAfter")}>
                {(id) => (
                  <UiSelect
                    id={id}
                    aria-label={t("pvOrders.fulfillment.readyAfter")}
                    value={form.ready_after}
                    options={READY_AFTER.map((value) => ({
                      value,
                      label: t(key(`pvOrders.fulfillment.${value}`)),
                    }))}
                    fullWidth
                    onChange={(value) =>
                      set("ready_after", value as PvPickupPoint["ready_after"])
                    }
                  />
                )}
              </LabeledField>
            </div>
          </section>
          <section>
            <h3>{t("pvOrders.fulfillment.sectionApp")}</h3>
            <div className="hn-pvo-form__fields">
              <label className="hn-pvo-check">
                <input
                  type="checkbox"
                  checked={form.is_visible}
                  onChange={(event) => set("is_visible", event.target.checked)}
                />
                {t("pvOrders.fulfillment.isVisible")}
              </label>
              {point && point.open_orders > 0 && !form.is_visible ? (
                <p className="hn-pvo-form__hint">
                  {t("pvOrders.fulfillment.hideNote", {
                    count: point.open_orders,
                  })}
                </p>
              ) : null}
              <div className="hn-pvo-form__pair">
                <LabeledField label={t("pvOrders.fulfillment.sortOrder")}>
                  {(id) => (
                    <UiNumberField
                      id={id}
                      value={form.sort_order}
                      rule={SORT_RULE}
                      fullWidth
                      onChange={(value) => set("sort_order", value)}
                    />
                  )}
                </LabeledField>
              </div>
            </div>
          </section>
        </div>
      </div>
      <footer className="hn-inbound-scan-footer">
        <UiButton appearance="outlined" onClick={onClose}>
          {t("pvOrders.common.cancel")}
        </UiButton>
        <UiButton
          appearance="filled"
          loading={save.isPending}
          disabled={save.isPending || (point !== null && changed.length === 0)}
          onClick={submit}
        >
          {point
            ? t("pvOrders.common.save")
            : t("pvOrders.fulfillment.addPoint")}
        </UiButton>
      </footer>
    </div>
  );
}
