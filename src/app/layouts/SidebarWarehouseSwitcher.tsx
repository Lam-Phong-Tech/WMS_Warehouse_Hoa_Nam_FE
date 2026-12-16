/**
 * Khối tên + menu chọn kho ở đầu sidebar (chốt 16/12/2026).
 *
 * 3 lựa chọn: "Hoa Nam — Tất cả kho" (icon chồng lớp, chỉ người có quyền báo
 * cáo tổng hợp `report.consolidated.view` hoặc SUPER_ADMIN), và từng kho ACTIVE
 * trong phạm vi người dùng (nhãn HN xanh lá, HCM cam).
 *
 * Danh sách kho lấy từ `useWarehouseDirectory` (đã giới hạn theo scope ở BE).
 * Lựa chọn hiện chỉ đổi hiển thị + logo; lọc dữ liệu theo kho nối ở bước B4.
 */
import { useState, type MouseEvent } from "react";
import { Box, Menu, MenuItem } from "@/shared/ui";
import { SEMANTIC_LIGHT as S } from "@/shared/ui/tokens";
import { ALL_WAREHOUSES } from "@/shared/store/warehouse-view.store";
import { useT } from "@/shared/i18n/useT";
import {
  COLOR_ALL,
  type useSidebarWarehouseSelection,
} from "@/app/layouts/sidebar-warehouse-selection";

function StackIcon() {
  return (
    <svg
      width={18}
      height={18}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 4l-8 4l8 4l8 -4l-8 -4" />
      <path d="M4 12l8 4l8 -4" />
      <path d="M4 16l8 4l8 -4" />
    </svg>
  );
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{
        transform: open ? "rotate(180deg)" : undefined,
        transition: "transform .2s",
        flexShrink: 0,
      }}
    >
      <path d="M6 9l6 6l6 -6" />
    </svg>
  );
}

function Check({ visible }: { visible: boolean }) {
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ visibility: visible ? "visible" : "hidden", flexShrink: 0 }}
    >
      <path d="M5 12l5 5l10 -10" />
    </svg>
  );
}

export function SidebarWarehouseSwitcher({
  selection,
}: {
  selection: ReturnType<typeof useSidebarWarehouseSelection>;
}) {
  const t = useT();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const { canAll, warehouses, effective, current, select } = selection;
  const optionCount = warehouses.length + (canAll ? 1 : 0);
  const interactive = optionCount > 1;

  const title = current ? current.name : "Hoa Nam";
  const subtitle = current
    ? t("nav.warehouseActive")
    : t("nav.allWarehouses");

  const open = Boolean(anchor);
  const close = () => setAnchor(null);
  const pick = (id: string) => {
    select(id);
    close();
  };

  return (
    <Box
      component="h1"
      className="hn-sidebar-brand-title"
      sx={{ margin: 0, minWidth: 0, flex: 1 }}
    >
      <Box
        component="button"
        type="button"
        className="hn-sidebar-warehouse-switcher"
        title={interactive ? t("nav.switchWarehouse") : undefined}
        aria-haspopup={interactive ? "menu" : undefined}
        aria-expanded={interactive ? open : undefined}
        disabled={!interactive}
        onClick={(event: MouseEvent<HTMLElement>) =>
          interactive && setAnchor(event.currentTarget)
        }
        sx={{
          display: "flex",
          alignItems: "center",
          gap: "8px",
          width: "100%",
          minWidth: 0,
          padding: "4px 6px",
          border: 0,
          borderRadius: "8px",
          background: "transparent",
          color: "inherit",
          font: "inherit",
          textAlign: "left",
          cursor: interactive ? "pointer" : "default",
          "&:hover": interactive
            ? { background: "rgba(255,255,255,0.08)" }
            : undefined,
          "&:disabled": { color: "inherit" },
        }}
      >
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Box
            component="span"
            sx={{
              display: "block",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              fontSize: 16,
              fontWeight: 600,
              color: S.textStrong,
            }}
          >
            {title}
          </Box>
          <Box
            component="span"
            className="hn-sidebar-brand-subtitle"
            sx={{
              display: "block",
              fontSize: 11,
              fontWeight: 400,
              opacity: 0.75,
              whiteSpace: "nowrap",
            }}
          >
            {subtitle}
          </Box>
        </Box>
        {interactive ? <Chevron open={open} /> : null}
      </Box>

      <Menu
        anchorEl={anchor}
        open={open}
        onClose={close}
        slotProps={{ paper: { sx: { minWidth: 240, mt: 0.5 } } }}
      >
        {canAll ? (
          <MenuItem
            selected={effective === ALL_WAREHOUSES}
            onClick={() => pick(ALL_WAREHOUSES)}
            sx={{ gap: 1.25 }}
          >
            <Box sx={{ color: COLOR_ALL, display: "grid" }}>
              <StackIcon />
            </Box>
            <Box sx={{ flex: 1 }}>Hoa Nam — {t("nav.allWarehouses")}</Box>
            <Check visible={effective === ALL_WAREHOUSES} />
          </MenuItem>
        ) : null}
        {warehouses.map((w) => (
          <MenuItem
            key={w.id}
            selected={effective === w.id}
            onClick={() => pick(w.id)}
            sx={{ gap: 1.25 }}
          >
            <Box
              component="span"
              sx={{
                minWidth: 34,
                textAlign: "center",
                fontSize: 11,
                fontWeight: 600,
                color: "#fff",
                background: w.color,
                borderRadius: "4px",
                padding: "2px 6px",
              }}
            >
              {w.badge}
            </Box>
            <Box sx={{ flex: 1 }}>{w.name}</Box>
            <Check visible={effective === w.id} />
          </MenuItem>
        ))}
      </Menu>
    </Box>
  );
}
