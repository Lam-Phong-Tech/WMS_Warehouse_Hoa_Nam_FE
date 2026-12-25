/** Mục 4 của hộp soạn khuyến mại: chọn trừ cùng lúc hay lần lượt, đổi thứ tự và ví dụ. */
import { useState } from "react";
import { UiPriceField } from "@/shared/ui";
import type { PromotionDiscountMode } from "@/modules/master-data/services/promotion.service";
import type { NumberRule } from "@/shared/validation/number-rules";
import { discountExample, type DiscountStep } from "./promotion-discount-mode";
import { formatVnd, usePromotionCopy } from "./promotion-copy";

const PRICE_RULE = { min: 0, decimals: 2 } satisfies NumberRule;
const DEFAULT_PRICE = 150_000;

export function DiscountModeToggle({
  value,
  onChange,
}: {
  value: PromotionDiscountMode;
  onChange: (value: PromotionDiscountMode) => void;
}) {
  const copy = usePromotionCopy();
  const options: Array<[PromotionDiscountMode, string]> = [
    ["PARALLEL", copy("Trừ cùng lúc", "Deduct together")],
    ["SEQUENTIAL", copy("Trừ lần lượt", "Deduct in order")],
  ];
  return (
    <span
      className="promo-seg promo-seg--mode"
      role="group"
      aria-label={copy("Cách tính chiết khấu", "Discount calculation")}
    >
      {options.map(([mode, label]) => (
        <button
          key={mode}
          type="button"
          className={value === mode ? "on" : ""}
          aria-pressed={value === mode}
          onClick={() => onChange(mode)}
        >
          {label}
        </button>
      ))}
    </span>
  );
}

/** Số thứ tự trừ và hai nút lên, xuống của một dòng chiết khấu. */
export function DiscountOrderCell({
  position,
  total,
  onMove,
}: {
  /** 1 = trừ trước tiên. */
  position: number;
  total: number;
  onMove: (step: -1 | 1) => void;
}) {
  const copy = usePromotionCopy();
  const arrow = (step: -1 | 1, blocked: boolean, label: string) => (
    // aria-disabled thay cho disabled: bấm tới đầu/cuối không làm mất con trỏ bàn phím.
    <button
      type="button"
      className="promo-order__move"
      aria-label={label}
      title={label}
      aria-disabled={blocked}
      onClick={() => (blocked ? undefined : onMove(step))}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d={step < 0 ? "M8 13V3M4 7l4-4 4 4" : "M8 3v10M4 9l4 4 4-4"} />
      </svg>
    </button>
  );
  return (
    <div className="promo-order">
      <span className="promo-step__n">{position}</span>
      {arrow(
        -1,
        position === 1,
        copy(
          `Trừ khoản ${position} sớm hơn`,
          `Deduct item ${position} earlier`,
        ),
      )}
      {arrow(
        1,
        position === total,
        copy(`Trừ khoản ${position} sau`, `Deduct item ${position} later`),
      )}
    </div>
  );
}

export function DiscountExample({
  steps,
  mode,
  salePrice,
}: {
  steps: DiscountStep[];
  mode: PromotionDiscountMode;
  /** Đơn giá bán của SKU đang mở; chưa có thì dùng giá mẫu. */
  salePrice?: number | null;
}) {
  const copy = usePromotionCopy();
  const [price, setPrice] = useState(() => String(salePrice || DEFAULT_PRICE));
  const { cuts, left } = discountExample(Number(price) || 0, steps, mode);
  return (
    <div className="promo-example">
      <span className="promo-lb">
        {copy("Ví dụ mua 1 sản phẩm giá", "Example: 1 item priced")}
      </span>
      <UiPriceField
        size="small"
        className="promo-money"
        slotProps={{
          htmlInput: { "aria-label": copy("Giá ví dụ", "Example price") },
        }}
        rule={PRICE_RULE}
        value={price}
        onChange={setPrice}
      />
      <span className="promo-example__steps" aria-live="polite">
        {cuts.map(({ step, base, cut }, index) => (
          <span key={index}>
            → {copy("giảm", "less")}{" "}
            {step.type === "CASH"
              ? `${formatVnd(step.value)}đ`
              : `${step.value.toLocaleString("vi-VN")}% ${copy("của", "of")} ${formatVnd(base)}`}{" "}
            <em>(−{formatVnd(cut)})</em>
          </span>
        ))}
        <strong>
          → {copy("còn", "leaves")} {formatVnd(left)}đ
        </strong>
      </span>
    </div>
  );
}
