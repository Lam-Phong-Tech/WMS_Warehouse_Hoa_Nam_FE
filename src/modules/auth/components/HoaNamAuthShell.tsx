import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Box, UiSpinner } from "@/shared/ui";
import { LANGUAGES, useLanguageStore } from "@/shared/i18n/language.store";
import { useT } from "@/shared/i18n/useT";
import { BrandMark } from "@/shared/ui/BrandMark";
import { useThemeStore } from "@/shared/ui/theme/theme.store";
import warehouseBackground from "../assets/auth-warehouse-background.jpg";
import { AUTH_SHELL_SIZES } from "./auth-shell-sizes";

interface HoaNamAuthShellProps {
  screen?: "login" | "session";
  titleId: string;
  title: ReactNode;
  subtitle: ReactNode;
  loadingText?: string | null;
  showHeading?: boolean;
  recoveryStep?: string;
  hideRecoveryBack?: boolean;
  showRecoveryBack?: boolean;
  children: ReactNode;
}

const ink = "#071c57";
const muted = "#657db3";

export function HoaNamAuthShell({
  screen = "login",
  titleId,
  title,
  subtitle,
  loadingText,
  showHeading = true,
  recoveryStep,
  hideRecoveryBack,
  showRecoveryBack,
  children,
}: HoaNamAuthShellProps) {
  const language = useLanguageStore((state) => state.language);
  const setLanguage = useLanguageStore((state) => state.setLanguage);
  const t = useT();
  const themeMode = useThemeStore((state) => state.mode);
  const setThemePreference = useThemeStore((state) => state.setPreference);
  const [languageOpen, setLanguageOpen] = useState(false);
  const languageMenuRef = useRef<HTMLDivElement | null>(null);
  const isDark = themeMode === "dark";

  useEffect(() => {
    if (!languageOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!languageMenuRef.current?.contains(event.target as Node)) {
        setLanguageOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLanguageOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [languageOpen]);

  return (
    <Box
      component="main"
      data-auth-baseline={screen}
      sx={{
        "--auth-ink": isDark ? "#edf5ff" : ink,
        "--auth-muted": isDark ? "#aec3e4" : muted,
        "--auth-panel": isDark ? "#102544" : "#fff",
        "--auth-field": isDark ? "#172f52" : "#f9fcff",
        "--auth-border": isDark ? "#45658e" : "#c9dfff",
        "--auth-note": isDark ? "#18385d" : "#ebf6ff",
        "--auth-line": isDark ? "#385678" : "#bcd0e6",
        "--auth-link": "var(--ops-link)",
        "--auth-error-bg": isDark ? "#492b3b" : "#fff1f3",
        "--auth-error-ink": isDark ? "#ffd2dc" : "#a33348",
        "--auth-alert-error-bg": isDark ? "#47283a" : "#fff0f1",
        "--auth-alert-error-border": isDark ? "#8e5067" : "#ffc0c5",
        "--auth-alert-error-ink": isDark ? "#ffd2dc" : "#b0121f",
        "--auth-alert-warning-bg": isDark ? "#4a3727" : "#fff0d9",
        "--auth-alert-warning-border": isDark ? "#8f6942" : "#ffe0a9",
        "--auth-alert-warning-ink": isDark ? "#ffd9a7" : "#a55000",
        ...AUTH_SHELL_SIZES,
        minHeight: "var(--auth-vh)",
        position: "relative",
        display: "grid",
        gridTemplateColumns: "minmax(0, 1fr)",
        backgroundColor: "#04203c",
        fontFamily: "var(--wms-font-family)",
        color: "var(--auth-ink)",
        overflowX: "hidden",
        "& a": { color: "var(--auth-link)", textDecoration: "none" },
        "& label": {
          color: "var(--auth-ink)",
          fontWeight: 700,
          fontSize: "var(--auth-label)",
        },
        "&& .MuiOutlinedInput-root": {
          height: "var(--auth-field-h) !important",
          borderRadius: "9px",
          backgroundColor: "var(--auth-field)",
          color: "var(--auth-ink)",
          "& .MuiOutlinedInput-notchedOutline": {
            borderColor: "var(--auth-border)",
          },
          "&:hover .MuiOutlinedInput-notchedOutline": {
            borderColor: "var(--ops-link)",
          },
          "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
            borderColor: "var(--ops-link)",
            borderWidth: "2px",
          },
          "&.Mui-error .MuiOutlinedInput-notchedOutline": {
            borderColor: "#f32637",
          },
        },
        "& .MuiInputBase-input": {
          color: "var(--auth-ink)",
          fontSize: "var(--auth-input)",
        },
        "& .MuiInputBase-input::placeholder": {
          color: "var(--auth-muted)",
          opacity: 1,
        },
        "& .MuiInputAdornment-root, & .MuiInputAdornment-root i": {
          color: "var(--auth-muted)",
          fontSize: 22,
        },
        "& .MuiFormHelperText-root": { marginLeft: 0, marginTop: "5px" },
        "& .MuiFormHelperText-root.Mui-error": { color: "#ed1426" },
        "& .MuiButton-contained": {
          minHeight: "var(--auth-button-h)",
          borderRadius: "9px",
          backgroundColor: "var(--ops-primary)",
          color: "white",
          boxShadow: "none",
          fontSize: "var(--auth-button)",
          fontWeight: 700,
          textTransform: "none",
          "&:hover": {
            backgroundColor: "var(--ops-primary-hover)",
            boxShadow: "none",
          },
          "&.Mui-disabled": {
            backgroundColor: isDark ? "#334969" : "#d4dfeb",
            color: "var(--auth-muted)",
          },
        },
        "& .hn-auth-note": {
          border: 0,
          borderRadius: "9px",
          backgroundColor: "var(--auth-note)",
          color: "var(--auth-ink)",
          padding: "17px 20px",
        },
        "& .hn-auth-primary-cta": { position: "relative" },
        "& .hn-auth-primary-cta::after": {
          content: '"→"',
          position: "absolute",
          right: 24,
          fontSize: 28,
          fontWeight: 400,
        },
        "& .hn-auth-resend": {
          minHeight: 62,
          borderRadius: "9px",
          backgroundColor: "var(--auth-note)",
          color: "var(--auth-link)",
          fontSize: 17,
          textTransform: "none",
          "&.Mui-disabled": {
            backgroundColor: "var(--auth-note)",
            color: "var(--auth-muted)",
          },
        },
      }}
    >
      <Box
        aria-hidden="true"
        sx={{
          position: "absolute",
          inset: 0,
          backgroundImage: `${
            isDark
              ? "linear-gradient(rgba(3,18,38,.5), rgba(3,18,38,.75))"
              : "linear-gradient(rgba(3,30,58,.08), rgba(3,30,58,.42))"
          }, url(${warehouseBackground})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      />

      <Box
        sx={{
          position: "relative",
          minWidth: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          padding: { xs: "64px 18px 16px", sm: "18px 28px 14px" },
        }}
      >
        <Box
          sx={{
            position: "absolute",
            top: 20,
            right: { xs: 22, sm: 32 },
            zIndex: 2,
            display: "flex",
            alignItems: "center",
            gap: "15px",
            color: "white",
          }}
        >
          <Box ref={languageMenuRef} sx={{ position: "relative" }}>
            <Box
              component="button"
              type="button"
              onClick={() => setLanguageOpen((open) => !open)}
              aria-label={t("topbar.languageLabel")}
              aria-haspopup="menu"
              aria-expanded={languageOpen}
              aria-controls={languageOpen ? "auth-language-menu" : undefined}
              sx={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                border: 0,
                background: "transparent",
                color: "inherit",
                cursor: "pointer",
                fontSize: 18,
                lineHeight: 1,
                padding: 0,
              }}
            >
              <span>{language.toUpperCase()}</span>
              <svg
                aria-hidden="true"
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                style={{
                  flex: "0 0 16px",
                  transform: languageOpen ? "rotate(180deg)" : undefined,
                }}
              >
                <path
                  d="m3.5 6 4.5 4 4.5-4"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </Box>
            {languageOpen && (
              <Box
                id="auth-language-menu"
                role="menu"
                aria-label={t("topbar.languageLabel")}
                sx={{
                  position: "absolute",
                  top: "calc(100% + 12px)",
                  right: 0,
                  zIndex: 5,
                  minWidth: 190,
                  padding: "6px",
                  border: "1px solid var(--auth-border)",
                  borderRadius: "12px",
                  backgroundColor: "var(--auth-panel)",
                  color: "var(--auth-ink)",
                  boxShadow: isDark
                    ? "0 14px 30px rgba(0,0,0,.4)"
                    : "0 14px 30px rgba(28,85,132,.2)",
                }}
              >
                {LANGUAGES.map(({ value, label }) => (
                  <Box
                    key={value}
                    component="button"
                    type="button"
                    role="menuitemradio"
                    aria-checked={language === value}
                    onClick={() => {
                      setLanguage(value);
                      setLanguageOpen(false);
                    }}
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 16,
                      width: "100%",
                      border: 0,
                      borderRadius: "8px",
                      padding: "10px 12px",
                      textAlign: "left",
                      backgroundColor:
                        language === value ? "var(--auth-note)" : "transparent",
                      color: "inherit",
                      cursor: "pointer",
                      fontSize: 15,
                      whiteSpace: "nowrap",
                      "&:hover": { backgroundColor: "var(--auth-note)" },
                    }}
                  >
                    {label}
                    <span aria-hidden="true">
                      {language === value ? "✓" : ""}
                    </span>
                  </Box>
                ))}
              </Box>
            )}
          </Box>
          <Box
            sx={{
              width: "1px",
              height: 30,
              backgroundColor: "currentColor",
              opacity: 0.25,
            }}
          />
          <Box
            component="button"
            type="button"
            onClick={() =>
              setThemePreference(themeMode === "light" ? "dark" : "light")
            }
            aria-label={t(
              themeMode === "light"
                ? "topbar.enableDarkTheme"
                : "topbar.enableLightTheme",
            )}
            sx={{
              border: 0,
              background: "transparent",
              color: "inherit",
              cursor: "pointer",
              fontSize: 30,
              lineHeight: 1,
              padding: 0,
            }}
          >
            {themeMode === "light" ? "☼" : "☾"}
          </Box>
        </Box>

        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            marginTop: "auto",
            marginBottom: "var(--auth-brand-gap)",
            color: "white",
            fontSize: "var(--auth-brand)",
            lineHeight: "32px",
            fontWeight: 700,
          }}
        >
          <BrandMark size={32} aria-hidden="true" />
          HOA NAM WMS
        </Box>

        <Box
          component="section"
          aria-labelledby={titleId}
          aria-busy={Boolean(loadingText) || undefined}
          sx={{
            position: "relative",
            width: "100%",
            maxWidth: "var(--auth-card-w)",
            marginBottom: "auto",
            padding: "var(--auth-card-y) var(--auth-card-x)",
            borderRadius: "16px",
            border: isDark ? "1px solid var(--auth-border)" : 0,
            backgroundColor: "var(--auth-panel)",
            boxShadow: "0 24px 60px rgba(0,16,40,.45)",
            "& > form": recoveryStep ? { marginBottom: 0 } : undefined,
            "& form [data-busy]": recoveryStep
              ? { gap: "var(--auth-recovery-gap)" }
              : undefined,
          }}
        >
          {loadingText && (
            <Box
              role="status"
              aria-live="polite"
              sx={{
                position: "absolute",
                inset: 0,
                zIndex: 3,
                display: "grid",
                placeItems: "center",
                borderRadius: "inherit",
                backgroundColor: isDark
                  ? "rgba(16,37,68,.9)"
                  : "rgba(255,255,255,.88)",
              }}
            >
              <Box sx={{ textAlign: "center", fontWeight: 700 }}>
                <UiSpinner size={32} />
                <Box sx={{ mt: 1 }}>{loadingText}</Box>
              </Box>
            </Box>
          )}

          {recoveryStep ? (
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
                color: "var(--auth-link)",
                fontSize: { xs: 16, sm: 18 },
                marginBottom: "30px",
              }}
            >
              {!hideRecoveryBack && (
                <Box
                  component={Link}
                  to="/login"
                  aria-label={t("auth.forgotPassword.backToLogin")}
                  title={t("auth.forgotPassword.backToLogin")}
                  sx={{
                    display: "grid",
                    placeItems: "center",
                    flexShrink: 0,
                    width: 40,
                    height: 40,
                    borderRadius: "8px",
                    fontSize: 27,
                    lineHeight: 1,
                    "&:hover": { backgroundColor: "var(--auth-note)" },
                  }}
                >
                  <span aria-hidden="true">←</span>
                </Box>
              )}
              {recoveryStep}
            </Box>
          ) : showRecoveryBack && !hideRecoveryBack ? (
            <Link
              to="/login"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 14,
                fontSize: 17,
                marginBottom: 30,
              }}
            >
              <span aria-hidden="true" style={{ fontSize: 27, lineHeight: 1 }}>
                ←
              </span>
              {t("auth.forgotPassword.backToLogin")}
            </Link>
          ) : null}
          {showHeading ? (
            <>
              <Box
                component="h1"
                id={titleId}
                sx={{
                  margin: 0,
                  fontSize: "var(--auth-title)",
                  lineHeight: 1.15,
                  fontWeight: 800,
                  color: "var(--auth-ink)",
                }}
              >
                {title}
              </Box>
              <Box
                sx={{
                  mt: "6px",
                  mb: "var(--auth-head-gap)",
                  color: "var(--auth-muted)",
                  fontSize: "var(--auth-subtitle)",
                  lineHeight: 1.35,
                }}
              >
                {subtitle}
              </Box>
            </>
          ) : (
            <>
              <Box
                component="h1"
                id={titleId}
                sx={{
                  position: "absolute",
                  width: 1,
                  height: 1,
                  overflow: "hidden",
                  clip: "rect(0,0,0,0)",
                }}
              >
                {title}
              </Box>
            </>
          )}
          {children}
        </Box>
        <Box
          aria-hidden="true"
          sx={{
            width: "100%",
            maxWidth: "var(--auth-card-w)",
            display: "flex",
            alignItems: "center",
            gap: "20px",
            pt: "14px",
            color: "#cfe3f7",
            "&::before, &::after": {
              content: '""',
              height: "1px",
              flex: 1,
              backgroundColor: "rgba(255,255,255,.3)",
            },
          }}
        >
          <Box
            sx={{
              flex: "0 0 auto",
              textAlign: "center",
              fontSize: { xs: 12, sm: 14 },
            }}
          >
            Hoa Nam WMS
            {" · "}
            {language === "vi"
              ? "Hệ thống quản lý kho"
              : language === "zh"
                ? "仓库管理系统"
                : "Warehouse management system"}
          </Box>
        </Box>
      </Box>
    </Box>
  );
}
