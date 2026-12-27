export {
  useCopy as usePromotionCopy,
  type Copy as PromotionCopy,
} from "@/shared/i18n/useCopy";

/** Tiền VND hiển thị: 1.234.567. */
export const formatVnd = (value: number) =>
  Math.round(value).toLocaleString("vi-VN");
