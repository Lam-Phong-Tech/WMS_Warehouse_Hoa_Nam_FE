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

  it("mỗi mục thiếu một thẻ: tới ô đơn giá, mở mã hàng ở tab mới", async () => {
    const onFixPrice = vi.fn();
    renderWithProviders(
      <InboundMisaFailDialog
        failure={{
          ...failure,
          kind: "missing",
          missing: [
            {
              code: "MISSING_PRICE",
              message: "1 dòng chưa có đơn giá (A1).",
              line_nos: [1],
              skus: ["A1"],
            },
            {
              code: "SKU_NOT_LINKED",
              message: "1 mã hàng chưa liên kết với MISA (A1).",
              line_nos: [1],
              skus: ["A1"],
            },
            { code: "MISSING_STOCK", message: "Kho nhận chưa được ánh xạ." },
          ],
        }}
        mode="create"
        canPrice
        busy={false}
        onBack={vi.fn()}
        onRetry={vi.fn()}
        skuIdOf={(code) => (code === "A1" ? "sku-1" : undefined)}
        onFixPrice={onFixPrice}
      />,
    );
    expect(
      screen.getByRole("dialog", {
        name: "Phiếu chưa được tạo – còn thiếu 3 thông tin",
      }),
    ).toBeInTheDocument();
    expect(await screen.findAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByText("Kho nhận chưa được ánh xạ.")).toBeInTheDocument();
    fireEvent.click(
      await screen.findByRole("button", { name: "Nhập đơn giá" }),
    );
    expect(onFixPrice).toHaveBeenCalledTimes(1);
    const link = screen.getByRole("link", { name: "Mở mã hàng" });
    expect(link).toHaveAttribute("href", "/master-data/skus?sku_id=sku-1");
    expect(link).toHaveAttribute("target", "_blank");
  });
});
