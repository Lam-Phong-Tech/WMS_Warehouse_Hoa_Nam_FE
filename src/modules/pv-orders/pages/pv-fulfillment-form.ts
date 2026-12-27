/**
 * Logic thuần của form cấu hình giao hàng App PV: đổi qua lại giữa dữ liệu BE và
 * giá trị đang gõ, tìm phần đã đổi, kiểm tra trước khi lưu.
 */
import type {
  PvFulfillmentSettings,
  PvTimeSlot,
} from "@/modules/pv-orders/types/pv-orders.types";
import { checkNumber, type NumberRule } from "@/shared/validation/number-rules";
import type { MessageKey } from "@/shared/i18n/messages";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export const isTime = (value: string) => TIME.test(value);

/** "8", "800", "8:0", "8h30" → "08:00", "08:00", "08:00", "08:30"; không hiểu thì giữ nguyên. */
export function normalizeTime(raw: string): string {
  const text = raw.trim();
  const match =
    /^(\d{1,2})\D(\d{0,2})$/.exec(text) ?? /^(\d{1,2})(\d{2})?$/.exec(text);
  if (!match) return text;
  const time = `${match[1].padStart(2, "0")}:${(match[2] ?? "").padEnd(2, "0")}`;
  return isTime(time) ? time : text;
}

export interface SlotForm {
  code: string;
  /** Nhãn BE đang lưu; chỉ dùng khi nhãn không phải dạng "từ - đến". */
  label: string;
  /** null: nhãn tự do cũ (VD "Buổi sáng"), sửa như một dòng chữ. */
  range: [from: string, to: string] | null;
}

function slotToForm(slot: PvTimeSlot): SlotForm {
  const match = /^\s*(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})\s*$/.exec(
    slot.label,
  );
  return {
    ...slot,
    range: match ? [normalizeTime(match[1]), normalizeTime(match[2])] : null,
  };
}

const slotLabel = (slot: SlotForm) =>
  slot.range ? slot.range.join(" - ") : slot.label.trim();
/** "08:00", "12:30" → "08-1230". */
const slotCode = (range: [string, string]) =>
  range.map((time) => time.replace(":", "").replace(/00$/, "")).join("-");

export interface FulfillmentForm {
  delivery_enabled: boolean;
  pickup_enabled: boolean;
  shipping_fee: string;
  free_shipping_from: string;
  earliest_days: string;
  max_advance_days: string;
  cutoff_time: string;
  time_slots: SlotForm[];
  /** "" = tự động. */
  default_delivery_warehouse_id: string;
  /** Mã tỉnh → kho. */
  province_warehouses: [province: string, warehouseId: string][];
  checkout_note: string;
}
export type FulfillmentDraft = Partial<FulfillmentForm>;

export function settingsToForm(s: PvFulfillmentSettings): FulfillmentForm {
  return {
    delivery_enabled: s.delivery_enabled,
    pickup_enabled: s.pickup_enabled,
    shipping_fee: String(s.shipping_fee),
    free_shipping_from: String(s.free_shipping_from),
    earliest_days: String(s.earliest_days),
    max_advance_days: String(s.max_advance_days),
    cutoff_time: s.cutoff_time ?? "",
    time_slots: s.time_slots.map(slotToForm),
    default_delivery_warehouse_id: s.default_delivery_warehouse_id ?? "",
    province_warehouses: Object.entries(s.province_warehouses ?? {}),
    checkout_note: s.checkout_note ?? "",
  };
}

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

/** Các trường khác bản đang lưu; sửa rồi trả về như cũ thì không tính. */
export function changedFields(
  base: FulfillmentForm,
  draft: FulfillmentDraft,
): (keyof FulfillmentForm)[] {
  return (Object.keys(draft) as (keyof FulfillmentForm)[]).filter(
    (field) => !same(base[field], draft[field]),
  );
}

const whole = (min: number, max: number) =>
  ({ min, max, integer: true, required: true }) satisfies NumberRule;
/** Cùng giới hạn với PvFulfillmentAdminController::validateSettings. */
export const FEE_RULE = whole(0, 10_000_000);
export const FREE_RULE = whole(0, 1_000_000_000);
export const EARLIEST_RULE = whole(0, 30);
export const MAX_DAYS_RULE = whole(1, 90);
export const MAX_SLOTS = 8;

type Translate = (key: MessageKey) => string;

/** Lỗi theo tên trường của BE; khung giờ thứ i là `time_slots.i`. */
export function validateFulfillment(
  form: FulfillmentForm,
  t: Translate,
): Record<string, string> {
  const errors: Record<string, string> = {};
  const numbers: [keyof FulfillmentForm, NumberRule][] = [
    ["shipping_fee", FEE_RULE],
    ["free_shipping_from", FREE_RULE],
    ["earliest_days", EARLIEST_RULE],
    ["max_advance_days", MAX_DAYS_RULE],
  ];
  for (const [field, rule] of numbers) {
    const check = checkNumber(form[field] as string, rule);
    if (!check.ok) errors[field] = check.message;
  }
  if (
    !errors.earliest_days &&
    !errors.max_advance_days &&
    Number(form.max_advance_days) < Number(form.earliest_days)
  ) {
    errors.max_advance_days = t("pvOrders.fulfillment.maxDaysError");
  }
  if (form.cutoff_time && !isTime(form.cutoff_time)) {
    errors.cutoff_time = t("pvOrders.fulfillment.timeError");
  }
  const seen = new Set<string>();
  form.time_slots.forEach((slot, index) => {
    const field = `time_slots.${index}`;
    const label = slotLabel(slot);
    if (slot.range && !slot.range.every(isTime)) {
      errors[field] = t("pvOrders.fulfillment.timeError");
    } else if (slot.range && slot.range[0] >= slot.range[1]) {
      errors[field] = t("pvOrders.fulfillment.slotOrderError");
    } else if (!label) {
      errors[field] = t("pvOrders.fulfillment.required");
    } else if (seen.has(label)) {
      errors[field] = t("pvOrders.fulfillment.slotDuplicate");
    }
    seen.add(label);
  });
  return errors;
}

/**
 * Khung giờ không đổi thì giữ nguyên mã, vì đơn đã đặt đang trỏ tới mã đó. Khung
 * mới hoặc đã đổi giờ thì lấy mã theo giờ.
 */
function slotsToPayload(slots: SlotForm[], saved: SlotForm[]): PvTimeSlot[] {
  const kept = slots.map((slot) =>
    slot.code &&
    (!slot.range ||
      saved.some(
        (old) => old.code === slot.code && same(old.range, slot.range),
      ))
      ? slot.code
      : null,
  );
  const used = new Set(kept.filter((code) => code !== null));
  return slots.map((slot, index) => {
    let code = kept[index];
    if (code === null) {
      const wanted = slotCode(slot.range ?? ["", ""]);
      code = wanted;
      for (let n = 2; used.has(code); n += 1) code = `${wanted}-${n}`;
      used.add(code);
    }
    return { code, label: slotLabel(slot) };
  });
}

/** Chỉ gửi phần đã đổi để không ghi đè trường người khác vừa sửa. */
export function draftToPayload(
  base: FulfillmentForm,
  draft: FulfillmentDraft,
): Partial<PvFulfillmentSettings> {
  const form = { ...base, ...draft };
  const all: PvFulfillmentSettings = {
    delivery_enabled: form.delivery_enabled,
    pickup_enabled: form.pickup_enabled,
    shipping_fee: Number(form.shipping_fee),
    free_shipping_from: Number(form.free_shipping_from),
    earliest_days: Number(form.earliest_days),
    max_advance_days: Number(form.max_advance_days),
    cutoff_time: form.cutoff_time || null,
    time_slots: slotsToPayload(form.time_slots, base.time_slots),
    default_delivery_warehouse_id: form.default_delivery_warehouse_id || null,
    province_warehouses: Object.fromEntries(form.province_warehouses),
    checkout_note: form.checkout_note.trim() || null,
  };
  return Object.fromEntries(
    changedFields(base, draft).map((field) => [field, all[field]]),
  );
}

/** "1111110" → "T2 – T7"; ngày rời thì liệt kê. */
export function openDaysText(days: string, names: string[], everyDay: string) {
  const open = names.filter((_, index) => days[index] === "1");
  if (open.length === 7) return everyDay;
  if (open.length > 2 && /^0*1+0*$/.test(days)) {
    return `${open[0]} – ${open[open.length - 1]}`;
  }
  return open.join(", ");
}
