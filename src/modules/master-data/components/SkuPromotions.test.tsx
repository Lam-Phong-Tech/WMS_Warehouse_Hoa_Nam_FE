/** Mục "Chương trình khuyến mại" trong form SKU và hộp soạn 5 bước (BE docs/Promotion_Backend_Flow.md). */
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useLanguageStore } from "@/shared/i18n/language.store";
import { SkuPromotionsSection } from "./SkuPromotionsSection";

const mocks = vi.hoisted(() => ({
  listPromotions: vi.fn(),
  createPromotion: vi.fn(),
  updatePromotion: vi.fn(),
  attachSkuToPromotion: vi.fn(),
}));

vi.mock("@/modules/master-data/services/promotion.service", async (orig) => ({
  ...(await orig<
    typeof import("@/modules/master-data/services/promotion.service")
  >()),
  listPromotions: mocks.listPromotions,
  createPromotion: mocks.createPromotion,
  updatePromotion: mocks.updatePromotion,
  attachSkuToPromotion: mocks.attachSkuToPromotion,
}));

vi.mock("@/shared/data/reference-queries", async (orig) => ({
  ...(await orig<typeof import("@/shared/data/reference-queries")>()),
  useActiveWarehouses: () => ({
    data: [
      { id: "wh-hn", code: "KHO-TONG-HN", name: "Kho HN" },
      { id: "wh-hcm", code: "KHO-HCM", name: "Kho HCM" },
    ],
  }),
}));

vi.mock("@/modules/master-data/services/mvp-master.service", async (orig) => ({
  ...(await orig<
    typeof import("@/modules/master-data/services/mvp-master.service")
  >()),
  getMvpSkus: vi.fn().mockResolvedValue({ data: [], meta: {} }),
}));

const promotion = {
  id: "promo-1",
  code: "KM-2027-001",
  name: "Mua 3 tặng 1",
  status: "ACTIVE",
  phase: "RUNNING",
  period_type: "NONE",
  starts_on: null,
  ends_on: null,
  repeat: false,
  buy_min_qty: 3,
  buy_max_qty: null,
  primary_skus: [
    { id: "sku-1", code: "DCD7781D2", name: "Máy khoan", unit: "Chiếc" },
  ],
  with_items: [],
  with_logic: "ALL",
  is_multiple: true,
  discount_mode: "PARALLEL",
  rewards: [
    {
      id: 7,
      type: "CASH",
      qty: null,
      gift_skus: [],
      gift_name: null,
      gift_unit: null,
      gift_value: null,
      amount: 100000,
      percent: null,
      max_amount: null,
      target: "ITEM",
    },
  ],
  pay_now_type: "NONE",
  pay_now_value: null,
  stackable: false,
  warehouses: [{ id: "wh-hn", code: "KHO-TONG-HN", name: "Kho HN" }],
  quota: null,
  remaining: null,
  version: 4,
  summary: "Mua ≥ 3 Chiếc DCD7781D2 → giảm 100.000đ mỗi sản phẩm",
};

const sku = {
  id: "sku-1",
  code: "DCD7781D2",
  name: "Máy khoan",
  unit: "Chiếc",
};

function renderSection(canManage = true) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SkuPromotionsSection sku={sku} canManage={canManage} />
    </QueryClientProvider>,
  );
}

describe("SkuPromotionsSection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useLanguageStore.setState({ language: "vi" });
    mocks.listPromotions.mockResolvedValue([promotion]);
  });

  it("lists programs of the SKU with status and hides editing without permission", async () => {
    renderSection(false);
    expect(await screen.findByText("Mua 3 tặng 1")).toBeInTheDocument();
    expect(screen.getByText("KM-2027-001")).toBeInTheDocument();
    expect(screen.getByText("Đang chạy")).toBeInTheDocument();
    expect(
      screen.getByText("1 chương trình · 1 đang áp dụng"),
    ).toBeInTheDocument();
    expect(mocks.listPromotions).toHaveBeenCalledWith({ sku_id: "sku-1" });
    expect(
      screen.queryByRole("button", { name: /Thêm chương trình/ }),
    ).not.toBeInTheDocument();
  });

  it("creates a program with the current SKU in the condition and a live summary", async () => {
    mocks.createPromotion.mockResolvedValue({
      ...promotion,
      code: "KM-2027-002",
    });
    renderSection();
    fireEvent.click(
      await screen.findByRole("button", { name: /Thêm chương trình/ }),
    );
    const dialog = await screen.findByRole("dialog");

    fireEvent.change(
      await within(dialog).findByRole("textbox", { name: /Tên chương trình/ }),
      {
        target: { value: "Mua 2 giảm 5%" },
      },
    );
    fireEvent.click(
      within(dialog).getByRole("radio", { name: "Không giới hạn" }),
    );
    fireEvent.change(
      within(dialog).getByRole("textbox", { name: "Số lượng từ" }),
      {
        target: { value: "2" },
      },
    );
    // Ưu đãi mặc định là tặng sản phẩm: đổi sang chiết khấu theo %.
    fireEvent.mouseDown(
      within(dialog).getByRole("combobox", { name: "Loại ưu đãi 1" }),
    );
    fireEvent.click(
      await screen.findByRole("option", { name: "Chiết khấu theo %" }),
    );
    fireEvent.change(
      within(dialog).getByRole("textbox", { name: "Phần trăm giảm 1" }),
      {
        target: { value: "5" },
      },
    );

    expect(
      within(dialog).getByText(
        /Mua ≥ 2 Chiếc DCD7781D2 → giảm 5% mỗi sản phẩm/,
      ),
    ).toBeInTheDocument();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Lưu chương trình" }),
    );

    await waitFor(() => expect(mocks.createPromotion).toHaveBeenCalledTimes(1));
    expect(mocks.createPromotion.mock.calls[0][0]).toMatchObject({
      name: "Mua 2 giảm 5%",
      period_type: "NONE",
      primary_sku_ids: ["sku-1"],
      buy_min_qty: 2,
      rewards: [{ type: "PCT", percent: 5, target: "ITEM" }],
      pay_now_type: "NONE",
      warehouse_ids: ["wh-hn", "wh-hcm"],
    });
  });

  it("keeps the dialog open with an inline error when a gift product is missing", async () => {
    renderSection();
    fireEvent.click(
      await screen.findByRole("button", { name: /Thêm chương trình/ }),
    );
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(
      await within(dialog).findByRole("textbox", { name: /Tên chương trình/ }),
      {
        target: { value: "Mua 3 tặng 1" },
      },
    );
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Lưu chương trình" }),
    );
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Chọn sản phẩm tặng.",
    );
    expect(mocks.createPromotion).not.toHaveBeenCalled();
  });

  it("edits with the current version", async () => {
    mocks.updatePromotion.mockResolvedValue(promotion);
    renderSection();
    fireEvent.click(
      await screen.findByRole("button", { name: "Sửa KM-2027-001" }),
    );
    const dialog = await screen.findByRole("dialog");
    expect(
      await within(dialog).findByRole("textbox", { name: /Tên chương trình/ }),
    ).toHaveValue("Mua 3 tặng 1");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Lưu chương trình" }),
    );
    await waitFor(() => expect(mocks.updatePromotion).toHaveBeenCalledTimes(1));
    expect(mocks.updatePromotion.mock.calls[0].slice(0, 2)).toEqual([
      "promo-1",
      4,
    ]);
    expect(mocks.updatePromotion.mock.calls[0][2]).toMatchObject({
      rewards: [{ type: "CASH", amount: 100000, target: "ITEM" }],
      warehouse_ids: ["wh-hn"],
    });
  });

  it("số lượng từ đến: để trống là không giới hạn, báo khi đến nhỏ hơn từ", async () => {
    mocks.updatePromotion
      .mockRejectedValueOnce({
        isAxiosError: true,
        response: {
          status: 409,
          data: {
            success: false,
            message: "Số lượng từ 3 đến 20 bị trùng với KM-2027-002.",
            error_code: "PROMOTION_QTY_OVERLAP",
          },
        },
      })
      .mockResolvedValue(promotion);
    renderSection();
    fireEvent.click(
      await screen.findByRole("button", { name: "Sửa KM-2027-001" }),
    );
    const dialog = await screen.findByRole("dialog");
    const max = await within(dialog).findByRole("textbox", {
      name: "Số lượng đến",
    });
    const type = (value: string) =>
      fireEvent.change(max, { target: { value } });
    const save = () =>
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Lưu chương trình" }),
      );
    expect(max).toHaveValue("");
    expect(max).toHaveAttribute("placeholder", "Không giới hạn");

    type("2");
    save();
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Số lượng đến phải bằng hoặc lớn hơn số lượng từ.",
    );
    expect(mocks.updatePromotion).not.toHaveBeenCalled();

    type("20");
    expect(
      within(dialog).getByText(/Mua từ 3 đến 20 Chiếc DCD7781D2/),
    ).toBeInTheDocument();
    save();
    await waitFor(() =>
      expect(within(dialog).getByRole("alert")).toHaveTextContent(
        "Số lượng từ 3 đến 20 bị trùng với KM-2027-002.",
      ),
    );
    type("");
    save();
    await waitFor(() => expect(mocks.updatePromotion).toHaveBeenCalledTimes(2));
    expect(
      mocks.updatePromotion.mock.calls.map((call) => call[2].buy_max_qty),
    ).toEqual([20, null]);
  });

  it("ô tiền hiện dấu chấm hàng nghìn khi gõ và khi mở lại, gửi đi số thuần", async () => {
    mocks.listPromotions.mockResolvedValue([
      {
        ...promotion,
        rewards: [
          ...promotion.rewards,
          {
            ...promotion.rewards[0],
            id: 8,
            type: "PCT",
            amount: null,
            percent: 2.5,
            max_amount: 200000,
          },
        ],
        pay_now_type: "AMOUNT",
        pay_now_value: 1500000,
      },
    ]);
    mocks.updatePromotion.mockResolvedValue(promotion);
    renderSection();
    fireEvent.click(
      await screen.findByRole("button", { name: "Sửa KM-2027-001" }),
    );
    const dialog = await screen.findByRole("dialog");
    const box = (name: string) => within(dialog).getByRole("textbox", { name });
    await waitFor(() => expect(box("Số tiền giảm 1")).toHaveValue("100.000"));
    expect(box("Mức giảm tối đa 2")).toHaveValue("200.000");
    expect(box("Mức chiết khấu thanh toán ngay")).toHaveValue("1.500.000");

    fireEvent.change(box("Số tiền giảm 1"), { target: { value: "50000" } });
    expect(box("Số tiền giảm 1")).toHaveValue("50.000");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Lưu chương trình" }),
    );
    await waitFor(() => expect(mocks.updatePromotion).toHaveBeenCalledTimes(1));
    expect(mocks.updatePromotion.mock.calls[0][2]).toMatchObject({
      rewards: [
        { type: "CASH", amount: 50000 },
        { type: "PCT", percent: 2.5, max_amount: 200000 },
      ],
      pay_now_value: 1500000,
    });
  });

  it("chọn trừ cùng lúc hoặc lần lượt, đảo thứ tự chiết khấu và gửi đúng thứ tự", async () => {
    const [cash] = promotion.rewards;
    mocks.listPromotions.mockResolvedValue([
      {
        ...promotion,
        rewards: [
          { ...cash, id: 8, type: "PCT", amount: null, percent: 2 },
          { ...cash, id: 9, type: "GIFT_OTHER", qty: 1, gift_name: "Áo mưa" },
          { ...cash, amount: 50000 },
        ],
      },
    ]);
    mocks.updatePromotion.mockResolvedValue(promotion);
    renderSection();
    fireEvent.click(
      await screen.findByRole("button", { name: "Sửa KM-2027-001" }),
    );
    const dialog = await screen.findByRole("dialog");
    const button = (name: string) =>
      within(dialog).getByRole("button", { name });
    await waitFor(() =>
      expect(button("Trừ cùng lúc")).toHaveAttribute("aria-pressed", "true"),
    );
    expect(within(dialog).getByText("→ còn 97.000đ")).toBeInTheDocument();
    expect(within(dialog).queryByText("Thứ tự trừ")).not.toBeInTheDocument();

    fireEvent.click(button("Trừ lần lượt"));
    expect(within(dialog).getByText("Thứ tự trừ")).toBeInTheDocument();
    expect(within(dialog).getByText("→ còn 97.000đ")).toBeInTheDocument();
    fireEvent.click(button("Trừ khoản 1 sớm hơn"));
    expect(within(dialog).getByText("→ còn 97.000đ")).toBeInTheDocument();
    fireEvent.click(button("Trừ khoản 1 sau"));
    expect(within(dialog).getByText("→ còn 98.000đ")).toBeInTheDocument();

    fireEvent.click(button("Lưu chương trình"));
    await waitFor(() => expect(mocks.updatePromotion).toHaveBeenCalledTimes(1));
    expect(mocks.updatePromotion.mock.calls[0][2]).toMatchObject({
      discount_mode: "SEQUENTIAL",
      rewards: [
        { type: "CASH", amount: 50000 },
        { type: "GIFT_OTHER", gift_name: "Áo mưa" },
        { type: "PCT", percent: 2 },
      ],
    });
  });

  it("chỉ còn một chiết khấu thì ẩn phần chọn cách tính và gửi trừ cùng lúc", async () => {
    mocks.listPromotions.mockResolvedValue([
      { ...promotion, discount_mode: "SEQUENTIAL" },
    ]);
    mocks.updatePromotion.mockResolvedValue(promotion);
    renderSection();
    fireEvent.click(
      await screen.findByRole("button", { name: "Sửa KM-2027-001" }),
    );
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).queryByRole("group", { name: "Cách tính chiết khấu" }),
    ).not.toBeInTheDocument();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Lưu chương trình" }),
    );
    await waitFor(() => expect(mocks.updatePromotion).toHaveBeenCalledTimes(1));
    expect(mocks.updatePromotion.mock.calls[0][2].discount_mode).toBe(
      "PARALLEL",
    );
  });

  it("giữ nội dung đang nhập khi form SKU phía sau render lại, chọn kho theo bảng", async () => {
    const client = new QueryClient();
    const ui = () => (
      <QueryClientProvider client={client}>
        <SkuPromotionsSection sku={{ ...sku }} canManage />
      </QueryClientProvider>
    );
    const { rerender } = render(ui());
    fireEvent.click(
      await screen.findByRole("button", { name: /Thêm chương trình/ }),
    );
    const dialog = within(await screen.findByRole("dialog"));
    const name = await dialog.findByRole("textbox", {
      name: /Tên chương trình/,
    });
    fireEvent.change(name, { target: { value: "Đang nhập dở" } });
    const all = dialog.getByRole("checkbox", { name: "Chọn tất cả kho" });
    expect(all).toBeChecked();
    fireEvent.click(dialog.getByText("Kho HCM"));
    rerender(ui());
    expect(name).toHaveValue("Đang nhập dở");
    expect(
      dialog.getByRole("checkbox", { name: "KHO-TONG-HN Kho HN" }),
    ).toBeChecked();
    expect(
      dialog.getByRole("checkbox", { name: "KHO-HCM Kho HCM" }),
    ).not.toBeChecked();
    expect(all).toBePartiallyChecked();
    fireEvent.click(all);
    expect(
      dialog.getByRole("checkbox", { name: "KHO-HCM Kho HCM" }),
    ).toBeChecked();
  });

  it("nút × đóng hộp soạn; xóa ưu đãi cuối thì bảng báo trống", async () => {
    renderSection();
    fireEvent.click(
      await screen.findByRole("button", { name: /Thêm chương trình/ }),
    );
    const dialog = within(await screen.findByRole("dialog"));
    fireEvent.click(
      await dialog.findByRole("button", { name: "Xóa ưu đãi 1" }),
    );
    expect(dialog.getByText("Chưa có ưu đãi nào.")).toBeInTheDocument();
    fireEvent.click(dialog.getByRole("button", { name: "Đóng" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
