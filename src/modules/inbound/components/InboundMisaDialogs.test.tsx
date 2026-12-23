import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/test-utils";
import { InboundMisaFailDialog } from "./InboundMisaDialogs";

const failure = {
  kind: "missing" as const,
  message: "Chưa đủ dữ liệu.",
  missing: [{ code: "MISSING_PRICE", message: "1 dòng chưa có đơn giá." }],
};

describe("InboundMisaFailDialog", () => {
  it("nút X quay lại form; đang gửi MISA thì khóa", () => {
    const onBack = vi.fn();
    const dialog = (busy: boolean) => (
      <InboundMisaFailDialog
        failure={failure}
        mode="create"
        canPrice
        busy={busy}
        onBack={onBack}
        onRetry={vi.fn()}
      />
    );
    const { rerender } = renderWithProviders(dialog(false));
    fireEvent.click(screen.getByRole("button", { name: "Đóng" }));
    expect(onBack).toHaveBeenCalledTimes(1);
    rerender(dialog(true));
    expect(screen.getByRole("button", { name: "Đóng" })).toBeDisabled();
  });
});
