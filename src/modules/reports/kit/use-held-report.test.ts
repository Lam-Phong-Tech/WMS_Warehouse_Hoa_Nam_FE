import { describe, expect, it } from "vitest";
import { renderHook } from "@testing-library/react";
import { useHeldReport } from "./use-held-report";

const render = (value: object, ready: boolean) =>
  renderHook((props) => useHeldReport(props.value, props.ready), {
    initialProps: { value, ready },
  });

describe("useHeldReport", () => {
  it("chưa có số liệu đủ thì trả null", () => {
    expect(render({ total: 0 }, false).result.current).toBeNull();
  });

  it("giữ số liệu cũ khi đang tải kỳ mới rồi đổi khi tải xong", () => {
    const first = { total: 1 };
    const second = { total: 2 };
    const { result, rerender } = render(first, true);
    expect(result.current).toBe(first);
    rerender({ value: { total: 0 }, ready: false });
    expect(result.current).toBe(first);
    rerender({ value: second, ready: true });
    expect(result.current).toBe(second);
  });

  it("không vẽ lại vô hạn khi giá trị đổi tham chiếu ở mỗi lần vẽ", () => {
    const { result } = renderHook(() => useHeldReport({ total: 3 }, true));
    expect(result.current).toEqual({ total: 3 });
  });
});
