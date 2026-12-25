import type { ReactNode } from "react";
import { ROUTES } from "@/shared/constants/routes";
import { useT } from "@/shared/i18n/useT";
import "./account-menu.css";

/** Biểu tượng hai sắc độ cùng bộ với thông báo: `l` nhạt, `m` đậm, `s` nét. */
const GLYPHS = {
  profile: (
    <>
      <path
        className="l"
        d="M4.5 27c0-5.5 5.1-9 11.5-9s11.5 3.5 11.5 9c0 .8-.7 1.5-1.5 1.5H6c-.8 0-1.5-.7-1.5-1.5z"
      />
      <circle className="m" cx="16" cy="10" r="6.5" />
    </>
  ),
  password: (
    <>
      <path className="s" d="M10 14V9.5a6 6 0 0 1 12 0V14" />
      <rect className="l" x="5" y="13.5" width="22" height="15" rx="3.5" />
      <circle className="m" cx="16" cy="20" r="2.2" />
      <path className="s" d="M16 21v3" />
    </>
  ),
  logout: (
    <>
      <rect className="l" x="3.5" y="4" width="16" height="24" rx="2.5" />
      <path className="s" d="M12 16h16M23 11l5 5-5 5" />
    </>
  ),
} satisfies Record<string, ReactNode>;

function Glyph({ name }: { name: keyof typeof GLYPHS }) {
  return (
    <span className="menu-item-icon" aria-hidden="true">
      <svg viewBox="0 0 32 32">{GLYPHS[name]}</svg>
    </span>
  );
}

/** Menu tài khoản: đầu xanh đậm cho biết đang dùng tài khoản nào. */
export function AccountMenu({
  name,
  role,
  initials,
  avatarUrl,
  loggingOut,
  onNavigate,
  onLogout,
}: {
  name: string;
  role: string;
  initials: string;
  avatarUrl?: string | null;
  loggingOut: boolean;
  onNavigate: (route: string) => void;
  onLogout: () => void;
}) {
  const t = useT();
  const links = [
    {
      glyph: "profile",
      label: t("topbar.accountProfile"),
      route: ROUTES.PROFILE,
    },
    {
      glyph: "password",
      label: t("topbar.accountChangePassword"),
      route: `${ROUTES.PROFILE}?section=security`,
    },
  ] as const;

  return (
    <div
      id="account-menu"
      className="header-menu account-menu"
      role="menu"
      aria-label={t("topbar.accountLabel")}
    >
      <div className="account-head">
        <span className="account-avatar" aria-hidden="true">
          {avatarUrl ? <img src={avatarUrl} alt="" /> : initials}
        </span>
        <span className="account-who">
          <strong title={name}>{name}</strong>
          <small>{role}</small>
        </span>
      </div>
      <div className="account-actions">
        {links.map((link) => (
          <button
            key={link.glyph}
            className="account-action"
            type="button"
            role="menuitem"
            onClick={() => onNavigate(link.route)}
          >
            <Glyph name={link.glyph} />
            <span>{link.label}</span>
            <svg
              className="account-chevron"
              viewBox="0 0 16 16"
              aria-hidden="true"
            >
              <path d="m6 3.5 4.5 4.5L6 12.5" />
            </svg>
          </button>
        ))}
      </div>
      <div className="account-footer">
        <button
          className="account-action is-logout"
          type="button"
          disabled={loggingOut}
          onClick={onLogout}
        >
          <Glyph name="logout" />
          <span>{t("topbar.accountLogout")}</span>
        </button>
      </div>
    </div>
  );
}
