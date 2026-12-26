import { http } from "@/shared/api/http";
import { API_ENDPOINTS } from "@/shared/api/endpoints";

/**
 * Chương trình khuyến mại — chỉ dùng trên WMS khi lập toa hàng, không gửi MISA.
 * BE: docs/Promotion_Backend_Flow.md. Quyền: xem = sku.view, soạn = sku.manage.
 */

export type PromotionPhase = "RUNNING" | "UPCOMING" | "ENDED" | "PAUSED";
export type PromotionPeriodType = "RANGE" | "MONTH" | "QUARTER" | "NONE";
export type PromotionRewardType = "GIFT_SKU" | "GIFT_OTHER" | "CASH" | "PCT";
export type PromotionRewardTarget = "ITEM" | "ORDER" | "CONDITION_ITEMS";
/** Nhiều chiết khấu: trừ cùng lúc trên giá gốc, hoặc lần lượt theo thứ tự ưu đãi. */
export type PromotionDiscountMode = "PARALLEL" | "SEQUENTIAL";
export type PromotionPayNowType = "NONE" | "PCT" | "AMOUNT";

export interface PromotionSkuRef {
  id: string;
  code: string;
  name: string;
  unit: string | null;
}

export interface PromotionReward {
  id: number;
  type: PromotionRewardType;
  qty: number | null;
  gift_skus: PromotionSkuRef[];
  gift_name: string | null;
  gift_unit: string | null;
  gift_value: number | null;
  amount: number | null;
  percent: number | null;
  max_amount: number | null;
  target: PromotionRewardTarget | null;
}

export interface Promotion {
  id: string;
  code: string;
  name: string;
  status: "ACTIVE" | "PAUSED";
  phase: PromotionPhase;
  period_type: PromotionPeriodType;
  starts_on: string | null;
  ends_on: string | null;
  repeat: boolean;
  buy_min_qty: number;
  /** null = không giới hạn. */
  buy_max_qty: number | null;
  primary_skus: PromotionSkuRef[];
  with_items: Array<PromotionSkuRef & { min_qty: number }>;
  with_logic: "ALL" | "ANY";
  is_multiple: boolean;
  discount_mode: PromotionDiscountMode;
  rewards: PromotionReward[];
  pay_now_type: PromotionPayNowType;
  pay_now_value: number | null;
  stackable: boolean;
  warehouses: Array<{ id: string; code: string; name: string }>;
  quota: number | null;
  remaining: number | null;
  version: number;
  summary: string;
}

export interface PromotionRewardInput {
  type: PromotionRewardType;
  qty?: number | null;
  gift_sku_ids?: string[];
  gift_name?: string | null;
  gift_unit?: string | null;
  gift_value?: number | null;
  amount?: number | null;
  percent?: number | null;
  max_amount?: number | null;
  target?: PromotionRewardTarget | null;
}

export interface PromotionInput {
  name: string;
  status: "ACTIVE" | "PAUSED";
  period_type: PromotionPeriodType;
  starts_on?: string | null;
  ends_on?: string | null;
  period_year?: number | null;
  period_index?: number | null;
  repeat?: boolean;
  primary_sku_ids: string[];
  buy_min_qty: number;
  buy_max_qty: number | null;
  with_items: Array<{ sku_id: string; min_qty: number }>;
  with_logic: "ALL" | "ANY";
  is_multiple: boolean;
  discount_mode: PromotionDiscountMode;
  rewards: PromotionRewardInput[];
  pay_now_type: PromotionPayNowType;
  pay_now_value?: number | null;
  stackable: boolean;
  warehouse_ids: string[];
  quota?: number | null;
}

export async function listPromotions(params: {
  sku_id?: string;
  phase?: PromotionPhase;
  keyword?: string;
  per_page?: number;
}): Promise<Promotion[]> {
  const result = await http.getPage<Promotion[]>(API_ENDPOINTS.PROMOTIONS, {
    params: { per_page: 50, ...params },
  });
  return result.data ?? [];
}

/** sku_id → số chương trình đang chạy/sắp chạy (cột "Khuyến mại"). */
export async function getPromotionCounts(
  skuIds: string[],
): Promise<Record<string, number>> {
  const ids = [...new Set(skuIds.filter(Boolean))].slice(0, 200);
  if (!ids.length) return {};
  return (
    (await http.get<Record<string, number>>(API_ENDPOINTS.PROMOTIONS_COUNTS, {
      params: { sku_ids: ids.join(",") },
    })) ?? {}
  );
}

export function createPromotion(input: PromotionInput): Promise<Promotion> {
  return http.post<Promotion>(API_ENDPOINTS.PROMOTIONS, input);
}

export function updatePromotion(
  id: string,
  version: number,
  input: PromotionInput,
): Promise<Promotion> {
  return http.put<Promotion>(
    API_ENDPOINTS.PROMOTION_DETAIL.replace(":id", encodeURIComponent(id)),
    input,
    { headers: { "If-Match": String(version) } },
  );
}

/** Gắn SKU đang sửa vào chương trình có sẵn (thêm vào nhóm SKU chính). */
export function attachSkuToPromotion(
  id: string,
  skuId: string,
): Promise<Promotion> {
  return http.post<Promotion>(
    API_ENDPOINTS.PROMOTION_ATTACH_SKU.replace(":id", encodeURIComponent(id)),
    { sku_id: skuId },
  );
}
