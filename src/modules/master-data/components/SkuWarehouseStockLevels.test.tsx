import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http } from "@/shared/api/http";
import { SkuWarehouseStockLevels } from "./SkuWarehouseStockLevels";

vi.mock("@/shared/api/http", () => ({ http: { get: vi.fn(), put: vi.fn() } }));

const payload = {
  sku_id: "sku-1",
  levels: [
    {
      warehouse_id: "hn",
      warehouse_code: "HN",
      warehouse_name: "Kho Hà Nội",
      min_stock: 5,
      max_stock: 20,
      effective_min_stock: 5,
      effective_max_stock: 20,
      source: "WAREHOUSE",
    },
    {
      warehouse_id: "hcm",
      warehouse_code: "HCM",
      warehouse_name: "Kho Hồ Chí Minh",
      min_stock: null,
      max_stock: null,
      effective_min_stock: null,
      effective_max_stock: null,
      source: "SKU_DEFAULT",
    },
  ],
};

async function open(canManage = true) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SkuWarehouseStockLevels
        skuId="sku-1"
        canManage={canManage}
        copy={(vi) => vi}
      />
    </QueryClientProvider>,
  );
  return screen.findByRole("group", { name: "Kho Hồ Chí Minh" });
}

describe("SkuWarehouseStockLevels", () => {
  beforeEach(() => {
    vi.mocked(http.get).mockResolvedValue(payload);
    vi.mocked(http.put).mockReset().mockResolvedValue(payload);
  });

  it("lưu định mức từng kho, ô trống gửi null", async () => {
    const user = userEvent.setup();
    const hcm = await open();
    const save = screen.getByRole("button", { name: "Lưu định mức theo kho" });
    expect(save).toBeDisabled();
    expect(within(hcm).getByText("Chưa đặt định mức")).toBeVisible();
    expect(
      screen.getByText("Đang áp dụng: 5 – 20 (riêng kho)"),
    ).toBeInTheDocument();
    await user.type(within(hcm).getByLabelText("Tồn tối thiểu"), "3");
    await user.click(save);
    await waitFor(() =>
      expect(http.put).toHaveBeenCalledWith(
        "/products/sku-1/warehouse-stock-levels",
        {
          levels: [
            { warehouse_id: "hn", min_stock: 5, max_stock: 20 },
            { warehouse_id: "hcm", min_stock: 3, max_stock: null },
          ],
        },
      ),
    );
  });

  it("báo lỗi ngay tại ô và chặn lưu khi tối đa không lớn hơn tối thiểu", async () => {
    const user = userEvent.setup();
    const hcm = await open();
    await user.type(within(hcm).getByLabelText("Tồn tối thiểu"), "9");
    await user.type(within(hcm).getByLabelText("Tồn tối đa"), "4");
    expect(within(hcm).getByLabelText("Tồn tối đa")).toBeInvalid();
    expect(
      screen.getByRole("button", { name: "Lưu định mức theo kho" }),
    ).toBeDisabled();
  });

  it("chỉ xem khi không có quyền sửa", async () => {
    await open(false);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
