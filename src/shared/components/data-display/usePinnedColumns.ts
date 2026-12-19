import {
  useCallback,
  useLayoutEffect,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";

/**
 * Ghim cột cho bảng HTML thô (quy tắc "Ghim cột" trong
 * docs/ui/sku-list-filter-table-style.md):
 * - Cột ghim dồn sang trái nhưng GIỮ THỨ TỰ GỐC giữa chúng (bỏ ghim rồi ghim lại thì
 *   cột về đúng vị trí mặc định), cột còn lại giữ thứ tự gốc. Cột thao tác cuối bảng do màn tự ghim phải, không nằm trong danh sách này.
 * - Lựa chọn lưu theo `storageKey` (localStorage) để mở lại trang vẫn giữ.
 */
export function usePinnedColumns(
  storageKey: string,
  allKeys: readonly string[],
  defaultPinned: readonly string[],
) {
  const [pinned, setPinned] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter(
            (key): key is string =>
              typeof key === "string" && allKeys.includes(key),
          );
        }
      }
    } catch {
      /* localStorage hỏng/bị chặn: dùng mặc định */
    }
    return defaultPinned.filter((key) => allKeys.includes(key));
  });

  const save = useCallback(
    (next: string[]) => {
      setPinned(next);
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        /* không lưu được thì vẫn áp trong phiên */
      }
    },
    [storageKey],
  );

  const pin = useCallback(
    (key: string) => {
      if (!pinned.includes(key)) save([...pinned, key]);
    },
    [pinned, save],
  );
  const unpin = useCallback(
    (key: string) => save(pinned.filter((k) => k !== key)),
    [pinned, save],
  );

  /** Thứ tự hiển thị: cột ghim rồi cột thường, cả hai nhóm theo thứ tự gốc của bảng. */
  const visiblePinned = allKeys.filter((key) => pinned.includes(key));
  const order = [
    ...visiblePinned,
    ...allKeys.filter((key) => !visiblePinned.includes(key)),
  ];

  return {
    order,
    pinned: visiblePinned,
    isPinned: (key: string) => visiblePinned.includes(key),
    /** Cột ghim cuối cùng — vẽ bóng mép để thấy ranh giới khi cuộn ngang. */
    lastPinned: visiblePinned[visiblePinned.length - 1],
    pin,
    unpin,
  };
}

/** Tên biến CSS chứa vị trí `left` của một cột ghim. */
export const pinLeftVar = (key: string) => `--hn-pin-left-${key}`;

/**
 * Đo bề rộng thật của các ô tiêu đề cột ghim rồi ghi vị trí `left` cộng dồn vào
 * biến CSS trên chính `<table>` (không setState — chỉ ghi style DOM). Ô ghim dùng
 * `left: var(--hn-pin-left-<key>)`. Đo lại khi bảng đổi kích thước.
 */
export function usePinnedOffsets(
  tableRef: RefObject<HTMLTableElement | null>,
  pinned: readonly string[],
) {
  const signature = pinned.join("|");
  useLayoutEffect(() => {
    const table = tableRef.current;
    if (!table) return;
    const keys = signature ? signature.split("|") : [];
    const apply = () => {
      let left = 0;
      for (const key of keys) {
        table.style.setProperty(pinLeftVar(key), `${left}px`);
        const th = table.querySelector<HTMLElement>(
          `thead th[data-col="${key}"]`,
        );
        left += th?.getBoundingClientRect().width ?? 0;
      }
    };
    apply();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(apply);
    observer.observe(table);
    return () => observer.disconnect();
  }, [tableRef, signature]);
}

/** Style cho ô (th/td) của một cột đang ghim trái. */
export function pinnedCellProps(
  key: string,
  pinned: boolean,
  pinEdge: boolean,
): { "data-col": string; className?: string; style?: CSSProperties } {
  if (!pinned) return { "data-col": key };
  return {
    "data-col": key,
    className: `hn-col-pinned${pinEdge ? " hn-col-pin-edge" : ""}`,
    style: { left: `var(${pinLeftVar(key)}, 0px)` },
  };
}
