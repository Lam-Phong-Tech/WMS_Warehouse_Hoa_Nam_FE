import type { PromotionDiscountMode } from "@/modules/master-data/services/promotion.service";

/** Một khoản chiết khấu của chương trình, theo thứ tự trên bảng ưu đãi. */
export interface DiscountStep {
  type: "CASH" | "PCT";
  /** Số tiền (CASH) hoặc phần trăm (PCT). */
  value: number;
  /** Mức giảm tối đa của khoản %. */
  max: number | null;
}

/**
 * Ví dụ cho đơn mua một sản phẩm, cùng cách tính với `PromotionEvaluator` của BE:
 * trừ cùng lúc thì mọi khoản tính trên giá gốc, trừ lần lượt thì khoản sau tính
 * trên phần còn lại của khoản trước.
 */
export function discountExample(
  price: number,
  steps: DiscountStep[],
  mode: PromotionDiscountMode,
) {
  let left = price;
  const cuts = steps.map((step) => {
    const base = mode === "SEQUENTIAL" ? left : price;
    const raw =
      step.type === "CASH"
        ? step.value
        : Math.min((base * step.value) / 100, step.max ?? Infinity);
    const cut = Math.min(left, raw);
    left -= cut;
    return { step, base, cut };
  });
  return { cuts, left };
}

/**
 * Đổi chỗ khoản chiết khấu với khoản liền trước hoặc liền sau. Dòng hàng tặng
 * nằm giữa đứng yên vì không tính vào thứ tự trừ.
 */
export function moveDiscount<T extends { key: number; type: string }>(
  rewards: T[],
  key: number,
  step: -1 | 1,
): T[] {
  const order = rewards.filter((r) => isDiscount(r.type));
  const other = order[order.findIndex((r) => r.key === key) + step];
  const self = order.find((r) => r.key === key);
  if (!other || !self) return rewards;
  return rewards.map((r) => (r === self ? other : r === other ? self : r));
}

export const isDiscount = (type: string): type is "CASH" | "PCT" =>
  type === "CASH" || type === "PCT";
