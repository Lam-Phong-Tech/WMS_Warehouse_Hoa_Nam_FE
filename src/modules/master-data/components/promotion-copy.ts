import { useLanguageStore } from "@/shared/i18n/language.store";
import { localizedEnglish } from "@/shared/i18n/localized-english";

export type PromotionCopy = (vi: string, en: string) => string;

/** Chữ song ngữ cho khuyến mại/toa: tiếng Việt, còn lại qua localizedEnglish (en/zh). */
export function usePromotionCopy(): PromotionCopy {
  const language = useLanguageStore((state) => state.language);
  return (vi, en) => (language === "vi" ? vi : localizedEnglish(en));
}

/** Tiền VND hiển thị: 1.234.567. */
export const formatVnd = (value: number) =>
  Math.round(value).toLocaleString("vi-VN");
