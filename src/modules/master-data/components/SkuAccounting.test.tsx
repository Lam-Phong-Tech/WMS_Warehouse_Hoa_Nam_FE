/** MST-01 · hồ sơ kế toán MISA trong form SKU (GĐ3 kế hoạch MISA ở BE). */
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
import { getSkuMisaLinks } from "@/modules/master-data/services/sku-misa.service";

const mocks = vi.hoisted(() => {
  const sku = {
    sku_id: "sku-1",
    sku_code: "SKU-1",
    sku_name: "Máy khoan",
    sku_type: "PRODUCT",
    unit: "Chiếc",
    is_serial_tracked: false,
    status: "ACTIVE",
    version: 3,
    brand_id: "brand-1",
    category_id: "cat-1",
    model_id: "model-1",
    power_source_id: "power-1",
  };
  return {
    createSku: vi.fn().mockResolvedValue({}),
    updateSku: vi.fn().mockResolvedValue({}),
    skuPage: { data: [sku], meta: {} },
    getProfile: vi.fn(),
  };
});

vi.mock("@/modules/master-data/services/sku-misa.service", async (orig) => ({
  ...(await orig<
    typeof import("@/modules/master-data/services/sku-misa.service")
  >()),
  getSkuMisaStatus: vi.fn().mockResolvedValue({
    write_enabled: false,
    account_options: ["156", "5111", "632"],
    special_tax_groups: [{ code: "BIA", name: "Bia" }],
    connections: [],
  }),
  getSkuMisaLinks: vi.fn().mockResolvedValue({}),
  searchMisaItems: vi.fn().mockResolvedValue([]),
  getSkuAccountingProfile: mocks.getProfile,
}));
vi.mock(
  "@/modules/master-data/services/catalog-master.service",
  async (orig) => ({
    ...(await orig<
      typeof import("@/modules/master-data/services/catalog-master.service")
    >()),
    getCatalogMasters: vi.fn().mockResolvedValue({
      data: [{ id: "grp-1", code: "HH", name: "Hàng hóa" }],
      meta: {},
    }),
  }),
);
vi.mock("@/modules/master-data/services/warehouse.service", async (orig) => ({
  ...(await orig<
    typeof import("@/modules/master-data/services/warehouse.service")
  >()),
  fetchWarehouses: vi
    .fn()
    .mockResolvedValue([{ id: "wh-1", code: "KHO-HN", name: "Kho Hà Nội" }]),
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
      powerSources: [{ id: "power-1", code: "AC", name: "Điện lưới" }],
      packageVariants: [],
      units: ["Cái", "Chiếc", "Thùng"],
      unitRefs: [
        { id: "unit-cai", code: "Cái", name: "Cái" },
        { id: "unit-chiec", code: "Chiếc", name: "Chiếc" },
        { id: "unit-thung", code: "Thùng", name: "Thùng" },
      ],
    },
    isLoading: false,
    error: null,
  }),
  useMvpSkuHasStock: () => ({ data: false, isLoading: false }),
  useCreateMvpSku: () => ({ isPending: false, mutateAsync: mocks.createSku }),
  useUpdateMvpSku: () => ({ isPending: false, mutateAsync: mocks.updateSku }),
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

async function chooseByTestId(dialog: HTMLElement, id: string, name: RegExp) {
  fireEvent.keyDown(within(dialog).getByTestId(id), { key: "ArrowDown" });
  fireEvent.click(await screen.findByRole("option", { name }));
}

async function chooseSelect(dialog: HTMLElement, label: RegExp, name: string) {
  fireEvent.mouseDown(within(dialog).getByRole("combobox", { name: label }));
  fireEvent.click(await screen.findByRole("option", { name }));
}

async function submit(dialog: HTMLElement) {
  await act(async () => {
    fireEvent.submit(
      dialog.querySelector("#sku-master-form") as HTMLFormElement,
    );
  });
}

const field = (dialog: HTMLElement, id: string) =>
  dialog.querySelector(`#sku-accounting-${id}`) as HTMLInputElement;

const PROFILE = {
  sku_id: "sku-1",
  exists: true,
  version: 4,
  inventory_item_type: 0,
  item_category_ids: ["grp-old"],
  item_categories: [
    { id: "grp-old", code: "CU", name: "Nhóm cũ", status: "INACTIVE" },
  ],
  guaranty_period: "12 tháng",
  description: null,
  purchase_description: null,
  sale_description: null,
  default_warehouse_id: null,
  default_warehouse: null,
  inventory_account: "156",
  sale_account: null,
  discount_account: null,
  sale_off_account: null,
  return_account: null,
  cogs_account: null,
  purchase_discount_rate: null,
  fixed_unit_price: null,
  purchase_last_unit_price: null,
  sale_price1: 1250000,
  sale_price2: 1100000,
  sale_price3: null,
  tax_rate: 8,
  import_tax_rate: null,
  export_tax_rate: null,
};

// Nhiều thao tác chọn trong form dài: chạy chung cả bộ thì máy chậm hơn mức mặc định.
describe("MST-01 · hồ sơ kế toán MISA", { timeout: 60_000 }, () => {
  beforeEach(() => {
    useLanguageStore.setState({ language: "vi" });
    useAuthStore.setState({ isSuperAdmin: true, permissionCodes: [] });
    mocks.createSku.mockClear();
    mocks.updateSku.mockClear();
    mocks.getProfile.mockReset().mockResolvedValue(PROFILE);
  });

  it("tạo SKU kèm hồ sơ kế toán, mặc định Tính chất = Hàng hóa", async () => {
    renderScreen();
    fireEvent.click(screen.getByRole("button", { name: /Thêm SKU/ }));
    const dialog = screen.getByRole("dialog", { name: "Thêm SKU" });
    expect(
      within(dialog).getByRole("combobox", { name: /Tính chất/ }),
    ).toHaveTextContent("Hàng hóa");

    fireEvent.change(dialog.querySelector("#sku-code") as HTMLInputElement, {
      target: { value: "SKU-MOI" },
    });
    fireEvent.change(dialog.querySelector("#sku-name") as HTMLInputElement, {
      target: { value: "Pin" },
    });
    await chooseByTestId(dialog, "sku-brand", /HONDA/);
    await chooseByTestId(dialog, "sku-category", /PIN · Pin$/);
    await chooseByTestId(dialog, "sku-model", /HD/);
    await chooseByTestId(dialog, "sku-power-source", /Điện lưới/);

    await chooseSelect(dialog, /Tính chất/, "Dịch vụ");
    await chooseByTestId(
      dialog,
      "sku-accounting-item-categories",
      /HH · Hàng hóa/,
    );
    await chooseSelect(dialog, /Thời hạn bảo hành/, "6 tháng");
    await chooseSelect(
      dialog,
      /Loại hàng hóa đặc trưng/,
      "Theo dõi số lô, hạn dùng",
    );
    fireEvent.click(within(dialog).getByText("Thông tin ngầm định"));
    await chooseSelect(dialog, /Nhóm HHDV chịu thuế TTĐB/, "Bia");
    await chooseSelect(dialog, /Kho ngầm định/, "KHO-HN · Kho Hà Nội");
    await chooseSelect(dialog, /TK kho/, "156");
    await chooseSelect(dialog, /Thuế suất GTGT/, "Không chịu thuế (KCT)");
    fireEvent.change(field(dialog, "sale_price1"), {
      target: { value: "1250000" },
    });
    await submit(dialog);

    await waitFor(() => expect(mocks.createSku).toHaveBeenCalledTimes(1));
    const payload = mocks.createSku.mock.calls[0][0];
    expect(payload.unit).toBe("Chiếc");
    expect(payload.accounting).toMatchObject({
      inventory_item_type: 2,
      item_category_ids: ["grp-1"],
      guaranty_period: "6 tháng",
      default_warehouse_id: "wh-1",
      inventory_account: "156",
      sale_account: null,
      tax_rate: -1,
      sale_price1: 1250000,
      import_tax_rate: null,
      specific_item_type: 1,
      special_tax_group: "BIA",
      discount_type: 1,
      discount_tiers: [],
      unit_conversions: [],
    });
    expect(payload.accounting).not.toHaveProperty("version");
  });

  it("ô giá hiện dấu chấm hàng nghìn khi gõ và sau khi rời ô, ô % thì không", async () => {
    renderScreen();
    fireEvent.click(screen.getByRole("button", { name: /Thêm SKU/ }));
    const dialog = screen.getByRole("dialog", { name: "Thêm SKU" });
    fireEvent.click(within(dialog).getByText("Thông tin ngầm định"));
    for (const id of [
      "fixed_unit_price",
      "purchase_last_unit_price",
      "sale_price1",
    ]) {
      const input = field(dialog, id);
      // Từng phím một, trên chữ đang hiện trong ô (đã có dấu chấm).
      for (const [key, shown] of [
        ["1", "1"],
        ["0", "10"],
        ["0", "100"],
        ["0", "1.000"],
        ["0", "10.000"],
        ["0", "100.000"],
        ["0", "1.000.000"],
      ]) {
        fireEvent.change(input, { target: { value: input.value + key } });
        expect(input).toHaveValue(shown);
      }
      fireEvent.blur(input);
      expect(input).toHaveValue("1.000.000");
    }
    fireEvent.change(field(dialog, "purchase_discount_rate"), {
      target: { value: "2.5" },
    });
    expect(field(dialog, "purchase_discount_rate")).toHaveValue("2.5");
  });

  it("chặn lưu khi tỷ lệ vượt 100%", async () => {
    renderScreen();
    fireEvent.click(screen.getByRole("button", { name: /Thêm SKU/ }));
    const dialog = screen.getByRole("dialog", { name: "Thêm SKU" });
    fireEvent.click(within(dialog).getByText("Thông tin ngầm định"));
    fireEvent.change(field(dialog, "import_tax_rate"), {
      target: { value: "150" },
    });
    await submit(dialog);
    expect(field(dialog, "import_tax_rate")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(mocks.createSku).not.toHaveBeenCalled();
  });

  it("sửa SKU: đọc hồ sơ, giữ giá bán 2 và gửi kèm version", async () => {
    renderScreen();
    const row = screen.getByText("SKU-1").closest("tr") as HTMLElement;
    fireEvent.click(within(row).getByRole("button", { name: "Sửa SKU" }));
    const dialog = screen.getByRole("dialog", { name: "Sửa SKU" });
    await waitFor(() =>
      expect(
        within(dialog).getByRole("combobox", { name: /Thời hạn bảo hành/ }),
      ).toHaveTextContent("12 tháng"),
    );
    expect(mocks.getProfile).toHaveBeenCalledWith("sku-1");
    expect(within(dialog).getByText("CU · Nhóm cũ")).toBeInTheDocument();
    expect(field(dialog, "sale_price1")).toHaveValue("1.250.000");

    fireEvent.change(field(dialog, "sale_price1"), {
      target: { value: "1300000" },
    });
    await submit(dialog);
    await waitFor(() => expect(mocks.updateSku).toHaveBeenCalledTimes(1));
    expect(mocks.updateSku.mock.calls[0][0].payload.accounting).toMatchObject({
      version: 4,
      item_category_ids: ["grp-old"],
      inventory_account: "156",
      sale_price1: 1300000,
      sale_price2: 1100000,
      tax_rate: 8,
    });
  });

  it("không tải được hồ sơ thì chỉ lưu SKU, không ghi đè hồ sơ", async () => {
    mocks.getProfile.mockReset().mockRejectedValue(new Error("down"));
    renderScreen();
    const row = screen.getByText("SKU-1").closest("tr") as HTMLElement;
    fireEvent.click(within(row).getByRole("button", { name: "Sửa SKU" }));
    const dialog = screen.getByRole("dialog", { name: "Sửa SKU" });
    expect(
      await within(dialog).findByText(/Không tải được hồ sơ kế toán/),
    ).toBeVisible();
    await submit(dialog);
    await waitFor(() => expect(mocks.updateSku).toHaveBeenCalledTimes(1));
    expect(mocks.updateSku.mock.calls[0][0].payload).not.toHaveProperty(
      "accounting",
    );
  });

  it("nhập bậc chiết khấu và đơn vị chuyển đổi, gửi kèm hồ sơ", async () => {
    renderScreen();
    const row = screen.getByText("SKU-1").closest("tr") as HTMLElement;
    fireEvent.click(within(row).getByRole("button", { name: "Sửa SKU" }));
    const dialog = screen.getByRole("dialog", { name: "Sửa SKU" });
    await waitFor(() =>
      expect(field(dialog, "sale_price1")).toHaveValue("1.250.000"),
    );

    fireEvent.click(within(dialog).getByText("Chiết khấu bán hàng"));
    const tiers = within(dialog).getByRole("table", { name: "Bậc chiết khấu" });
    // Cùng kiểu bảng Phiếu nhập kho: có cột # và cột Chức năng.
    expect(
      within(tiers)
        .getAllByRole("columnheader")
        .map((cell) => cell.textContent),
    ).toEqual([
      "#",
      "Số lượng từ",
      "Số lượng đến",
      "% chiết khấu",
      "Chức năng",
    ]);
    fireEvent.click(
      within(dialog).getByRole("button", { name: /Thêm bậc chiết khấu/ }),
    );
    fireEvent.change(
      within(tiers).getByRole("textbox", { name: "Số lượng từ bậc 1" }),
      {
        target: { value: "10" },
      },
    );
    fireEvent.change(
      within(tiers).getByRole("textbox", { name: "Số lượng đến bậc 1" }),
      {
        target: { value: "49" },
      },
    );
    fireEvent.change(
      within(tiers).getByRole("textbox", { name: "% chiết khấu bậc 1" }),
      {
        target: { value: "2" },
      },
    );
    fireEvent.click(
      within(dialog).getByRole("button", { name: /Thêm bậc chiết khấu/ }),
    );
    // Bậc mới bắt đầu ngay sau "Số lượng đến" của bậc trước.
    expect(
      within(tiers).getByRole("textbox", { name: "Số lượng từ bậc 2" }),
    ).toHaveValue("50");
    fireEvent.change(
      within(tiers).getByRole("textbox", { name: "% chiết khấu bậc 2" }),
      {
        target: { value: "5" },
      },
    );

    fireEvent.click(
      within(dialog).getByText("Đơn vị chuyển đổi", { selector: "summary *" }),
    );
    fireEvent.click(
      within(dialog).getByRole("button", { name: /Thêm đơn vị chuyển đổi/ }),
    );
    await chooseSelect(dialog, /Đơn vị chuyển đổi dòng 1/, "Thùng");
    fireEvent.change(
      within(dialog).getByRole("textbox", { name: "Tỷ lệ dòng 1" }),
      {
        target: { value: "6" },
      },
    );
    expect(
      within(dialog).getByText("1 Thùng = 6 Chiếc", { selector: "td" }),
    ).toBeInTheDocument();
    // Dòng tóm tắt trên tiêu đề mục cũng hiện quy đổi.
    expect(
      within(dialog).getByText("1 Thùng = 6 Chiếc", {
        selector: ".hn-sku-form-section-summary",
      }),
    ).toBeInTheDocument();

    await submit(dialog);
    await waitFor(() => expect(mocks.updateSku).toHaveBeenCalledTimes(1));
    expect(mocks.updateSku.mock.calls[0][0].payload.accounting).toMatchObject({
      discount_type: 1,
      discount_tiers: [
        { qty_from: 10, qty_to: 49, value: 2 },
        { qty_from: 50, qty_to: null, value: 5 },
      ],
      unit_conversions: [
        { unit_id: "unit-thung", rate: 6, operator: "MUL", sale_price1: null },
      ],
    });
  });

  it("chặn lưu khi bậc chiết khấu chồng nhau hoặc đơn vị trùng ĐVT", async () => {
    mocks.getProfile.mockReset().mockResolvedValue({
      ...PROFILE,
      discount_type: 1,
      discount_tiers: [
        { qty_from: 10, qty_to: null, value: 2 },
        { qty_from: 5, qty_to: 4, value: 120 },
      ],
      unit_conversions: [
        {
          unit_id: "unit-chiec",
          unit_name: "Chiếc",
          rate: 1,
          operator: "MUL",
          sale_price1: null,
        },
      ],
    });
    renderScreen();
    const row = screen.getByText("SKU-1").closest("tr") as HTMLElement;
    fireEvent.click(within(row).getByRole("button", { name: "Sửa SKU" }));
    const dialog = screen.getByRole("dialog", { name: "Sửa SKU" });
    await waitFor(() =>
      expect(field(dialog, "sale_price1")).toHaveValue("1.250.000"),
    );
    await submit(dialog);

    expect(mocks.updateSku).not.toHaveBeenCalled();
    expect(
      within(dialog).getByText(/Chỉ bậc cuối được để trống/),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/phải bắt đầu lớn hơn/),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/phải khác đơn vị tính của SKU/),
    ).toBeInTheDocument();
  });

  it("SKU đã liên kết MISA: đổi giá/thuế thì hỏi trước khi lưu", async () => {
    vi.mocked(getSkuMisaLinks).mockResolvedValueOnce({
      "sku-1": [
        {
          connection: "HN",
          state: "LINKED",
          amis_id: "amis-1",
          amis_code: "SKU-1",
          amis_inactive: false,
          diff: null,
        },
      ],
    });
    renderScreen();
    const row = screen.getByText("SKU-1").closest("tr") as HTMLElement;
    fireEvent.click(within(row).getByRole("button", { name: "Sửa SKU" }));
    const dialog = screen.getByRole("dialog", { name: "Sửa SKU" });
    await waitFor(() =>
      expect(field(dialog, "sale_price1")).toHaveValue("1.250.000"),
    );
    await within(dialog).findByText("Đã liên kết MISA");
    fireEvent.change(field(dialog, "sale_price1"), {
      target: { value: "1300000" },
    });
    await submit(dialog);

    const confirm = await screen.findByRole("dialog", {
      name: "Đổi thông tin SKU đã liên kết MISA?",
    });
    expect(confirm).toHaveTextContent(/đơn giá bán/);
    expect(mocks.updateSku).not.toHaveBeenCalled();
    fireEvent.click(within(confirm).getByRole("button", { name: "Vẫn lưu" }));
    await waitFor(() => expect(mocks.updateSku).toHaveBeenCalledTimes(1));
  });
});
