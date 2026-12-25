/** MST-01 · đẩy SKU sang MISA AMIS (GĐ4 kế hoạch MISA ở BE). */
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
    createSku: vi.fn(),
    updateSku: vi.fn(),
    skuPage: { data: [sku], meta: {} },
    status: vi.fn(),
    links: vi.fn(),
    push: vi.fn(),
    toast: {
      success: vi.fn(),
      warning: vi.fn(),
      error: vi.fn(),
      info: vi.fn(),
    },
  };
});

vi.mock("sonner", () => ({ toast: mocks.toast }));
vi.mock("@/modules/master-data/services/sku-misa.service", async (orig) => ({
  ...(await orig<
    typeof import("@/modules/master-data/services/sku-misa.service")
  >()),
  getSkuMisaStatus: mocks.status,
  getSkuMisaLinks: mocks.links,
  getMisaUnlinkedItems: vi.fn().mockResolvedValue({ data: [], total: 0 }),
  searchMisaItems: vi.fn().mockResolvedValue([]),
  getSkuAccountingProfile: vi.fn().mockResolvedValue({
    sku_id: "sku-1",
    exists: false,
    version: null,
    inventory_item_type: 0,
    item_category_ids: [],
    item_categories: [],
    default_warehouse: null,
  }),
  pushSkuToMisa: mocks.push,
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
      units: ["Chiếc"],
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

const STATUS = {
  write_enabled: true,
  account_options: [],
  connections: [
    {
      key: "HN",
      name: "AMIS Hà Nội",
      last_success_at: null,
      last_failed: false,
      item_count: 0,
      can_push: true,
    },
    {
      key: "HCM",
      name: "AMIS TP. Hồ Chí Minh",
      last_success_at: null,
      last_failed: false,
      item_count: 0,
      can_push: false,
    },
  ],
};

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

async function choose(dialog: HTMLElement, id: string, name: RegExp) {
  fireEvent.keyDown(within(dialog).getByTestId(id), { key: "ArrowDown" });
  fireEvent.click(await screen.findByRole("option", { name }));
}

async function fillAndSubmit(dialog: HTMLElement) {
  fireEvent.change(dialog.querySelector("#sku-code") as HTMLInputElement, {
    target: { value: "TEST-MISA-001" },
  });
  fireEvent.change(dialog.querySelector("#sku-name") as HTMLInputElement, {
    target: { value: "Máy khoan thử" },
  });
  await choose(dialog, "sku-brand", /HONDA/);
  await choose(dialog, "sku-category", /PIN · Pin$/);
  await choose(dialog, "sku-model", /HD/);
  await choose(dialog, "sku-power-source", /Điện lưới/);
  await act(async () => {
    fireEvent.submit(
      dialog.querySelector("#sku-master-form") as HTMLFormElement,
    );
  });
}

function openCreate() {
  renderScreen();
  fireEvent.click(screen.getByRole("button", { name: /Thêm SKU/ }));
  return screen.getByRole("dialog", { name: "Thêm SKU" });
}

describe("MST-01 · tạo SKU trên MISA", { timeout: 60_000 }, () => {
  beforeEach(() => {
    useLanguageStore.setState({ language: "vi" });
    useAuthStore.setState({ isSuperAdmin: true, permissionCodes: [] });
    for (const fn of Object.values(mocks.toast)) fn.mockClear();
    mocks.createSku.mockReset().mockResolvedValue({ sku_id: "new-sku" });
    mocks.updateSku.mockReset().mockResolvedValue({});
    mocks.status.mockReset().mockResolvedValue(STATUS);
    mocks.links.mockReset().mockResolvedValue({});
    mocks.push.mockReset().mockResolvedValue({
      results: [
        {
          connection: "HN",
          state: "PENDING",
          message: "Đã gửi",
          error: null,
        },
      ],
      links: [],
    });
  });

  it("tạo SKU rồi gửi sang kết nối đã tích; kết nối không có quyền bị khóa", async () => {
    const dialog = openCreate();
    const group = await within(dialog).findByRole("group", {
      name: "Tạo trên MISA sau khi lưu",
    });
    const hn = within(group).getByRole("checkbox", { name: "HN" });
    expect(within(group).getByRole("checkbox", { name: "HCM" })).toBeDisabled();
    const master = within(group).getByRole("checkbox", {
      name: "Tạo trên MISA sau khi lưu:",
    });
    expect(master).not.toBeChecked();
    fireEvent.click(hn);
    // Đã chọn ít nhất một kho thì ô tổng có dấu tick (như HTML mẫu).
    expect(master).toBeChecked();

    await fillAndSubmit(dialog);
    await waitFor(() => expect(mocks.push).toHaveBeenCalledTimes(1));
    expect(mocks.createSku).toHaveBeenCalledTimes(1);
    expect(mocks.createSku.mock.calls[0][0]).not.toHaveProperty("misa");
    expect(mocks.push).toHaveBeenCalledWith("new-sku", ["HN"]);
    await waitFor(() =>
      expect(mocks.toast.success).toHaveBeenCalledWith(
        "Đã gửi sang MISA HN, chờ MISA tạo.",
      ),
    );
  });

  it("form Sửa SKU chưa liên kết cũng có cụm Tạo trên MISA", async () => {
    renderScreen();
    const row = screen.getByText("SKU-1").closest("tr") as HTMLElement;
    fireEvent.click(within(row).getByRole("button", { name: "Sửa SKU" }));
    const dialog = screen.getByRole("dialog", { name: "Sửa SKU" });
    const group = await within(dialog).findByRole("group", {
      name: "Tạo trên MISA sau khi lưu",
    });
    expect(within(group).getByRole("checkbox", { name: "HN" })).toBeEnabled();
    expect(
      within(dialog).getByRole("button", { name: "Hủy" }).style.color,
    ).toBe("var(--ops-primary)");
  });

  it("không tích thì không gửi gì sang MISA", async () => {
    await fillAndSubmit(openCreate());
    await waitFor(() => expect(mocks.createSku).toHaveBeenCalledTimes(1));
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it("MISA lỗi chỉ cảnh báo, SKU vẫn đã tạo", async () => {
    mocks.push.mockResolvedValue({
      results: [
        {
          connection: "HN",
          state: "FAILED",
          message: "Mã đã tồn tại",
          error: { code: "DuplicateCode", message: "Mã đã tồn tại" },
        },
      ],
      links: [],
    });
    const dialog = openCreate();
    fireEvent.click(
      within(
        await within(dialog).findByRole("group", {
          name: "Tạo trên MISA sau khi lưu",
        }),
      ).getByRole("checkbox", { name: "HN" }),
    );
    await fillAndSubmit(dialog);
    await waitFor(() =>
      expect(mocks.toast.warning).toHaveBeenCalledWith(
        "Gửi sang MISA HN chưa được",
        { description: "Mã đã tồn tại" },
      ),
    );
    expect(mocks.createSku).toHaveBeenCalledTimes(1);
    expect(mocks.toast.success).toHaveBeenCalledTimes(1);
  });

  it("ẩn ô Tạo trên MISA khi chưa bật ghi", async () => {
    mocks.status.mockResolvedValue({ ...STATUS, write_enabled: false });
    const dialog = openCreate();
    await waitFor(() => expect(mocks.status).toHaveBeenCalled());
    expect(
      within(dialog).queryByRole("group", {
        name: "Tạo trên MISA sau khi lưu",
      }),
    ).toBeNull();
  });

  it("SKU gửi lỗi hiện lý do và nút Gửi lại", async () => {
    mocks.links.mockResolvedValue({
      "sku-1": [
        {
          connection: "HN",
          state: "FAILED",
          amis_id: "sku-1",
          amis_code: null,
          amis_inactive: false,
          diff: null,
          last_error: 'Đơn vị "Chiếc" đang chờ MISA HN tạo.',
        },
      ],
    });
    renderScreen();
    const row = screen.getByText("SKU-1").closest("tr") as HTMLElement;
    expect(await within(row).findByText("HN · Gửi lỗi")).toBeVisible();
    fireEvent.click(within(row).getByRole("button", { name: "Sửa SKU" }));
    const dialog = screen.getByRole("dialog", { name: "Sửa SKU" });
    expect(
      within(dialog).getByText(/đang chờ MISA HN tạo/),
    ).toBeInTheDocument();
    fireEvent.click(
      await within(dialog).findByRole("button", { name: "Gửi lại HN" }),
    );
    await waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith("sku-1", ["HN"]),
    );
    expect(mocks.updateSku).not.toHaveBeenCalled();
  });

  const pendingSince = (minutes: number) => ({
    connection: "HN",
    state: "PENDING",
    amis_id: "sku-1",
    amis_code: null,
    amis_inactive: false,
    diff: null,
    pushed_at: new Date(Date.now() - minutes * 60_000).toISOString(),
  });

  it("đang chờ MISA tạo thì tự đọc lại và đổi sang Đã liên kết", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      mocks.links.mockResolvedValue({ "sku-1": [pendingSince(1)] });
      renderScreen();
      expect(await screen.findByText("HN · Chờ MISA tạo")).toBeVisible();
      const statusCalls = mocks.status.mock.calls.length;
      mocks.links.mockResolvedValue({
        "sku-1": [{ ...pendingSince(1), state: "LINKED", amis_code: "SKU-1" }],
      });
      await act(() => vi.advanceTimersByTimeAsync(21_000));
      expect(await screen.findByText("HN · Đã liên kết")).toBeVisible();
      // Giờ "Đồng bộ gần nhất" cũng được đọc lại, và không hỏi máy chủ thêm nữa.
      expect(mocks.status.mock.calls.length).toBeGreaterThan(statusCalls);
      const linkCalls = mocks.links.mock.calls.length;
      await act(() => vi.advanceTimersByTimeAsync(60_000));
      expect(mocks.links.mock.calls.length).toBe(linkCalls);
    } finally {
      vi.useRealTimers();
    }
  });

  it("chờ quá 30 phút thì cảnh báo và cho gửi lại", async () => {
    mocks.links.mockResolvedValue({ "sku-1": [pendingSince(45)] });
    renderScreen();
    const row = screen.getByText("SKU-1").closest("tr") as HTMLElement;
    expect(await within(row).findByText("HN · Chờ quá lâu")).toBeVisible();
    fireEvent.click(within(row).getByRole("button", { name: "Sửa SKU" }));
    const dialog = screen.getByRole("dialog", { name: "Sửa SKU" });
    fireEvent.click(
      await within(dialog).findByRole("button", { name: "Gửi lại HN" }),
    );
    await waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith("sku-1", ["HN"]),
    );
  });
});
