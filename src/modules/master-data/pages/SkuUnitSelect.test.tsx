/** Form SKU: đơn vị tính chọn từ danh mục đồng bộ MISA. */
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

const mocks = vi.hoisted(() => {
  const sku = {
    sku_id: "sku-1",
    sku_code: "SKU-1",
    sku_name: "Máy khoan",
    sku_type: "PRODUCT",
    unit: "cái",
    is_serial_tracked: true,
    status: "ACTIVE",
    version: 3,
    brand_id: "brand-1",
    category_id: "cat-1",
    model_id: "model-1",
    power_source_id: "power-1",
    version_code: "V1",
  };
  return {
    updateSku: vi.fn().mockResolvedValue({}),
    units: undefined as string[] | undefined,
    sku,
    // Giữ nguyên tham chiếu như React Query: mảng mới mỗi lần vẽ làm hiệu ứng
    // đồng bộ ngăn chi tiết của màn SKU lặp vô hạn.
    skuPage: { data: [sku], meta: {} },
  };
});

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
    data: mocks.skuPage,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
  useMvpProductCatalogs: () => ({
    data: {
      brands: [{ id: "brand-1", code: "HONDA", name: "Honda" }],
      categories: [{ id: "cat-1", code: "DRILL", name: "Máy khoan" }],
      models: [{ id: "model-1", code: "HD", name: "HD", brandId: "brand-1" }],
      powerSources: [{ id: "power-1", code: "MAINS", name: "Điện lưới" }],
      packageVariants: [],
      units: mocks.units,
    },
    isLoading: false,
    error: null,
  }),
  useMvpSkuHasStock: () => ({ data: false, isLoading: false }),
  useCreateMvpSku: () => ({ isPending: false, mutateAsync: vi.fn() }),
  useUpdateMvpSku: () => ({ isPending: false, mutateAsync: mocks.updateSku }),
  useSetMvpSkuPublished: () => ({ isPending: false, mutateAsync: vi.fn() }),
}));
vi.mock("@/modules/master-data/components/SkuWarehouseStockLevels", () => ({
  SkuWarehouseStockLevels: () => null,
}));

function renderScreen() {
  render(
    <QueryMemoryRouter>
      <SkuMasterScreen />
    </QueryMemoryRouter>,
  );
}

function openCreate() {
  renderScreen();
  fireEvent.click(screen.getByRole("button", { name: /Thêm SKU/ }));
  return screen.getByRole("dialog", { name: "Thêm SKU" });
}

function openEdit() {
  renderScreen();
  const row = screen.getByText("SKU-1").closest("tr") as HTMLElement;
  fireEvent.click(within(row).getByRole("button", { name: "Sửa SKU" }));
  return screen.getByRole("dialog", { name: "Sửa SKU" });
}

async function save(dialog: HTMLElement) {
  await act(async () => {
    fireEvent.submit(
      dialog.querySelector("#sku-master-form") as HTMLFormElement,
    );
  });
  await waitFor(() => expect(mocks.updateSku).toHaveBeenCalledTimes(1));
  return mocks.updateSku.mock.calls[0][0].payload;
}

describe("MST-01 · đơn vị tính từ danh mục", () => {
  beforeEach(() => {
    useAuthStore.setState({ isSuperAdmin: true, permissionCodes: [] });
    mocks.updateSku.mockClear();
    mocks.units = ["Bộ", "Cái", "Chiếc", "Thùng"];
    mocks.sku.unit = "cái";
  });

  it("SKU mới mặc định Chiếc và liệt kê đúng danh mục", async () => {
    const unit = within(openCreate()).getByTestId("sku-unit");
    expect(unit).toHaveValue("Chiếc");
    fireEvent.keyDown(unit, { key: "ArrowDown" });
    const options = await screen.findAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual([
      "Bộ",
      "Cái",
      "Chiếc",
      "Thùng",
    ]);
  });

  it("lưu đơn vị đã chọn", async () => {
    const dialog = openEdit();
    fireEvent.keyDown(within(dialog).getByTestId("sku-unit"), {
      key: "ArrowDown",
    });
    fireEvent.click(await screen.findByRole("option", { name: "Thùng" }));
    expect(await save(dialog)).toMatchObject({ unit: "Thùng" });
  });

  it("lưu theo cách viết của danh mục khi SKU cũ ghi khác hoa/thường", async () => {
    expect(await save(openEdit())).toMatchObject({ unit: "Cái" });
  });

  it("giữ đơn vị cũ không còn trong danh mục và báo cho người dùng", async () => {
    mocks.sku.unit = "Kiện";
    const dialog = openEdit();
    expect(within(dialog).getByTestId("sku-unit")).toHaveValue("Kiện");
    expect(
      within(dialog).getByText(/không có trong danh mục đang sử dụng/),
    ).toBeInTheDocument();
    expect(await save(dialog)).toMatchObject({ unit: "Kiện" });
  });

  it("máy chủ chưa có danh mục thì vẫn gõ tay được", () => {
    mocks.units = undefined;
    const dialog = openCreate();
    const unit = within(dialog).getByRole("textbox", { name: "Đơn vị tính" });
    fireEvent.change(unit, { target: { value: "Cuộn" } });
    expect(unit).toHaveValue("Cuộn");
  });
});
