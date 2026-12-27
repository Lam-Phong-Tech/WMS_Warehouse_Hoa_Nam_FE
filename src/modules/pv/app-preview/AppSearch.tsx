import { useT } from "@/shared/i18n/useT";
import { SearchIcon } from "./app-icons";

/** Ô tìm không kiểm soát, dựng lại theo `value` để luôn khớp từ khoá trên URL. */
export function AppSearch({
  value = "",
  autoFocus,
  onSearch,
}: {
  value?: string;
  autoFocus?: boolean;
  onSearch: (keyword: string) => void;
}) {
  const t = useT();
  return (
    <form
      key={value}
      className="pva-search"
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        const keyword = new FormData(event.currentTarget).get("keyword");
        onSearch(String(keyword ?? "").trim());
      }}
    >
      <SearchIcon />
      <input
        type="search"
        name="keyword"
        defaultValue={value}
        autoFocus={autoFocus}
        maxLength={200}
        placeholder={t("pv.app.searchPlaceholder")}
        aria-label={t("pv.catalog.searchAria")}
        data-testid="pv-search-input"
      />
    </form>
  );
}
