import { useLayoutEffect, type RefObject } from "react";

/** Khoảng chừa dưới đáy trang (bằng lề trong của vùng nội dung). */
const FIT_BOTTOM_GAP = 16;
/** Màn thấp/hẹp hơn mức này thì để trang cuộn tự nhiên như cũ. */
const FIT_MIN_VIEWPORT = { width: 768, height: 600 };
/** Bảng luôn giữ ít nhất chừng này chiều cao khi vừa màn hình. */
const FIT_MIN_HEIGHT = 420;

/**
 * Cho trang danh sách vừa đúng phần màn hình còn lại của vùng nội dung (quy tắc
 * "Danh sách vừa một màn hình" trong docs/ui/sku-list-filter-table-style.md):
 * tiêu đề, bộ lọc, đầu bảng, dòng tổng và phân trang luôn thấy; chỉ thân bảng cuộn.
 * Đo vị trí thật trong `main` nên tự đúng khi có banner phía trên; chỉ ghi style DOM.
 */
export function useFitPageToViewport(
  ref: RefObject<HTMLDivElement | null>,
  enabled = true,
) {
  useLayoutEffect(() => {
    const page = ref.current;
    const main = page?.closest("main");
    if (!enabled || !page || !main) return;
    const fit = () => {
      if (
        window.innerWidth < FIT_MIN_VIEWPORT.width ||
        window.innerHeight < FIT_MIN_VIEWPORT.height
      ) {
        page.style.height = "";
        page.classList.remove("is-fit-viewport");
        return;
      }
      const offset =
        page.getBoundingClientRect().top -
        main.getBoundingClientRect().top +
        main.scrollTop;
      const height = Math.max(
        FIT_MIN_HEIGHT,
        main.clientHeight - offset - FIT_BOTTOM_GAP,
      );
      page.style.height = `${height}px`;
      page.classList.add("is-fit-viewport");
    };
    fit();
    window.addEventListener("resize", fit);
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit);
    observer?.observe(main);
    return () => {
      window.removeEventListener("resize", fit);
      observer?.disconnect();
      page.style.height = "";
      page.classList.remove("is-fit-viewport");
    };
  }, [ref, enabled]);
}
