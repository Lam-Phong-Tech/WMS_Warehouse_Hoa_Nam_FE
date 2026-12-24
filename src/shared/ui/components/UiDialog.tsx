/** Canonical overlay surface. Each visible dialog/drawer owns its loading group. */
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Drawer from "@mui/material/Drawer";
import Box from "@mui/material/Box";
import type { DialogProps } from "@mui/material/Dialog";
import type { DrawerProps } from "@mui/material/Drawer";
import { useId, type ReactNode } from "react";
import { usePageVisible } from "@/shared/ui/page-visibility";
import { CoordinatedLoadingBoundary } from "@/shared/ui/loading/CoordinatedLoadingBoundary";
import { UiIconButton } from "./UiButton";
import { UiIcon } from "./UiIcon";
import { UiText } from "./UiText";
export interface UiDialogProps extends Omit<DialogProps, "title"> {
  title?: ReactNode;
  actions?: ReactNode;
  /** Nút X ở góc phải tiêu đề; nằm ngoài title để không lẫn vào tên của dialog. */
  closeButton?: { label: string; onClick: () => void; disabled?: boolean };
  /**
   * Nội dung đã có sẵn lúc mở: hiện ngay, không phủ skeleton chờ các lượt đọc khác.
   * Dialog nào tự tải dữ liệu lúc mở thì đừng bật.
   */
  contentReady?: boolean;
  children: ReactNode;
}
export function UiDialog({
  title,
  actions,
  closeButton,
  contentReady = false,
  children,
  ...rest
}: UiDialogProps) {
  const titleId = useId();
  const pageVisible = usePageVisible();
  if (!pageVisible) return null;
  return (
    <Dialog
      fullWidth
      maxWidth="sm"
      aria-labelledby={title ? titleId : undefined}
      {...rest}
    >
      {/* Đặt TRƯỚC DialogTitle: theme chừa đệm nhãn nổi theo selector
          `.MuiDialogTitle-root + .MuiDialogContent-root`. */}
      {closeButton ? (
        <UiIconButton
          aria-label={closeButton.label}
          title={closeButton.label}
          onClick={closeButton.onClick}
          disabled={closeButton.disabled}
          sx={{ position: "absolute", top: 12, right: 12, zIndex: 1 }}
        >
          <UiIcon name="cross-small" />
        </UiIconButton>
      ) : null}
      {title ? (
        <DialogTitle id={titleId} sx={closeButton ? { pr: 8 } : undefined}>
          {title}
        </DialogTitle>
      ) : null}
      <DialogContent>
        <CoordinatedLoadingBoundary
          mode="dialog"
          active={rest.open && !contentReady}
        >
          {children}
        </CoordinatedLoadingBoundary>
      </DialogContent>
      {actions ? (
        <DialogActions sx={{ px: 2.5, pb: 2 }}>{actions}</DialogActions>
      ) : null}
    </Dialog>
  );
}
export interface UiDrawerProps extends Omit<DrawerProps, "title"> {
  title?: ReactNode;
  /**
   * Nội dung cố định ở header, nằm bên phải (hoặc giữa) title — KHÔNG thuộc
   * vùng được `aria-labelledby` trỏ tới, nên nút/nhãn trong đó không phì tên
   * accessible của drawer. Dùng cho các điều khiển header (tab phụ, nút làm
   * mới…); title phải là THIẾT KẾ chữ thuần cho tên drawer.
   */
  headerEnd?: ReactNode;
  width?: number;
  actions?: ReactNode;
}

export function UiDrawer({
  title,
  headerEnd,
  width = 420,
  actions,
  children,
  ...rest
}: UiDrawerProps) {
  const titleId = useId();
  const pageVisible = usePageVisible();
  if (!pageVisible) return null;
  return (
    <Drawer
      anchor="right"
      {...rest}
      slotProps={{
        ...rest.slotProps,
        paper: (ownerState) => ({
          ...(typeof rest.slotProps?.paper === "function"
            ? rest.slotProps.paper(ownerState)
            : rest.slotProps?.paper),
          "aria-labelledby": title ? titleId : undefined,
        }),
      }}
    >
      <Box
        sx={{
          width,
          maxWidth: "100vw",
          height: "100dvh",
          minHeight: 0,
          display: "flex",
          flexDirection: "column",
        }}
      >
        {title || headerEnd ? (
          <Box
            className="ui-drawer-header"
            sx={{
              flex: "none",
              px: { xs: 2, sm: 3 },
              py: { xs: 1.75, sm: 2.25 },
              borderBottom: "1px solid",
              borderColor: "var(--ops-divider)",
              bgcolor: "var(--ops-surface, #ffffff)",
            }}
          >
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 1,
                flexWrap: "wrap",
                rowGap: 1,
              }}
            >
              {title ? (
                <UiText id={titleId} variant="cardTitle">
                  {title}
                </UiText>
              ) : null}
              {headerEnd ? (
                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 1,
                    flexWrap: "wrap",
                    marginLeft: "auto",
                  }}
                >
                  {headerEnd}
                </Box>
              ) : null}
            </Box>
          </Box>
        ) : null}
        <Box
          data-ui-drawer-body
          sx={{
            flex: 1,
            minHeight: 0,
            overflowY: "auto",
            overscrollBehavior: "contain",
            p: { xs: 2, sm: 3 },
          }}
        >
          <CoordinatedLoadingBoundary mode="drawer" active={Boolean(rest.open)}>
            {children}
          </CoordinatedLoadingBoundary>
        </Box>
        {actions ? (
          <Box
            data-ui-drawer-actions
            sx={{
              display: "flex",
              justifyContent: "flex-end",
              flexWrap: "wrap",
              gap: 1,
              flex: "none",
              px: { xs: 2, sm: 3 },
              py: 2,
              borderTop: "1px solid",
              borderColor: "var(--ops-divider)",
              bgcolor: "var(--ops-surface, #ffffff)",
            }}
          >
            {actions}
          </Box>
        ) : null}
      </Box>
    </Drawer>
  );
}
