import { ActionButton } from "@/shared/components/actions";
import { UiStatusBadge } from "@/shared/ui";
import {
  formatVnd,
  usePromotionCopy,
} from "@/modules/master-data/components/promotion-copy";
import type { SalesInvoiceCalculation } from "@/modules/sales/services/sales-invoice.service";

/** Khuyến mại của chứng từ: chương trình đang áp dụng, quà chờ chọn, quà đã bỏ và gợi ý mua thêm. */
export function SalesPromotionBox({
  calc,
  readOnly,
  onRestoreGift,
}: {
  calc: SalesInvoiceCalculation;
  readOnly: boolean;
  onRestoreGift: (rewardId: number) => void;
}) {
  const copy = usePromotionCopy();
  const { applied, alternatives, not_met: notMet } = calc.promotions;
  const near = readOnly
    ? []
    : notMet.filter(
        (item) => item.reason === "BUY_QTY" && Number(item.missing_qty) > 0,
      );
  if (
    !applied.length &&
    !near.length &&
    !alternatives.length &&
    !calc.skipped_gifts.length
  )
    return null;
  return (
    <ul
      className="hn-sales__promos"
      aria-label={copy("Khuyến mại", "Promotions")}
    >
      {applied.map((promo) => {
        const mine = <T extends { promotion_id: string | null }>(rows: T[]) =>
          rows.filter((row) => row.promotion_id === promo.promotion_id);
        const gifts = mine(calc.lines).filter((line) => line.is_gift);
        const pending = mine(calc.pending_gift_choices);
        const others = mine(calc.other_gifts);
        const skipped = mine(calc.skipped_gifts);
        const giftQty = [...gifts, ...others].reduce(
          (total, row) => total + Number(row.qty),
          0,
        );
        return (
          <li key={promo.promotion_id}>
            <b>
              {promo.code} · {promo.name}
            </b>
            {promo.summary ? <small>{promo.summary}</small> : null}
            <span>
              {pending.length ? (
                <UiStatusBadge
                  size="small"
                  tone="warning"
                  label={copy("Chưa chọn quà", "Gift not chosen")}
                />
              ) : giftQty ? (
                <UiStatusBadge
                  size="small"
                  tone="success"
                  label={copy(
                    `Đã thêm ${giftQty} quà`,
                    `${giftQty} gifts added`,
                  )}
                />
              ) : promo.value && !skipped.length ? (
                <UiStatusBadge
                  size="small"
                  tone="success"
                  label={copy(
                    `Giảm ${formatVnd(promo.value)}`,
                    `${formatVnd(promo.value)} off`,
                  )}
                />
              ) : null}{" "}
              {skipped.length ? (
                <UiStatusBadge
                  size="small"
                  tone="neutral"
                  label={copy("Đã bỏ quà", "Gift dropped")}
                />
              ) : null}{" "}
              {readOnly
                ? null
                : skipped.map((gift) => (
                    <ActionButton
                      key={gift.reward_id}
                      kind="create"
                      appearance="flat"
                      onClick={() => onRestoreGift(gift.reward_id)}
                    >
                      {copy("Thêm lại quà", "Add gift back")}
                    </ActionButton>
                  ))}
            </span>
          </li>
        );
      })}
      {alternatives.map((promo) => (
        <li key={promo.promotion_id}>
          <b>
            {promo.code} · {promo.name}
          </b>
          <small>
            {copy(
              "Đủ điều kiện nhưng không cộng dồn; đang dùng chương trình lợi hơn cho khách.",
              "Qualifies but cannot be combined; the better promotion is applied.",
            )}
          </small>
        </li>
      ))}
      {near.map((item) => (
        <li key={item.code}>
          <b>
            {item.code} · {item.name}
          </b>
          <small>
            {copy(
              `Mua thêm ${item.missing_qty} để được hưởng.`,
              `Buy ${item.missing_qty} more to qualify.`,
            )}
          </small>
        </li>
      ))}
    </ul>
  );
}
