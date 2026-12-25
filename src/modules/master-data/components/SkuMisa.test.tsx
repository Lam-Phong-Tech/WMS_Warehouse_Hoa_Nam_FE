/** MST-01 · liên kết MISA AMIS, chiều về (GĐ2 kế hoạch MISA ở BE). */
import {
  act,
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

const mocks = vi.hoisted(() => {
  const sku = {
    sku_id: "sku-1",
    sku_code: "SKU-1",
    sku_name: "Máy khoan",
    sku_type: "PRODUCT",
    unit: "Cái",
    is_serial_tracked: true,
    status: "ACTIVE",
    version: 3,
    brand_id: "brand-1",
    category_id: "cat-1",
    model_id: "model-1",
    power_source_id: "power-1",
  };
  const item = {
    amis_id: "p1",
    code: "DCB184",
    name: "Pin DeWALT 18V",
    unit_name: "Cục",
    category_names: "Pin",
    sale_price1: 1250000,
    inactive: false,
    sku: null,
  };
  return {
    createSku: vi.fn().mockResolvedValue({}),
    skuPage: { data: [sku], meta: {} },
    item,
    searchMisaItems: vi.fn(),
    getMisaPrefill: vi.fn(),
    getSkuMisaLinks: vi.fn(),
  };
});

vi.mock("@/modules/master-data/services/sku-misa.service", async (orig) => ({
  ...(await orig<
    typeof import("@/modules/master-data/services/sku-misa.service")
  >()),
  getSkuMisaStatus: vi.fn().mockResolvedValue({
    write_enabled: false,
    connections: [
      {
        key: "HN",
        name: "Hà Nội",
        last_success_at: "2026-12-17T08:42:00+07:00",
        last_failed: false,
        item_count: 1,
      },
    ],
  }),
  getSkuMisaLinks: mocks.getSkuMisaLinks,
  getMisaUnlinkedItems: vi.fn().mockResolvedValue({ data: [], total: 0 }),
  searchMisaItems: mocks.searchMisaItems,
  getMisaPrefill: mocks.getMisaPrefill,
  syncSkusFromMisa: vi.fn(),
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
      categories: [{ id: "cat-1", code: "PIN", name: "Pin" }],
      models: [{ id: "model-1", code: "HD", name: "HD", brandId: "brand-1" }],
      powerSources: [{ id: "power-1", code: "PIN", name: "Pin sạc" }],
      packageVariants: [],
      units: ["Cái", "Cục", "Thùng"],
      unitRefs: [
        { id: "unit-cuc", code: "Cục", name: "Cục" },
        { id: "unit-thung", code: "Thùng", name: "Thùng" },
      ],
    },
    isLoading: false,
    error: null,
  }),
  useMvpSkuHasStock: () => ({ data: false, isLoading: false }),
  useCreateMvpSku: () => ({ isPending: false, mutateAsync: mocks.createSku }),
  useUpdateMvpSku: () => ({ isPending: false, mutateAsync: vi.fn() }),
  useSetMvpSkuPublished: () => ({ isPending: false, mutateAsync: vi.fn() }),
}));
vi.mock("@/modules/master-data/components/SkuWarehouseStockLevels", () => ({
  SkuWarehouseStockLevels: () => null,
}));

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

function openCreate() {
  renderScreen();
  fireEvent.click(screen.getByRole("button", { name: /Thêm SKU/ }));
  return screen.getByRole("dialog", { name: "Thêm SKU" });
}

// Hộp chọn MISA đóng có hiệu ứng, form phía sau còn aria-hidden một lúc.
function codeInput(dialog: HTMLElement) {
  return dialog.querySelector("#sku-code") as HTMLInputElement;
}

async function choose(dialog: HTMLElement, id: string, name: RegExp) {
  fireEvent.keyDown(within(dialog).getByTestId(id), { key: "ArrowDown" });
  fireEvent.click(await screen.findByRole("option", { name }));
}

const PREFILL = {
  sku: {
    sku_code: "DCB184",
    sku_name: "Pin DeWALT 18V",
    sku_type: "PRODUCT",
    unit: "Cục",
    min_stock: 5,
    status: "ACTIVE",
  },
  accounting: {},
  misa: {
    connection: "HN",
    amis_id: "p1",
    amis_code: "DCB184",
    unit_known: true,
    existing_sku_id: null,
  },
};

describe("MST-01 · MISA AMIS", { timeout: 60_000 }, () => {
  beforeEach(() => {
    useLanguageStore.setState({ language: "vi" });
    useAuthStore.setState({ isSuperAdmin: true, permissionCodes: [] });
    mocks.createSku.mockClear();
    mocks.searchMisaItems.mockReset().mockResolvedValue([mocks.item]);
    mocks.getMisaPrefill.mockReset().mockResolvedValue(PREFILL);
    mocks.getSkuMisaLinks.mockReset().mockResolvedValue({
      "sku-1": [
        {
          connection: "HN",
          state: "LINKED",
          amis_id: "a1",
          amis_code: "SKU-1",
          amis_inactive: false,
          diff: null,
        },
        {
          connection: "HCM",
          state: "LINKED",
          amis_id: "b1",
          amis_code: "SKU-1",
          amis_inactive: false,
          diff: { name: { wms: "Máy khoan", misa: "Máy khoan 2" } },
        },
      ],
    });
  });

  it("hiện nhãn MISA cho từng kết nối và giờ đồng bộ gần nhất", async () => {
    renderScreen();
    const row = screen.getByText("SKU-1").closest("tr") as HTMLElement;
    expect(await within(row).findByText("HN · Đã liên kết")).toBeVisible();
    const diff = within(row).getByText("HCM · Lệch");
    expect(diff.closest("[title]")?.getAttribute("title")).toContain(
      'Tên: WMS "Máy khoan" · MISA "Máy khoan 2"',
    );
    expect(mocks.getSkuMisaLinks).toHaveBeenCalledWith(["sku-1"]);
    fireEvent.click(
      await screen.findByRole("button", { name: "Nhập dữ liệu" }),
    );
    const menu = await screen.findByRole("menu", { name: "Nhập dữ liệu" });
    expect(
      within(menu).getByRole("menuitem", {
        name: /Đồng bộ từ MISA.*Gần nhất HN: /,
      }),
    ).toBeEnabled();
    fireEvent.click(
      within(menu).getByRole("menuitem", { name: "Nhập từ Excel" }),
    );
    expect(await screen.findByRole("dialog")).toHaveTextContent(/Excel/);
  });

  it("Lấy từ MISA điền form, khóa Mã SKU và gửi liên kết khi tạo", async () => {
    const dialog = openCreate();
    fireEvent.click(
      within(dialog).getByRole("button", { name: /Lấy từ MISA/ }),
    );
    const picker = await screen.findByRole("dialog", {
      name: "Lấy từ MISA — Vật tư hàng hóa",
    });
    fireEvent.click(
      await within(picker).findByRole("button", { name: /DCB184/ }),
    );
    await waitFor(() =>
      expect(mocks.getMisaPrefill).toHaveBeenCalledWith("HN", "p1"),
    );
    expect(mocks.searchMisaItems).toHaveBeenCalledWith(
      expect.objectContaining({ connection: "HN", without_sku: true }),
    );

    const code = codeInput(dialog);
    await waitFor(() => expect(code).toHaveValue("DCB184"));
    expect(code).toBeDisabled();
    expect(dialog.querySelector("#sku-name") as HTMLInputElement).toHaveValue(
      "Pin DeWALT 18V",
    );
    expect(within(dialog).getByTestId("sku-unit")).toHaveValue("Cục");
    expect(within(dialog).getByText(/lưu xong sẽ liên kết luôn/)).toBeVisible();

    await choose(dialog, "sku-brand", /HONDA/);
    await choose(dialog, "sku-category", /PIN · Pin$/);
    await choose(dialog, "sku-model", /HD/);
    await choose(dialog, "sku-power-source", /Pin sạc/);
    await act(async () => {
      fireEvent.submit(
        dialog.querySelector("#sku-master-form") as HTMLFormElement,
      );
    });
    await waitFor(() => expect(mocks.createSku).toHaveBeenCalledTimes(1));
    expect(mocks.createSku.mock.calls[0][0]).toMatchObject({
      code: "DCB184",
      name: "Pin DeWALT 18V",
      unit: "Cục",
      min_stock: 5,
      misa: { connection: "HN", amis_id: "p1" },
    });
  });

  it("điền Đơn vị chuyển đổi, Kho ngầm định và báo phần MISA không điền được", async () => {
    mocks.getMisaPrefill.mockResolvedValue({
      ...PREFILL,
      accounting: {
        default_warehouse_id: "wh-1",
        unit_conversions: [
          {
            unit_id: "unit-thung",
            rate: 6,
            operator: "MUL",
            sale_price1: null,
          },
        ],
      },
      misa: {
        ...PREFILL.misa,
        warnings: ['Bỏ qua đơn vị chuyển đổi "Pallet"'],
      },
    });
    const dialog = openCreate();
    fireEvent.click(
      within(dialog).getByRole("button", { name: /Lấy từ MISA/ }),
    );
    fireEvent.click(await screen.findByRole("button", { name: /DCB184/ }));
    expect(
      await within(dialog).findByText('Bỏ qua đơn vị chuyển đổi "Pallet"'),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("1 Thùng = 6 Cục", {
        selector: ".hn-sku-form-section-summary",
      }),
    ).toBeInTheDocument();

    await choose(dialog, "sku-brand", /HONDA/);
    await choose(dialog, "sku-category", /PIN · Pin$/);
    await choose(dialog, "sku-model", /HD/);
    await choose(dialog, "sku-power-source", /Pin sạc/);
    await act(async () => {
      fireEvent.submit(
        dialog.querySelector("#sku-master-form") as HTMLFormElement,
      );
    });
    await waitFor(() => expect(mocks.createSku).toHaveBeenCalledTimes(1));
    expect(mocks.createSku.mock.calls[0][0].accounting).toMatchObject({
      default_warehouse_id: "wh-1",
      unit_conversions: [
        { unit_id: "unit-thung", rate: 6, operator: "MUL", sale_price1: null },
      ],
    });
  });

  it("Bỏ liên kết mở khóa Mã SKU và không gửi misa", async () => {
    const dialog = openCreate();
    fireEvent.click(
      within(dialog).getByRole("button", { name: /Lấy từ MISA/ }),
    );
    fireEvent.click(
      await screen.findByRole(
        "button",
        { name: /DCB184/ },
        { timeout: 10_000 },
      ),
    );
    const code = codeInput(dialog);
    await waitFor(() => expect(code).toBeDisabled());
    fireEvent.click(
      await within(dialog).findByRole("button", { name: "Bỏ liên kết" }),
    );
    expect(code).toBeEnabled();
    expect(
      within(dialog).getByRole("button", { name: /Lấy từ MISA/ }),
    ).toBeVisible();
  });

  it("gợi ý dùng VTHH khi gõ Mã SKU trùng mã trên MISA", async () => {
    const dialog = openCreate();
    const code = codeInput(dialog);
    fireEvent.change(code, { target: { value: "dcb184" } });
    const use = await within(dialog).findByRole(
      "button",
      { name: "Dùng thông tin từ MISA" },
      // Gõ mã → debounce → tìm MISA: chạy chung nhiều file thì chậm hơn 3s.
      { timeout: 10_000 },
    );
    expect(mocks.searchMisaItems).toHaveBeenCalledWith(
      expect.objectContaining({ q: "dcb184", without_sku: true }),
    );
    fireEvent.click(use);
    await waitFor(() => expect(code).toHaveValue("DCB184"));
    expect(code).toBeDisabled();
  });

  it("không gợi ý khi mã chỉ gần giống", async () => {
    const dialog = openCreate();
    fireEvent.change(codeInput(dialog), {
      target: { value: "DCB18" },
    });
    await waitFor(() =>
      expect(mocks.searchMisaItems).toHaveBeenCalledWith(
        expect.objectContaining({ q: "DCB18" }),
      ),
    );
    expect(
      within(dialog).queryByRole("button", { name: "Dùng thông tin từ MISA" }),
    ).toBeNull();
  });
});
