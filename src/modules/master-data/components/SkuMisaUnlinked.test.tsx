/** MST-01 · Hàng hóa MISA chưa đồng bộ (GĐ5 kế hoạch MISA ở BE). */
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { SkuMasterScreen } from "@/modules/master-data/pages/MvpMasterScreens";
import { useAuthStore } from "@/shared/store/auth.store";
import { useLanguageStore } from "@/shared/i18n/language.store";

const mocks = vi.hoisted(() => ({
  unlinked: vi.fn(),
  bulk: vi.fn(),
  prefill: vi.fn(),
  toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

vi.mock("sonner", () => ({ toast: mocks.toast }));
vi.mock("@/modules/master-data/services/sku-misa.service", async (orig) => ({
  ...(await orig<
    typeof import("@/modules/master-data/services/sku-misa.service")
  >()),
  getSkuMisaStatus: vi.fn().mockResolvedValue({
    write_enabled: false,
    account_options: [],
    connections: [
      {
        key: "HN",
        name: "AMIS Hà Nội",
        last_success_at: null,
        last_failed: false,
        item_count: 3,
      },
      {
        key: "HCM",
        name: "AMIS HCM",
        last_success_at: null,
        last_failed: false,
        item_count: 2,
      },
    ],
  }),
  getSkuMisaLinks: vi.fn().mockResolvedValue({}),
  searchMisaItems: vi.fn().mockResolvedValue([]),
  getMisaUnlinkedItems: mocks.unlinked,
  bulkCreateSkusFromMisa: mocks.bulk,
  getMisaPrefill: mocks.prefill,
}));
vi.mock(
  "@/modules/master-data/services/catalog-master.service",
  async (orig) => ({
    ...(await orig<
      typeof import("@/modules/master-data/services/catalog-master.service")
    >()),
    getCatalogMasters: vi.fn().mockResolvedValue({ data: [], meta: {} }),
  }),
);
vi.mock("@/modules/master-data/services/warehouse.service", async (orig) => ({
  ...(await orig<
    typeof import("@/modules/master-data/services/warehouse.service")
  >()),
  fetchWarehouses: vi.fn().mockResolvedValue([]),
}));
vi.mock("@/modules/master-data/hooks/use-mvp-master", () => ({
  useMvpSkus: () => ({
    data: { data: [], meta: { total: 0 } },
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
  useMvpProductCatalogs: () => ({
    data: {
      brands: [],
      categories: [],
      models: [],
      powerSources: [],
      packageVariants: [],
      units: ["Chiếc"],
    },
    isLoading: false,
    error: null,
  }),
  useMvpSkuHasStock: () => ({ data: false, isLoading: false }),
  useCreateMvpSku: () => ({ isPending: false, mutateAsync: vi.fn() }),
  useUpdateMvpSku: () => ({ isPending: false, mutateAsync: vi.fn() }),
  useSetMvpSkuPublished: () => ({ isPending: false, mutateAsync: vi.fn() }),
}));
vi.mock("@/modules/master-data/components/SkuWarehouseStockLevels", () => ({
  SkuWarehouseStockLevels: () => null,
}));

const ITEMS = [
  {
    code: "DAU-D",
    name: "Đầu vặn D",
    unit_name: "Cái",
    category_names: "Phụ kiện",
    sale_price1: null,
    inactive: false,
    sources: [{ connection: "HCM", amis_id: "hcm-d" }],
  },
  {
    code: "PIN-A",
    name: "Pin A 18V",
    unit_name: "Chiếc",
    category_names: "Pin",
    sale_price1: 250000,
    inactive: false,
    sources: [
      { connection: "HN", amis_id: "hn-a" },
      { connection: "HCM", amis_id: "hcm-a" },
    ],
  },
];

function renderScreen() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <SkuMasterScreen />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function openMisaView() {
  renderScreen();
  fireEvent.click(
    await screen.findByRole("button", { name: /Chưa đồng bộ\s*2/ }),
  );
  return screen.findByRole("region", { name: /Bảng VTHH chưa có SKU/ });
}

describe("MST-01 · Hàng hóa MISA chưa đồng bộ", { timeout: 60_000 }, () => {
  beforeEach(() => {
    useLanguageStore.setState({ language: "vi" });
    useAuthStore.setState({ isSuperAdmin: true, permissionCodes: [] });
    for (const fn of Object.values(mocks.toast)) fn.mockClear();
    mocks.unlinked.mockReset().mockResolvedValue({ data: ITEMS, total: 2 });
    mocks.bulk.mockReset();
    mocks.prefill.mockReset();
  });

  it("nút Chưa đồng bộ hiện số hàng đang chờ, mở danh sách và quay lại được", async () => {
    const table = await openMisaView();
    const pin = (await within(table).findByText("PIN-A")).closest(
      "tr",
    ) as HTMLElement;
    expect(within(pin).getByText("HN, HCM")).toBeInTheDocument();
    expect(within(pin).getByText("250.000")).toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: /Bảng danh sách SKU/ }),
    ).toBeNull();
    expect(
      screen.getByRole("heading", { name: "Hàng hóa MISA chưa đồng bộ" }),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: "Thêm SKU" })).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "Danh sách sản phẩm, linh kiện" }),
    );
    expect(
      await screen.findByRole("heading", {
        name: "Danh sách sản phẩm, linh kiện",
      }),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "Thêm SKU" })).toBeVisible();
  });

  it("cùng khung bảng Phiếu nhập kho: cột #, Chức năng và sắp xếp từ tiêu đề", async () => {
    const table = await openMisaView();
    await within(table).findByText("PIN-A");
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((cell) => cell.textContent),
    ).toEqual([
      "",
      "#",
      "Mã MISA",
      "Tên VTHH",
      "ĐVT",
      "Nhóm VTHH",
      "Có trên",
      "Giá bán 1",
      "Chức năng",
    ]);
    fireEvent.click(within(table).getByRole("button", { name: "Mã MISA" }));
    fireEvent.click(
      await screen.findByRole("menuitemradio", { name: "Giảm dần" }),
    );
    await waitFor(() =>
      expect(within(table).getAllByRole("row")[1]).toHaveTextContent("PIN-A"),
    );
  });

  it("tạo SKU nháp từ các dòng đã chọn và báo dòng lỗi", async () => {
    mocks.bulk.mockResolvedValue({
      created: 1,
      failed: 1,
      results: [
        {
          connection: "HCM",
          amis_id: "hcm-d",
          sku_id: "s-d",
          sku_code: "DAU-D",
          linked: ["HCM"],
          warning: null,
          error: null,
        },
        {
          connection: "HN",
          amis_id: "hn-a",
          sku_id: null,
          error: {
            code: "VALIDATION_ERROR",
            message: "Đơn vị tính không được dài quá 30 ký tự.",
          },
        },
      ],
    });
    const table = await openMisaView();
    await within(table).findByText("PIN-A");
    fireEvent.click(
      within(table).getByRole("checkbox", { name: "Chọn tất cả trên trang" }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Tạo 2 SKU từ mục đã chọn" }),
    );
    const confirm = await screen.findByRole("dialog", {
      name: "Tạo 2 SKU từ MISA?",
    });
    fireEvent.click(within(confirm).getByRole("button", { name: "Tạo SKU" }));

    await waitFor(() => expect(mocks.bulk).toHaveBeenCalledTimes(1));
    expect(mocks.bulk.mock.calls[0][0]).toEqual([
      { connection: "HCM", amis_id: "hcm-d" },
      { connection: "HN", amis_id: "hn-a" },
    ]);
    await waitFor(() =>
      expect(mocks.toast.success).toHaveBeenCalledWith("Đã tạo 1 SKU từ MISA."),
    );
    expect(
      await screen.findByText(/Đơn vị tính không được dài quá 30 ký tự/),
    ).toBeInTheDocument();
    // Dòng tạo lỗi vẫn được chọn để sửa rồi tạo lại (đợi hộp xác nhận đóng hẳn).
    expect(
      await screen.findByRole("button", { name: "Tạo 1 SKU từ mục đã chọn" }),
    ).toBeEnabled();
  });

  it("Tạo SKU mở form Thêm SKU đã điền từ VTHH", async () => {
    mocks.prefill.mockResolvedValue({
      sku: {
        sku_code: "PIN-A",
        sku_name: "Pin A 18V",
        sku_type: "PRODUCT",
        unit: "Chiếc",
        min_stock: null,
        status: "ACTIVE",
      },
      accounting: {},
      misa: {
        connection: "HN",
        amis_id: "hn-a",
        amis_code: "PIN-A",
        unit_known: true,
        existing_sku_id: null,
      },
    });
    const table = await openMisaView();
    const pin = (await within(table).findByText("PIN-A")).closest(
      "tr",
    ) as HTMLElement;
    fireEvent.click(within(pin).getByRole("button", { name: "Tạo SKU" }));
    await waitFor(() =>
      expect(mocks.prefill).toHaveBeenCalledWith("HN", "hn-a"),
    );
    const dialog = await screen.findByRole("dialog", { name: "Thêm SKU" });
    await waitFor(() =>
      expect(dialog.querySelector("#sku-code") as HTMLInputElement).toHaveValue(
        "PIN-A",
      ),
    );
    expect(within(dialog).getByText(/lưu xong sẽ liên kết luôn/)).toBeVisible();
  });
});
