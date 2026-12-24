import { Box, UiSpinner } from "@/shared/ui";
import { UI_STATE, uiStateProps } from "@/shared/constants/ui-state";
import { useT } from "@/shared/i18n/useT";
import { useThemeStore } from "@/shared/ui/theme/theme.store";
import warehouseBackground from "../assets/auth-warehouse-background.jpg";

/** Nền kho của mọi màn auth; phần tử cha phải có `position: relative`. */
export function AuthBackdrop() {
  const isDark = useThemeStore((state) => state.mode) === "dark";
  return (
    <Box
      aria-hidden="true"
      sx={{
        position: "absolute",
        inset: 0,
        backgroundColor: "#04203c",
        backgroundImage: `${
          isDark
            ? "linear-gradient(rgba(3,18,38,.5), rgba(3,18,38,.75))"
            : "linear-gradient(rgba(3,30,58,.08), rgba(3,30,58,.42))"
        }, url(${warehouseBackground})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
    />
  );
}

/**
 * Màn chờ của các route auth. Giữ đúng nền kho của trang trước và trang sau, vì
 * skeleton sáng dùng chung làm màn hình nháy trắng khi chuyển giữa hai màn auth.
 */
export function AuthRouteLoading() {
  const t = useT();
  return (
    <Box
      {...uiStateProps(UI_STATE.LOADING, "auth-route-loading")}
      role="status"
      aria-label={t("shared.states.loadingData")}
      sx={{
        position: "relative",
        minHeight: "100vh",
        "@supports (height: 100dvh)": { minHeight: "100dvh" },
        display: "grid",
        placeItems: "center",
      }}
    >
      <AuthBackdrop />
      {/* Chỉ hiện vòng xoay khi chờ lâu, để lần chờ ngắn không nháy thêm. */}
      <Box
        aria-hidden="true"
        sx={{
          position: "relative",
          color: "white",
          animation: "hn-auth-wait 200ms 400ms both",
          "@keyframes hn-auth-wait": {
            from: { opacity: 0 },
            to: { opacity: 1 },
          },
        }}
      >
        <UiSpinner size={32} label={null} />
      </Box>
    </Box>
  );
}
