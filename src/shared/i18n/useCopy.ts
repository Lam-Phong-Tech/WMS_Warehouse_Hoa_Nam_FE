import { useLanguageStore } from "@/shared/i18n/language.store";
import { localizedEnglish } from "@/shared/i18n/localized-english";

export type Copy = (vi: string, en: string) => string;

/** Chữ song ngữ viết ngay tại chỗ: tiếng Việt, còn lại qua localizedEnglish (en/zh). */
export function useCopy(): Copy {
  const language = useLanguageStore((state) => state.language);
  return (vi, en) => (language === "vi" ? vi : localizedEnglish(en));
}
