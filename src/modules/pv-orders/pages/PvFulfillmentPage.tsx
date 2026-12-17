/**
 * PV-STO-01 — Điểm nhận hàng (cửa hàng) và cấu hình giao hàng mà mini app đọc
 * qua GET /public/fulfillment-options: phí ship, miễn phí từ, khung giờ, khoảng
 * ngày nhận, giờ chốt đơn, kho xử lý đơn giao tận nơi.
 */
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { UiButton, UiDialog, UiSelect, UiTextField } from "@/shared/ui";
import { ActionButton } from "@/shared/components/actions";
import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
} from "@/shared/components/icons";
import { getMutationErrorMessage } from "@/shared/api/api-error";
import { useWarehouseDirectory } from "@/shared/data/reference-queries";
import { useT } from "@/shared/i18n/useT";
import { EMPTY_TEXT } from "@/shared/constants/display";
import {
  usePvFulfillmentSettings,
  usePvPickupPoints,
  useSavePvFulfillmentSettings,
  useSavePvPickupPoint,
} from "@/modules/pv-orders/hooks/use-pv-orders";
import type {
  PvFulfillmentSettings,
  PvPickupPoint,
  PvPickupPointPayload,
} from "@/modules/pv-orders/types/pv-orders.types";
import { Chip, StatusTabs } from "./pv-orders-ui";
import {
  isStale,
  key,
  useFormatters,
  usePvOrderPermissions,
} from "./pv-orders-utils";
import "./pv-orders.css";

const READY_AFTER: PvPickupPoint["ready_after"][] = [
  "SAME_DAY_4H",
  "NEXT_DAY",
  "TWO_DAYS",
];

const EMPTY_POINT: Required<
  Omit<PvPickupPointPayload, "phone" | "maps_url">
> & { phone: string; maps_url: string } = {
  code: "",
  name: "",
  address: "",
  phone: "",
  warehouse_id: "",
  open_days: "1111110",
  open_time: "08:00",
  close_time: "17:30",
  ready_after: "SAME_DAY_4H",
  maps_url: "",
  is_visible: true,
  sort_order: 0,
};

function useWarehouseOptions() {
  const query = useWarehouseDirectory();
  return useMemo(
    () =>
      (query.data ?? []).map((row) => ({
        value: String(row.id ?? ""),
        label: String(row.name ?? row.code ?? row.id ?? ""),
      })),
    [query.data],
  );
}

export function PvFulfillmentPage() {
  const t = useT();
  const [tab, setTab] = useState("points");
  return (
    <div className="pvo-page" data-testid="pv-fulfillment-page">
      <header className="pvo-heading">
        <div>
          <h1>{t("pvOrders.fulfillment.title")}</h1>
          <p>{t("pvOrders.fulfillment.subtitle")}</p>
        </div>
      </header>
      <section className="pvo-panel">
        <StatusTabs
          ariaLabel={t("pvOrders.fulfillment.tabsAria")}
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "points", label: t("pvOrders.fulfillment.tabPoints") },
            { value: "settings", label: t("pvOrders.fulfillment.tabSettings") },
          ]}
        />
        {tab === "points" ? <PickupPointsPanel /> : <SettingsPanel />}
      </section>
    </div>
  );
}

function PickupPointsPanel() {
  const t = useT();
  const perms = usePvOrderPermissions();
  const points = usePvPickupPoints();
  const save = useSavePvPickupPoint();
  const warehouses = useWarehouseOptions();
  const [editing, setEditing] = useState<PvPickupPoint | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState(EMPTY_POINT);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const openForm = (point: PvPickupPoint | null) => {
    setEditing(point);
    setCreating(point === null);
    setErrors({});
    setForm(
      point
        ? {
            code: point.code,
            name: point.name,
            address: point.address,
            phone: point.phone ?? "",
            warehouse_id: point.warehouse.id,
            open_days: point.open_days,
            open_time: point.open_time,
            close_time: point.close_time,
            ready_after: point.ready_after,
            maps_url: point.maps_url ?? "",
            is_visible: point.is_visible,
            sort_order: point.sort_order,
          }
        : { ...EMPTY_POINT, warehouse_id: warehouses[0]?.value ?? "" },
    );
  };
  const close = () => {
    setEditing(null);
    setCreating(false);
  };
  const set = <K extends keyof typeof form>(
    field: K,
    value: (typeof form)[K],
  ) => setForm((current) => ({ ...current, [field]: value }));

  const submit = () => {
    save.mutate(
      {
        id: editing?.id,
        version: editing?.version,
        payload: {
          ...form,
          phone: form.phone.trim() || null,
          maps_url: form.maps_url.trim() || null,
        },
      },
      {
        onSuccess: () => {
          toast.success(t("pvOrders.fulfillment.pointSaved"));
          close();
        },
        onError: (error) => {
          if (isStale(error)) {
            toast.error(t("pvOrders.common.stale"));
            close();
            return;
          }
          const fieldErrors = (
            error as {
              response?: { data?: { errors?: Record<string, string[]> } };
            }
          ).response?.data?.errors;
          if (fieldErrors) {
            setErrors(
              Object.fromEntries(
                Object.entries(fieldErrors).map(([field, list]) => [
                  field,
                  Array.isArray(list) ? list[0] : String(list),
                ]),
              ),
            );
          }
          toast.error(getMutationErrorMessage(error));
        },
      },
    );
  };

  const toggleDay = (index: number) => {
    const days = form.open_days.split("");
    days[index] = days[index] === "1" ? "0" : "1";
    set("open_days", days.join(""));
  };

  const rows = points.data ?? [];

  return (
    <>
      {perms.canManageFulfillment ? (
        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            padding: "16px 16px 0",
          }}
        >
          <ActionButton kind="create" onClick={() => openForm(null)}>
            {t("pvOrders.fulfillment.addPoint")}
          </ActionButton>
        </div>
      ) : null}
      {rows.length === 0 && !points.isLoading ? (
        <p className="pvo-empty">{t("pvOrders.fulfillment.emptyPoints")}</p>
      ) : (
        <div className="pvo-points">
          {rows.map((point) => (
            <article
              key={point.id}
              className="pvo-point"
              data-visible={point.is_visible}
            >
              <header>
                <div>
                  <h3>{point.name}</h3>
                  <span className="pvo-sub">{point.code}</span>
                </div>
                <Chip tone={point.is_visible ? "success" : undefined}>
                  {point.is_visible
                    ? t("pvOrders.fulfillment.visible")
                    : t("pvOrders.fulfillment.hidden")}
                </Chip>
              </header>
              <span>{point.address}</span>
              <span className="pvo-sub">
                {t("pvOrders.fulfillment.hours", {
                  open: point.open_time,
                  close: point.close_time,
                })}
                {" · "}
                {t(key(`pvOrders.fulfillment.${point.ready_after}`))}
              </span>
              <span className="pvo-sub">
                {t("pvOrders.fulfillment.warehouse")}
                {": "}
                {point.warehouse.name ?? EMPTY_TEXT}
              </span>
              <footer>
                <Chip tone={point.open_orders > 0 ? "warning" : undefined}>
                  {t("pvOrders.fulfillment.openOrders", {
                    count: point.open_orders,
                  })}
                </Chip>
                {perms.canManageFulfillment ? (
                  <button
                    type="button"
                    className="pvo-edit"
                    aria-label={t("pvOrders.fulfillment.editPoint")}
                    onClick={() => openForm(point)}
                  >
                    <EditOutlined />
                  </button>
                ) : null}
              </footer>
            </article>
          ))}
        </div>
      )}

      <UiDialog
        open={creating || editing !== null}
        onClose={close}
        className="pvo-dialog"
        maxWidth="md"
        fullWidth
        title={
          editing
            ? t("pvOrders.fulfillment.editPoint")
            : t("pvOrders.fulfillment.addPoint")
        }
        actions={
          <>
            <ActionButton kind="cancel" onClick={close}>
              {t("pvOrders.common.cancel")}
            </ActionButton>
            <UiButton
              appearance="filled"
              onClick={submit}
              loading={save.isPending}
              disabled={save.isPending}
            >
              {t("pvOrders.common.save")}
            </UiButton>
          </>
        }
      >
        <div className="pvo-form" style={{ paddingTop: 6 }}>
          <UiTextField
            label={t("pvOrders.fulfillment.code")}
            value={form.code}
            onChange={(event) => set("code", event.target.value.toUpperCase())}
            error={Boolean(errors.code)}
            helperText={errors.code}
            required
          />
          <UiTextField
            label={t("pvOrders.fulfillment.name")}
            value={form.name}
            onChange={(event) => set("name", event.target.value)}
            error={Boolean(errors.name)}
            helperText={errors.name}
            required
          />
          <div className="full">
            <UiTextField
              label={t("pvOrders.fulfillment.address")}
              value={form.address}
              onChange={(event) => set("address", event.target.value)}
              error={Boolean(errors.address)}
              helperText={errors.address}
              fullWidth
              required
            />
          </div>
          <UiTextField
            label={t("pvOrders.fulfillment.phone")}
            value={form.phone}
            onChange={(event) => set("phone", event.target.value)}
          />
          <UiSelect
            label={t("pvOrders.fulfillment.warehouse")}
            value={form.warehouse_id}
            onChange={(value) => set("warehouse_id", value)}
            options={warehouses}
            fullWidth
            error={Boolean(errors.warehouse_id)}
            helperText={errors.warehouse_id}
          />
          <UiTextField
            type="time"
            label={t("pvOrders.fulfillment.openTime")}
            value={form.open_time}
            onChange={(event) => set("open_time", event.target.value)}
            slotProps={{ inputLabel: { shrink: true } }}
          />
          <UiTextField
            type="time"
            label={t("pvOrders.fulfillment.closeTime")}
            value={form.close_time}
            onChange={(event) => set("close_time", event.target.value)}
            error={Boolean(errors.close_time)}
            helperText={errors.close_time}
            slotProps={{ inputLabel: { shrink: true } }}
          />
          <div className="full">
            <span className="pvo-hint">
              {t("pvOrders.fulfillment.openDays")}
            </span>
            <div className="pvo-days">
              {[1, 2, 3, 4, 5, 6, 7].map((day, index) => (
                <button
                  key={day}
                  type="button"
                  className="pvo-day"
                  aria-pressed={form.open_days[index] === "1"}
                  onClick={() => toggleDay(index)}
                >
                  {t(key(`pvOrders.fulfillment.day${day}`))}
                </button>
              ))}
            </div>
          </div>
          <UiSelect
            label={t("pvOrders.fulfillment.readyAfter")}
            value={form.ready_after}
            onChange={(value) =>
              set("ready_after", value as PvPickupPoint["ready_after"])
            }
            options={READY_AFTER.map((value) => ({
              value,
              label: t(key(`pvOrders.fulfillment.${value}`)),
            }))}
            fullWidth
          />
          <UiTextField
            type="number"
            label={t("pvOrders.fulfillment.sortOrder")}
            value={form.sort_order}
            onChange={(event) =>
              set("sort_order", Number(event.target.value) || 0)
            }
          />
          <div className="full">
            <UiTextField
              label={t("pvOrders.fulfillment.mapsUrl")}
              value={form.maps_url}
              onChange={(event) => set("maps_url", event.target.value)}
              fullWidth
            />
          </div>
          <label className="pvo-switch full">
            <input
              type="checkbox"
              checked={form.is_visible}
              onChange={(event) => set("is_visible", event.target.checked)}
            />
            {t("pvOrders.fulfillment.isVisible")}
          </label>
        </div>
      </UiDialog>
    </>
  );
}

function SettingsPanel() {
  const t = useT();
  const fmt = useFormatters();
  const perms = usePvOrderPermissions();
  const query = usePvFulfillmentSettings();
  const save = useSavePvFulfillmentSettings();
  const warehouses = useWarehouseOptions();
  const [form, setForm] = useState<PvFulfillmentSettings | null>(null);
  const readOnly = !perms.canManageFulfillment;

  useEffect(() => {
    if (query.data) setForm(query.data.settings);
  }, [query.data]);

  if (!form || !query.data) {
    return (
      <p className="pvo-empty">
        {query.isError
          ? t("pvOrders.common.loadError")
          : t("pvOrders.common.empty")}
      </p>
    );
  }

  const set = <K extends keyof PvFulfillmentSettings>(
    field: K,
    value: PvFulfillmentSettings[K],
  ) =>
    setForm((current) => (current ? { ...current, [field]: value } : current));

  const submit = () => {
    save.mutate(
      { version: query.data.version, settings: form },
      {
        onSuccess: () => toast.success(t("pvOrders.fulfillment.settingsSaved")),
        onError: (error) => {
          if (isStale(error)) {
            toast.error(t("pvOrders.common.stale"));
            void query.refetch();
            return;
          }
          toast.error(getMutationErrorMessage(error));
        },
      },
    );
  };

  const AUTO = "AUTO";

  return (
    <div className="pvo-settings">
      {readOnly ? (
        <p className="pvo-note">{t("pvOrders.fulfillment.readOnly")}</p>
      ) : null}
      <p className="pvo-preview">
        {t("pvOrders.fulfillment.preview", {
          fee: fmt.money(form.shipping_fee),
          free: fmt.money(form.free_shipping_from),
          from: form.earliest_days,
          to: form.max_advance_days,
        })}
      </p>
      <div className="pvo-form">
        <label className="pvo-switch">
          <input
            type="checkbox"
            checked={form.delivery_enabled}
            disabled={readOnly}
            onChange={(event) => set("delivery_enabled", event.target.checked)}
          />
          {t("pvOrders.fulfillment.deliveryEnabled")}
        </label>
        <label className="pvo-switch">
          <input
            type="checkbox"
            checked={form.pickup_enabled}
            disabled={readOnly}
            onChange={(event) => set("pickup_enabled", event.target.checked)}
          />
          {t("pvOrders.fulfillment.pickupEnabled")}
        </label>
        <UiTextField
          type="number"
          label={t("pvOrders.fulfillment.shippingFee")}
          value={form.shipping_fee}
          disabled={readOnly}
          onChange={(event) =>
            set("shipping_fee", Number(event.target.value) || 0)
          }
        />
        <UiTextField
          type="number"
          label={t("pvOrders.fulfillment.freeFrom")}
          value={form.free_shipping_from}
          disabled={readOnly}
          onChange={(event) =>
            set("free_shipping_from", Number(event.target.value) || 0)
          }
        />
        <UiTextField
          type="number"
          label={t("pvOrders.fulfillment.earliestDays")}
          value={form.earliest_days}
          disabled={readOnly}
          onChange={(event) =>
            set("earliest_days", Number(event.target.value) || 0)
          }
        />
        <UiTextField
          type="number"
          label={t("pvOrders.fulfillment.maxDays")}
          value={form.max_advance_days}
          disabled={readOnly}
          onChange={(event) =>
            set("max_advance_days", Number(event.target.value) || 1)
          }
        />
        <UiTextField
          type="time"
          label={t("pvOrders.fulfillment.cutoff")}
          value={form.cutoff_time ?? ""}
          disabled={readOnly}
          helperText={t("pvOrders.fulfillment.cutoffHint")}
          onChange={(event) => set("cutoff_time", event.target.value || null)}
          slotProps={{ inputLabel: { shrink: true } }}
        />
        <UiSelect
          label={t("pvOrders.fulfillment.defaultWarehouse")}
          value={form.default_delivery_warehouse_id ?? AUTO}
          disabled={readOnly}
          onChange={(value) =>
            set("default_delivery_warehouse_id", value === AUTO ? null : value)
          }
          options={[
            {
              value: AUTO,
              label: t("pvOrders.fulfillment.defaultWarehouseAuto"),
            },
            ...warehouses,
          ]}
          fullWidth
        />
        <div className="full pvo-slots">
          <span className="pvo-section-title">
            {t("pvOrders.fulfillment.timeSlots")}
          </span>
          {form.time_slots.map((slot, index) => (
            <div className="pvo-slot" key={index}>
              <UiTextField
                size="small"
                label={t("pvOrders.fulfillment.slotCode")}
                value={slot.code}
                disabled={readOnly}
                onChange={(event) =>
                  set(
                    "time_slots",
                    form.time_slots.map((item, i) =>
                      i === index
                        ? { ...item, code: event.target.value }
                        : item,
                    ),
                  )
                }
              />
              <UiTextField
                size="small"
                label={t("pvOrders.fulfillment.slotLabel")}
                value={slot.label}
                disabled={readOnly}
                onChange={(event) =>
                  set(
                    "time_slots",
                    form.time_slots.map((item, i) =>
                      i === index
                        ? { ...item, label: event.target.value }
                        : item,
                    ),
                  )
                }
              />
              <UiButton
                appearance="text"
                color="error"
                disabled={readOnly || form.time_slots.length <= 1}
                aria-label={t("pvOrders.fulfillment.removeSlot")}
                onClick={() =>
                  set(
                    "time_slots",
                    form.time_slots.filter((_, i) => i !== index),
                  )
                }
              >
                <DeleteOutlined />
              </UiButton>
            </div>
          ))}
          {!readOnly && form.time_slots.length < 8 ? (
            <div>
              <UiButton
                appearance="outlined"
                startIcon={<PlusOutlined />}
                onClick={() =>
                  set("time_slots", [
                    ...form.time_slots,
                    { code: "", label: "" },
                  ])
                }
              >
                {t("pvOrders.fulfillment.addSlot")}
              </UiButton>
            </div>
          ) : null}
        </div>
        <div className="full">
          <UiTextField
            label={t("pvOrders.fulfillment.checkoutNote")}
            value={form.checkout_note ?? ""}
            disabled={readOnly}
            multiline
            minRows={2}
            fullWidth
            onChange={(event) =>
              set("checkout_note", event.target.value || null)
            }
          />
        </div>
      </div>
      {!readOnly ? (
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
          <UiButton
            appearance="outlined"
            onClick={() => setForm(query.data.settings)}
            disabled={save.isPending}
          >
            {t("pvOrders.common.cancel")}
          </UiButton>
          <UiButton
            appearance="filled"
            onClick={submit}
            loading={save.isPending}
            disabled={save.isPending}
          >
            {t("pvOrders.common.save")}
          </UiButton>
        </div>
      ) : null}
    </div>
  );
}
