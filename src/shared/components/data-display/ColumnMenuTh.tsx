import { useState, type MouseEvent } from "react";
import { Divider, ListItemIcon, Menu, MenuItem, UiIcon } from "@/shared/ui";
import { useT } from "@/shared/i18n/useT";
import { renderSortIcon } from "./renderSortIcon";
import type { ClientSortState, SortDirection } from "./useClientSort";
import { pinnedCellProps } from "./usePinnedColumns";
import "./column-menu.css";

export interface ColumnMenuThProps {
  /** Khoá cột: dùng cho ghim (`data-col`) và, nếu `sortable`, cho sắp xếp. */
  colKey: string;
  label: string;
  className?: string;
  /** Có mục Không sắp xếp / Tăng dần / Giảm dần không. */
  sortable?: boolean;
  sortState?: ClientSortState;
  onSort?: (key: string, direction: SortDirection) => void;
  pinned: boolean;
  /** Cột ghim cuối cùng: có bóng mép bên phải. */
  pinEdge?: boolean;
  onPin: (key: string) => void;
  onUnpin: (key: string) => void;
}

/**
 * Ô tiêu đề bảng có menu cột (quy tắc "Menu tiêu đề cột" trong
 * docs/ui/sku-list-filter-table-style.md): bấm vào tiêu đề mở hộp trắng gồm
 * Không sắp xếp / Tăng dần / Giảm dần (nếu cột sắp xếp được) và Ghim cột / Bỏ ghim cột.
 * Mục đang áp dụng tô màu --ops-link và có dấu ✓ bên phải. Cột ghim có icon ghim
 * cạnh nhãn.
 */
export function ColumnMenuTh({
  colKey,
  label,
  className,
  sortable = false,
  sortState,
  onSort,
  pinned,
  pinEdge = false,
  onPin,
  onUnpin,
}: ColumnMenuThProps) {
  const t = useT();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const direction =
    sortable && sortState?.key === colKey ? sortState.direction : undefined;
  const open = (event: MouseEvent<HTMLButtonElement>) =>
    setAnchor(event.currentTarget);
  const close = () => setAnchor(null);
  const cell = pinnedCellProps(colKey, pinned, pinEdge);

  const item = (
    key: string,
    icon: React.ReactNode,
    text: string,
    active: boolean,
    onClick: () => void,
  ) => (
    <MenuItem
      key={key}
      className={`hn-col-menu__item${active ? " is-active" : ""}`}
      selected={false}
      aria-checked={active}
      role="menuitemradio"
      onClick={() => {
        onClick();
        close();
      }}
    >
      <ListItemIcon className="hn-col-menu__icon">{icon}</ListItemIcon>
      <span className="hn-col-menu__text">{text}</span>
      {active ? (
        <UiIcon
          name="check"
          className="hn-col-menu__check"
          aria-hidden="true"
        />
      ) : null}
    </MenuItem>
  );

  return (
    <th
      className={[className, cell.className].filter(Boolean).join(" ")}
      style={cell.style}
      data-col={colKey}
      aria-sort={
        direction === "asc"
          ? "ascending"
          : direction === "desc"
            ? "descending"
            : undefined
      }
    >
      <button
        type="button"
        className={`hn-col-menu__trigger${anchor ? " is-open" : ""}`}
        aria-haspopup="menu"
        aria-expanded={Boolean(anchor)}
        onClick={open}
      >
        {pinned ? (
          <UiIcon
            name="thumbtack"
            className="hn-col-menu__pin"
            aria-hidden="true"
          />
        ) : null}
        <span className="hn-col-menu__label">{label}</span>
        {sortable
          ? renderSortIcon({
              sortOrder:
                direction === "asc"
                  ? "ascend"
                  : direction === "desc"
                    ? "descend"
                    : null,
            })
          : null}
      </button>
      <Menu
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={close}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        transformOrigin={{ vertical: "top", horizontal: "left" }}
        slotProps={{
          paper: { className: "hn-col-menu" },
          list: { "aria-label": t("shared.table.columnMenuAria", { label }) },
        }}
      >
        {sortable && onSort
          ? [
              item(
                "none",
                <UiIcon name="ban" aria-hidden="true" />,
                t("shared.table.columnNoSort"),
                !direction,
                () => onSort(colKey, undefined),
              ),
              item(
                "asc",
                <UiIcon name="arrow-small-up" aria-hidden="true" />,
                t("shared.table.columnSortAsc"),
                direction === "asc",
                () => onSort(colKey, "asc"),
              ),
              item(
                "desc",
                <UiIcon name="arrow-small-down" aria-hidden="true" />,
                t("shared.table.columnSortDesc"),
                direction === "desc",
                () => onSort(colKey, "desc"),
              ),
              <Divider key="divider" className="hn-col-menu__divider" />,
            ]
          : null}
        {item(
          "pin",
          <UiIcon name="thumbtack" aria-hidden="true" />,
          t("shared.table.pinColumn"),
          pinned,
          () => onPin(colKey),
        )}
        {item(
          "unpin",
          <span className="hn-col-menu__unpin" aria-hidden="true">
            <UiIcon name="thumbtack" />
          </span>,
          t("shared.table.unpinColumn"),
          false,
          () => onUnpin(colKey),
        )}
      </Menu>
    </th>
  );
}
