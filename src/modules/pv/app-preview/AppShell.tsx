import { useEffect, useState, type ReactNode } from "react";
import { useT } from "@/shared/i18n/useT";
import { AppLogo } from "./AppLogo";
import type { AppView } from "./app-catalog";
import {
  AppsIcon,
  BackIcon,
  HomeIcon,
  SearchIcon,
  SupportIcon,
} from "./app-icons";
import "./app-preview.css";

/** Cuộn quá mức này thì phần nền xanh đã gần hết. */
const DARK_HEIGHT = 330;

/**
 * Khung của trang xem trước App PV: thanh đầu có logo, thanh tab ở đáy.
 *
 * Trang này mở cho người ẩn danh nên KHÔNG dùng MainLayout và không có lối vào
 * nào của phần quản trị.
 */
export function AppShell({
  view,
  dark,
  onBack,
  onSearch,
  onTab,
  children,
}: {
  view: AppView;
  /**
   * Ngay dưới đầu trang là nền xanh đậm: banner, hoặc ảnh sản phẩm trên điện thoại.
   * Cuộn qua phần đó thì đầu trang về nền trắng.
   */
  dark?: "banner" | "photo";
  /** Có `onBack` thì góc trái là nút quay lại, không thì là nút tìm. */
  onBack?: () => void;
  onSearch: () => void;
  onTab: (view: AppView) => void;
  children: ReactNode;
}) {
  const t = useT();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > DARK_HEIGHT);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  const tone = dark && !scrolled ? ` is-dark is-${dark}` : "";
  const tabs = [
    { view: "home", label: t("pv.app.tabHome"), Icon: HomeIcon },
    { view: "categories", label: t("pv.app.tabCategories"), Icon: AppsIcon },
    { view: "support", label: t("pv.app.tabSupport"), Icon: SupportIcon },
  ] as const;
  // Danh sách sản phẩm nằm trong nhóm "Danh mục", như trong app.
  const current = view === "products" ? "categories" : view;

  return (
    <div className="pva" data-testid="pv-public-layout">
      <header className={`pva-bar${tone}`}>
        <button
          type="button"
          aria-label={t(onBack ? "pv.app.back" : "pv.catalog.searchAria")}
          onClick={onBack ?? onSearch}
        >
          {onBack ? <BackIcon /> : <SearchIcon />}
        </button>
        <AppLogo />
      </header>
      <main className="pva-main">{children}</main>
      <nav className="pva-tabs" aria-label={t("pv.app.tabsAria")}>
        {tabs.map(({ view: tab, label, Icon }) => (
          <button
            key={tab}
            type="button"
            aria-current={tab === current ? "page" : undefined}
            onClick={() => onTab(tab)}
          >
            <Icon />
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}
