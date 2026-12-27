/**
 * Tab Cấu hình giao hàng: sáu nhóm trong một màn hình. Mini app đọc các giá trị
 * này qua GET /public/fulfillment-options.
 */
import type { ReactNode } from "react";
import {
  UiButton,
  UiNumberField,
  UiPriceField,
  UiSelect,
  UiTextField,
} from "@/shared/ui";
import { DeleteOutlined, PlusOutlined } from "@/shared/components/icons";
import { useT } from "@/shared/i18n/useT";
import type { NumberRule } from "@/shared/validation/number-rules";
import {
  usePvCustomers,
  useWarehouseOptions,
} from "@/modules/pv-orders/hooks/use-pv-orders";
import { LabeledField, TimeField } from "./PvFulfillmentFields";
import {
  EARLIEST_RULE,
  FEE_RULE,
  FREE_RULE,
  MAX_DAYS_RULE,
  MAX_SLOTS,
  type FulfillmentForm,
  type SlotForm,
} from "./pv-fulfillment-form";
import { useFormatters } from "./pv-orders-utils";

const AUTO = "AUTO";
const NOTE_MAX_LENGTH = 500;

export function PvFulfillmentSettingsPanel({
  form,
  errors,
  readOnly,
  dirty,
  onChange,
}: {
  form: FulfillmentForm;
  errors: Record<string, string>;
  readOnly: boolean;
  dirty: boolean;
  onChange: <K extends keyof FulfillmentForm>(
    field: K,
    value: FulfillmentForm[K],
  ) => void;
}) {
  const t = useT();
  const number = (
    field:
      | "shipping_fee"
      | "free_shipping_from"
      | "earliest_days"
      | "max_advance_days",
    label: string,
    rule: NumberRule,
    { days, hint }: { days?: boolean; hint?: string } = {},
  ) => {
    const Input = days ? UiNumberField : UiPriceField;
    const unit = days
      ? t("pvOrders.fulfillment.daysUnit")
      : t("pvOrders.common.currency", { value: "" }).trim();
    return (
      <LabeledField label={label}>
        {(id) => (
          <Input
            id={id}
            value={form[field]}
            rule={rule}
            disabled={readOnly}
            fullWidth
            error={Boolean(errors[field])}
            helperText={errors[field] ?? hint}
            slotProps={{
              input: {
                endAdornment: <span className="hn-pvo-unit">{unit}</span>,
              },
            }}
            onChange={(value) => onChange(field, value)}
          />
        )}
      </LabeledField>
    );
  };

  return (
    <div className="hn-pvo-cfg" data-testid="pv-fulfillment-settings">
      <PreviewLine form={form} readOnly={readOnly} dirty={dirty} />
      <div className="hn-pvo-cfg__grid">
        <Card
          title={t("pvOrders.fulfillment.cardMethods")}
          hint={t("pvOrders.fulfillment.methodsHint")}
        >
          {(["delivery_enabled", "pickup_enabled"] as const).map((field) => (
            <label className="hn-pvo-check" key={field}>
              <input
                type="checkbox"
                checked={form[field]}
                disabled={readOnly}
                onChange={(event) => onChange(field, event.target.checked)}
              />
              {t(
                field === "delivery_enabled"
                  ? "pvOrders.method.DELIVERY"
                  : "pvOrders.method.PICKUP",
              )}
            </label>
          ))}
        </Card>
        <Card title={t("pvOrders.fulfillment.cardFee")}>
          <div className="hn-pvo-form__pair">
            {number(
              "shipping_fee",
              t("pvOrders.fulfillment.shippingFee"),
              FEE_RULE,
            )}
            {number(
              "free_shipping_from",
              t("pvOrders.fulfillment.freeFrom"),
              FREE_RULE,
              { hint: t("pvOrders.fulfillment.freeHint") },
            )}
          </div>
        </Card>
        <Card
          title={t("pvOrders.fulfillment.cardDates")}
          hint={t("pvOrders.fulfillment.cutoffHint")}
        >
          <div className="hn-pvo-form__triple">
            {number(
              "earliest_days",
              t("pvOrders.fulfillment.earliestDays"),
              EARLIEST_RULE,
              { days: true },
            )}
            {number(
              "max_advance_days",
              t("pvOrders.fulfillment.maxDays"),
              MAX_DAYS_RULE,
              { days: true },
            )}
            <LabeledField label={t("pvOrders.fulfillment.cutoff")}>
              {(id) => (
                <TimeField
                  id={id}
                  value={form.cutoff_time}
                  disabled={readOnly}
                  fullWidth
                  error={Boolean(errors.cutoff_time)}
                  helperText={errors.cutoff_time}
                  onChange={(value) => onChange("cutoff_time", value)}
                />
              )}
            </LabeledField>
          </div>
        </Card>
        <Card
          title={t("pvOrders.fulfillment.timeSlots")}
          hint={t("pvOrders.fulfillment.slotsHint", { max: MAX_SLOTS })}
        >
          <TimeSlots
            slots={form.time_slots}
            errors={errors}
            readOnly={readOnly}
            onChange={(slots) => onChange("time_slots", slots)}
          />
        </Card>
        <Card
          title={t("pvOrders.fulfillment.cardWarehouse")}
          hint={t("pvOrders.fulfillment.provinceHint")}
        >
          <DeliveryWarehouses
            form={form}
            errors={errors}
            readOnly={readOnly}
            onChange={onChange}
          />
        </Card>
        <Card title={t("pvOrders.fulfillment.checkoutNote")}>
          <UiTextField
            value={form.checkout_note}
            disabled={readOnly}
            multiline
            minRows={3}
            maxRows={6}
            fullWidth
            placeholder={t("pvOrders.fulfillment.checkoutNotePlaceholder")}
            error={Boolean(errors.checkout_note)}
            helperText={errors.checkout_note}
            slotProps={{
              htmlInput: {
                maxLength: NOTE_MAX_LENGTH,
                "aria-label": t("pvOrders.fulfillment.checkoutNote"),
              },
            }}
            onChange={(event) => onChange("checkout_note", event.target.value)}
          />
        </Card>
      </div>
    </div>
  );
}

function Card({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="hn-pvo-cfg__card">
      <h2>{title}</h2>
      {children}
      {hint ? <p>{hint}</p> : null}
    </section>
  );
}

function PreviewLine({
  form,
  readOnly,
  dirty,
}: {
  form: FulfillmentForm;
  readOnly: boolean;
  dirty: boolean;
}) {
  const t = useT();
  const fmt = useFormatters();
  const free = Number(form.free_shipping_from);
  const methods = [
    form.delivery_enabled ? t("pvOrders.method.DELIVERY") : null,
    form.pickup_enabled ? t("pvOrders.method.PICKUP") : null,
  ].filter((name) => name !== null);
  const parts = [
    methods.join(", "),
    form.delivery_enabled
      ? t("pvOrders.fulfillment.previewFee", {
          fee: fmt.money(Number(form.shipping_fee)),
        })
      : null,
    form.delivery_enabled && free > 0
      ? t("pvOrders.fulfillment.previewFree", { free: fmt.money(free) })
      : null,
    t("pvOrders.fulfillment.previewDates", {
      from: form.earliest_days,
      to: form.max_advance_days,
    }),
  ].filter(Boolean);
  return (
    <p
      className="hn-pvo-cfg__preview"
      data-tone={methods.length ? undefined : "warning"}
    >
      {methods.length
        ? t(
            dirty
              ? "pvOrders.fulfillment.previewDraft"
              : "pvOrders.fulfillment.preview",
            { summary: parts.join(" · ") },
          )
        : t("pvOrders.fulfillment.previewNone")}
      {readOnly ? <span>{t("pvOrders.fulfillment.readOnly")}</span> : null}
    </p>
  );
}

function TimeSlots({
  slots,
  errors,
  readOnly,
  onChange,
}: {
  slots: SlotForm[];
  errors: Record<string, string>;
  readOnly: boolean;
  onChange: (slots: SlotForm[]) => void;
}) {
  const t = useT();
  const patch = (index: number, next: Partial<SlotForm>) =>
    onChange(
      slots.map((slot, i) => (i === index ? { ...slot, ...next } : slot)),
    );
  return (
    <>
      <ul className="hn-pvo-slots">
        {slots.map((slot, index) => {
          const error = errors[`time_slots.${index}`];
          const range = slot.range;
          const name = t("pvOrders.fulfillment.slotName", { n: index + 1 });
          return (
            <li key={index}>
              {range ? (
                <div className="hn-pvo-slots__range">
                  {([0, 1] as const).map((end) => (
                    <TimeField
                      key={end}
                      value={range[end]}
                      disabled={readOnly}
                      error={Boolean(error)}
                      ariaLabel={`${name}, ${t(
                        end === 0
                          ? "pvOrders.fulfillment.slotFrom"
                          : "pvOrders.fulfillment.slotTo",
                      )}`}
                      onChange={(value) =>
                        patch(index, {
                          range:
                            end === 0 ? [value, range[1]] : [range[0], value],
                        })
                      }
                    />
                  ))}
                </div>
              ) : (
                <UiTextField
                  value={slot.label}
                  disabled={readOnly}
                  fullWidth
                  error={Boolean(error)}
                  slotProps={{
                    htmlInput: { maxLength: 60, "aria-label": name },
                  }}
                  onChange={(event) =>
                    patch(index, { label: event.target.value })
                  }
                />
              )}
              {!readOnly ? (
                <button
                  type="button"
                  className="hn-pvo-remove"
                  disabled={slots.length <= 1}
                  aria-label={`${t("pvOrders.fulfillment.removeSlot")} ${index + 1}`}
                  onClick={() => onChange(slots.filter((_, i) => i !== index))}
                >
                  <DeleteOutlined />
                </button>
              ) : null}
              {error ? <small role="alert">{error}</small> : null}
            </li>
          );
        })}
      </ul>
      {errors.time_slots ? (
        <small role="alert" className="hn-pvo-form__error">
          {errors.time_slots}
        </small>
      ) : null}
      {!readOnly && slots.length < MAX_SLOTS ? (
        <UiButton
          className="hn-pvo-slots__add"
          appearance="outlined"
          startIcon={<PlusOutlined />}
          onClick={() =>
            onChange([...slots, { code: "", label: "", range: ["", ""] }])
          }
        >
          {t("pvOrders.fulfillment.addSlot")}
        </UiButton>
      ) : null}
    </>
  );
}

function DeliveryWarehouses({
  form,
  errors,
  readOnly,
  onChange,
}: {
  form: FulfillmentForm;
  errors: Record<string, string>;
  readOnly: boolean;
  onChange: <K extends keyof FulfillmentForm>(
    field: K,
    value: FulfillmentForm[K],
  ) => void;
}) {
  const t = useT();
  const warehouses = useWarehouseOptions();
  // Mã tỉnh do mini app gửi lên, nên danh sách tỉnh lấy từ khách đã đặt hàng.
  const provinces =
    usePvCustomers({ page: 1, per_page: 1 }).data?.meta.provinces ?? [];
  const rows = form.province_warehouses;
  const nameOf = (code: string) =>
    provinces.find((province) => province.code === code)?.name ?? code;
  const addable = provinces.filter(
    (province) => !rows.some(([code]) => code === province.code),
  );
  const label = t("pvOrders.fulfillment.defaultWarehouse");
  return (
    <>
      <div className="hn-pvo-wh">
        <span>{label}</span>
        <UiSelect
          aria-label={label}
          value={form.default_delivery_warehouse_id || AUTO}
          disabled={readOnly}
          fullWidth
          error={Boolean(errors.default_delivery_warehouse_id)}
          helperText={errors.default_delivery_warehouse_id}
          options={[
            {
              value: AUTO,
              label: t("pvOrders.fulfillment.defaultWarehouseAuto"),
            },
            ...warehouses,
          ]}
          onChange={(value) =>
            onChange(
              "default_delivery_warehouse_id",
              value === AUTO ? "" : value,
            )
          }
        />
      </div>
      {rows.length > 0 ? (
        <span className="hn-pvo-cfg__label">
          {t("pvOrders.fulfillment.provinceTitle")}
        </span>
      ) : null}
      {rows.map(([code, warehouseId]) => (
        <div className="hn-pvo-wh" key={code}>
          <span>{nameOf(code)}</span>
          <UiSelect
            aria-label={t("pvOrders.fulfillment.provinceWarehouse", {
              name: nameOf(code),
            })}
            value={warehouseId}
            disabled={readOnly}
            fullWidth
            error={Boolean(errors[`province_warehouses.${code}`])}
            helperText={errors[`province_warehouses.${code}`]}
            options={warehouses}
            onChange={(value) =>
              onChange(
                "province_warehouses",
                rows.map((row) => (row[0] === code ? [code, value] : row)),
              )
            }
          />
          {!readOnly ? (
            <button
              type="button"
              className="hn-pvo-remove"
              aria-label={t("pvOrders.fulfillment.removeProvince", {
                name: nameOf(code),
              })}
              onClick={() =>
                onChange(
                  "province_warehouses",
                  rows.filter((row) => row[0] !== code),
                )
              }
            >
              <DeleteOutlined />
            </button>
          ) : null}
        </div>
      ))}
      {!readOnly && addable.length > 0 && warehouses.length > 0 ? (
        <UiSelect
          aria-label={t("pvOrders.fulfillment.addProvince")}
          placeholder={t("pvOrders.fulfillment.addProvince")}
          value=""
          fullWidth
          options={addable.map((province) => ({
            value: province.code,
            label: province.name,
          }))}
          onChange={(code) => {
            if (!code) return;
            onChange("province_warehouses", [
              ...rows,
              [code, form.default_delivery_warehouse_id || warehouses[0].value],
            ]);
          }}
        />
      ) : null}
    </>
  );
}
