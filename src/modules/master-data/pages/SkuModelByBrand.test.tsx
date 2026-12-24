import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryMemoryRouter } from "@/test/QueryMemoryRouter";
import { SkuMasterScreen } from "@/modules/master-data/pages/MvpMasterScreens";
import { useAuthStore } from "@/shared/store/auth.store";

// skuPage giữ nguyên tham chiếu như React Query: mảng mới mỗi lần vẽ làm hiệu
// ứng đồng bộ ngăn chi tiết của màn SKU lặp vô hạn.
const { updateSku, skuPage } = vi.hoisted(() => ({
  updateSku: vi.fn().mockResolvedValue({}),
  skuPage: {
    data: [
      {
        sku_id: "sku-1",
        sku_code: "SKU-LECH-HANG",
        sku_name: "SKU cũ lệch hãng",
        sku_type: "PRODUCT",
        unit: "cái",
        is_serial_tracked: true,
        status: "ACTIVE",
        version: 3,
        brand_id: "honda",
        category_id: "cat-1",
        model_id: "model-kubota",
        power_source_id: "power-1",
        version_code: "V1",
      },
    ],
    meta: {},
  },
}));

// MISA AMIS có test riêng (SkuMisa.test.tsx); ở đây màn SKU chạy không có QueryClient.
// Khuyến mại có test riêng (SkuPromotions.test.tsx).
vi.mock("@/modules/master-data/hooks/use-promotions", () => ({
  usePromotionCounts: () => ({ data: {}, isLoading: false }),
}));
vi.mock("@/modules/master-data/components/SkuPromotionsSection", () => ({
  SkuPromotionsSection: () => null,
}));
vi.mock("@/modules/master-data/hooks/use-sku-misa", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/modules/master-data/hooks/use-sku-misa")
  >()),
  useSkuMisaLinks: () => ({ data: {}, isLoading: false }),
  useSkuMisaStatus: () => ({ data: undefined, isLoading: false }),
  usePushSkuToMisa: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useMisaUnlinkedItems: () => ({ data: undefined }),
  useRefreshSkuMisa: () => vi.fn(),
  useSkuAccountingProfile: () => ({
    data: undefined,
    dataUpdatedAt: 0,
    isError: false,
  }),
}));
vi.mock("@/modules/master-data/components/SkuAccountingSection", () => ({
  SkuAccountingSection: () => null,
}));
vi.mock("@/modules/master-data/components/SkuMisa", () => ({
  SkuMisaBadges: () => null,
  SkuMisaSyncButton: () => null,
  MisaItemPickerDialog: () => null,
  MisaCodeSuggestion: () => null,
}));
vi.mock("@/modules/master-data/hooks/use-mvp-master", () => ({
  useMvpSkus: () => ({
    data: skuPage,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
  useMvpProductCatalogs: () => ({
    data: {
      brands: [
        { id: "honda", code: "HONDA", name: "Honda" },
        { id: "kubota", code: "KUBOTA", name: "Kubota" },
      ],
      categories: [{ id: "cat-1", code: "DRILL", name: "Máy khoan" }],
      models: [
        { id: "model-honda", code: "MDL-HD", name: "HD", brandId: "honda" },
        { id: "model-kubota", code: "MDL-KB", name: "KB", brandId: "kubota" },
        { id: "model-chung", code: "MDL-CHUNG", name: "Chung", brandId: null },
      ],
      powerSources: [{ id: "power-1", code: "MAINS", name: "Điện lưới" }],
      packageVariants: [],
    },
    isLoading: false,
    error: null,
  }),
  useMvpSkuHasStock: () => ({ data: false, isLoading: false }),
  useCreateMvpSku: () => ({ isPending: false, mutateAsync: vi.fn() }),
  useUpdateMvpSku: () => ({ isPending: false, mutateAsync: updateSku }),
  useSetMvpSkuPublished: () => ({ isPending: false, mutateAsync: vi.fn() }),
}));

// Khối định mức theo kho tự gọi API riêng, không liên quan hành vi đang kiểm.
vi.mock("@/modules/master-data/components/SkuWarehouseStockLevels", () => ({
  SkuWarehouseStockLevels: () => null,
}));

async function openOptions(dialog: HTMLElement, id: string) {
  fireEvent.keyDown(within(dialog).getByTestId(id), { key: "ArrowDown" });
  await screen.findAllByRole("option");
  return screen.getAllByRole("option").map((option) => option.textContent);
}

async function choose(dialog: HTMLElement, id: string, name: RegExp) {
  await openOptions(dialog, id);
  fireEvent.click(screen.getByRole("option", { name }));
}

describe("MST-01 · dòng sản phẩm theo hãng", () => {
  beforeEach(() => {
    useAuthStore.setState({ isSuperAdmin: true, permissionCodes: [] });
    updateSku.mockClear();
    render(
      <QueryMemoryRouter>
        <SkuMasterScreen />
      </QueryMemoryRouter>,
    );
  });

  it("chỉ hiện dòng của hãng đã chọn và dòng dùng chung", async () => {
    fireEvent.click(screen.getByRole("button", { name: /Thêm SKU/ }));
    const dialog = screen.getByRole("dialog", { name: "Thêm SKU" });
    await choose(dialog, "sku-brand", /HONDA/);
    expect(await openOptions(dialog, "sku-model")).toEqual([
      "MDL-HD · HD",
      "MDL-CHUNG · Chung",
    ]);
  });

  it("đổi hãng thì bỏ dòng của hãng cũ nhưng giữ dòng dùng chung", async () => {
    fireEvent.click(screen.getByRole("button", { name: /Thêm SKU/ }));
    const dialog = screen.getByRole("dialog", { name: "Thêm SKU" });
    const model = within(dialog).getByTestId("sku-model");
    await choose(dialog, "sku-brand", /HONDA/);
    await choose(dialog, "sku-model", /MDL-HD/);
    expect(model).toHaveValue("MDL-HD · HD");
    await choose(dialog, "sku-brand", /KUBOTA/);
    expect(model).toHaveValue("");
    await choose(dialog, "sku-model", /MDL-CHUNG/);
    await choose(dialog, "sku-brand", /HONDA/);
    expect(model).toHaveValue("MDL-CHUNG · Chung");
  });

  it("chọn dòng trước thì tự điền hãng, dòng dùng chung thì không", async () => {
    fireEvent.click(screen.getByRole("button", { name: /Thêm SKU/ }));
    const dialog = screen.getByRole("dialog", { name: "Thêm SKU" });
    const brand = within(dialog).getByTestId("sku-brand");
    await choose(dialog, "sku-model", /MDL-CHUNG/);
    expect(brand).toHaveValue("");
    await choose(dialog, "sku-model", /MDL-KB/);
    expect(brand).toHaveValue("KUBOTA · Kubota");
    expect(await openOptions(dialog, "sku-model")).toEqual([
      "MDL-KB · KB",
      "MDL-CHUNG · Chung",
    ]);
  });

  it("SKU cũ lệch hãng vẫn hiện đúng tên dòng, chặn lưu tới khi chọn lại", async () => {
    const row = screen.getByText("SKU-LECH-HANG").closest("tr") as HTMLElement;
    fireEvent.click(within(row).getByRole("button", { name: "Sửa SKU" }));
    const dialog = screen.getByRole("dialog", { name: "Sửa SKU" });
    const model = within(dialog).getByTestId("sku-model");
    const submit = () =>
      act(async () => {
        fireEvent.submit(
          dialog.querySelector("#sku-master-form") as HTMLFormElement,
        );
      });
    expect(model).toHaveValue("MDL-KB · KB");
    await submit();
    expect(updateSku).not.toHaveBeenCalled();
    expect(model).toHaveAccessibleDescription(
      "Dòng sản phẩm này không thuộc hãng đã chọn. Vui lòng chọn lại.",
    );
    await choose(dialog, "sku-model", /MDL-HD/);
    await submit();
    await waitFor(() => expect(updateSku).toHaveBeenCalledTimes(1));
    expect(updateSku.mock.calls[0][0].payload).toMatchObject({
      brand_id: "honda",
      model_id: "model-honda",
    });
  });
});
