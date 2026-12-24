import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/**
 * Thanh kéo ngang của bảng dòng hàng, đặt ở `barSlot` (cuối thân form, ngay trên hàng nút) để
 * luôn nhìn thấy; kéo bên nào bên kia chạy theo. Kèm bóng mép cho cột ghim hai bên.
 * `watch` đổi (thêm dòng, đổi cột) thì đo lại.
 */
export function useLinesScrollbar(barSlot: HTMLElement | null, watch: string) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const [barWidth, setBarWidth] = useState(0);
  const [shade, setShade] = useState({ left: false, right: false });
  /** Bên sắp phát sự kiện cuộn do code đặt vị trí (không phải người dùng kéo). */
  const echoRef = useRef<HTMLDivElement | null>(null);

  const measure = () => {
    const el = scrollRef.current;
    if (!el) return;
    const left = el.scrollLeft > 1;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
    // Giữ nguyên state khi bóng không đổi: chạy mỗi lần cuộn, vẽ lại cả bảng sẽ giật.
    setShade((current) =>
      current.left === left && current.right === right
        ? current
        : { left, right },
    );
    setBarWidth(el.scrollWidth > el.clientWidth + 1 ? el.scrollWidth : 0);
  };
  /** Kéo bên này thì bên kia chạy theo, không ghi ngược vị trí cũ vào bên đang kéo. */
  const sync = (from: HTMLDivElement | null, to: HTMLDivElement | null) => {
    if (echoRef.current === from) {
      echoRef.current = null;
      return;
    }
    if (!from || !to || to.scrollLeft === from.scrollLeft) return;
    const before = to.scrollLeft;
    to.scrollLeft = from.scrollLeft;
    if (to.scrollLeft !== before) echoRef.current = to;
  };
  useLayoutEffect(measure, [watch]);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    // Theo dõi cả khung lẫn bảng: mở rộng form hay cột đổi độ rộng đều cập nhật thanh kéo.
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => observer.disconnect();
  }, []);

  return {
    scrollRef,
    scrollProps: {
      ref: scrollRef,
      className: `hn-inbound-lines__scroll${shade.left ? " sl" : ""}${shade.right ? " sr" : ""}`,
      onScroll: () => {
        measure();
        sync(scrollRef.current, barRef.current);
      },
    },
    scrollbar:
      barWidth && barSlot
        ? createPortal(
            <div
              ref={barRef}
              className="hn-inbound-lines__hbar"
              aria-hidden="true"
              onScroll={() => sync(barRef.current, scrollRef.current)}
            >
              <div style={{ width: barWidth }} />
            </div>,
            barSlot,
          )
        : null,
  };
}
