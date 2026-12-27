/**
 * Hằng số và hook dùng chung (tách khỏi file component để giữ fast refresh).
 */
import { useEffect, useState } from "react";
import { useLanguageStore } from "@/shared/i18n/language.store";
import { useT } from "@/shared/i18n/useT";
import { EMPTY_TEXT } from "@/shared/constants/display";
import type { MessageKey } from "@/shared/i18n/messages";
import { useAuthStore } from "@/shared/store/auth.store";
import {
  WMS_PERMISSION_CATALOG as P,
  hasAnyWmsPermission,
} from "@/shared/constants/wms-permissions";
import { normalizeError } from "@/shared/api/api-error";
import type { NumberRule } from "@/shared/validation/number-rules";
import type {
  PvFulfillmentMethod,
  PvOrderStatus,
  PvQuoteStatus,
} from "@/modules/pv-orders/types/pv-orders.types";

export const ORDER_STATUSES: PvOrderStatus[] = [
  "NEW",
  "CONFIRMED",
  "PREPARING",
  "SHIPPING",
  "READY",
  "DONE",
  "CANCELLED",
];

export const STATUS_TONE: Record<PvOrderStatus, string> = {
  NEW: "warning",
  CONFIRMED: "primary",
  PREPARING: "primary",
  SHIPPING: "primary",
  READY: "primary",
  DONE: "success",
  CANCELLED: "danger",
};

export const QUOTE_STATUSES: PvQuoteStatus[] = [
  "RECEIVED",
  "CONTACTED",
  "CONVERTED",
  "CLOSED",
];

export const QUOTE_TONE: Record<PvQuoteStatus, string> = {
  RECEIVED: "warning",
  CONTACTED: "primary",
  CONVERTED: "success",
  CLOSED: "neutral",
};

/** Yêu cầu tư vấn còn cần xử lý (chưa chốt đơn, chưa đóng). */
export const isQuoteOpen = (status: PvQuoteStatus) =>
  status === "RECEIVED" || status === "CONTACTED";

/** Số ngắn nhất gõ đủ: "912345678" (bỏ số 0 đầu). */
const FULL_PHONE_DIGITS = 9;
/** BE lưu SĐT mã hóa, chỉ tra được khi có đủ số. */
export const isFullPhone = (value: string) =>
  value.replace(/\D/g, "").length >= FULL_PHONE_DIGITS;

/** Các bước theo phương thức — khớp PvOrder::FLOW ở BE. */
export const FLOW_STEPS: Record<PvFulfillmentMethod, PvOrderStatus[]> = {
  DELIVERY: ["NEW", "CONFIRMED", "PREPARING", "SHIPPING", "DONE"],
  PICKUP: ["NEW", "CONFIRMED", "PREPARING", "READY", "DONE"],
};

/** Khớp giới hạn của BE: PATCH pv-admin/orders/{id}/prices. */
export const QUOTE_PRICE_RULE: NumberRule = {
  integer: true,
  min: 1,
  max: 9_999_999_999,
};

export function key(path: string): MessageKey {
  return path as MessageKey;
}

function locale(language: string) {
  return language === "en" ? "en-US" : language === "zh" ? "zh-CN" : "vi-VN";
}

export function useFormatters() {
  const t = useT();
  const language = useLanguageStore((state) => state.language);
  const loc = locale(language);
  const money = (value: number | null | undefined) =>
    value === null || value === undefined
      ? t("pvOrders.common.noPrice")
      : t("pvOrders.common.currency", {
          value: Math.round(value).toLocaleString(loc),
        });
  const date = (value: string | null | undefined) => {
    if (!value) return EMPTY_TEXT;
    const parsed = new Date(value.length === 10 ? `${value}T00:00:00` : value);
    return Number.isNaN(parsed.getTime())
      ? value
      : parsed.toLocaleDateString(loc, {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        });
  };
  const dateTime = (value: string | null | undefined) => {
    if (!value) return EMPTY_TEXT;
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime())
      ? value
      : parsed.toLocaleString(loc, {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        });
  };
  const number = (value: number) => value.toLocaleString(loc);
  return { money, date, dateTime, number };
}

/** 412 STALE_VERSION / 409 → báo người dùng dữ liệu vừa đổi. */
export function isStale(error: unknown) {
  const status = normalizeError(error).status;
  return status === 409 || status === 412;
}

/** Lỗi đầu tiên của từng trường trong phản hồi 422. */
export function firstErrors(
  errors: Record<string, string[] | string> | undefined,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(errors ?? {}).map(([field, list]) => [
      field,
      Array.isArray(list) ? list[0] : list,
    ]),
  );
}

/** Debounce đơn giản cho ô tìm kiếm — tránh gọi API mỗi lần gõ phím. */
export function useDebounced<T>(value: T, delay = 350): T {
  const [current, setCurrent] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setCurrent(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return current;
}

/** Quyền thao tác trên nhóm màn đơn hàng App PV. */
export function usePvOrderPermissions() {
  const isSuperAdmin = useAuthStore((state) => state.isSuperAdmin);
  const codes = useAuthStore((state) => state.permissionCodes);
  const has = (code: string) =>
    hasAnyWmsPermission(codes, [code], isSuperAdmin);
  return {
    canProcess: has(P.PV_ORDER_PROCESS),
    canCancel: has(P.PV_ORDER_CANCEL),
    canProcessQuote: has(P.PV_QUOTE_PROCESS),
    canManageFulfillment: has(P.PV_FULFILLMENT_MANAGE),
  };
}
