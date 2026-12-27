import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@/test/test-utils";
import { useAuthStore } from "@/shared/store/auth.store";
import type {
  PvOrderDetail,
  PvOrderRow,
} from "@/modules/pv-orders/types/pv-orders.types";

const mocks = vi.hoisted(() => ({
  listPvOrders: vi.fn(),
  getPvOrder: vi.fn(),
  transitionPvOrder: vi.fn(),
  listPvPickupPoints: vi.fn(),
  addPvOrderNote: vi.fn(),
  cancelPvOrder: vi.fn(),
  quotePvOrderPrices: vi.fn(),
}));

vi.mock("@/modules/pv-orders/services/pv-orders.service", () => ({
  listPvOrders: mocks.listPvOrders,
  getPvOrder: mocks.getPvOrder,
  transitionPvOrder: mocks.transitionPvOrder,
  listPvPickupPoints: mocks.listPvPickupPoints,
  cancelPvOrder: mocks.cancelPvOrder,
  addPvOrderNote: mocks.addPvOrderNote,
  quotePvOrderPrices: mocks.quotePvOrderPrices,
  listPvCustomers: vi.fn(),
  getPvCustomer: vi.fn(),
  listPvQuoteRequests: vi.fn(),
  getPvQuoteSummary: vi.fn(),
  updatePvQuoteRequest: vi.fn(),
  createPvPickupPoint: vi.fn(),
  updatePvPickupPoint: vi.fn(),
  getPvFulfillmentSettings: vi.fn(),
  savePvFulfillmentSettings: vi.fn(),
}));

import { PvOrdersPage } from "@/modules/pv-orders/pages/PvOrdersPage";

const ROW: PvOrderRow = {
  id: "11111111-1111-4111-8111-111111111111",
  code: "PV-2612-00001",
  status: "NEW",
  fulfillment_method: "PICKUP",
  customer_id: "22222222-2222-4222-8222-222222222222",
  customer_name: "Nguyễn Văn A",
  phone: "0912345678",
  zalo_name: "Anh A",
  province_name: null,
  item_count: 2,
  quantity_total: 3,
  first_item_name: "Máy khoan pin",
  subtotal: 2100000,
  shipping_fee: 0,
  total: 2100000,
  has_unpriced_items: false,
  requested_date: "2026-12-19",
  time_slot: "08-12",
  warehouse: { id: "w1", name: "Kho Hà Nội" },
  pickup_point: { id: "p1", code: "HN-CG", name: "Cửa hàng Cầu Giấy" },
  next_status: "CONFIRMED",
  cancellable: true,
  version: 1,
  created_at: "2026-12-17T02:00:00Z",
  updated_at: "2026-12-17T02:00:00Z",
};

const DETAIL: PvOrderDetail = {
  ...ROW,
  address: null,
  district_name: null,
  province_code: null,
  customer_note: "Gọi trước",
  cancel_reason: null,
  source: "ZALO_MINI_APP",
  confirmed_at: null,
  completed_at: null,
  cancelled_at: null,
  pii_masked: false,
  pickup_point_detail: {
    id: "p1",
    name: "Cửa hàng Cầu Giấy",
    address: "1 Cầu Giấy",
    phone: null,
    open_time: "08:00",
    close_time: "17:30",
  },
  customer: { id: ROW.customer_id, orders_count: 1, total_value: 2100000 },
  items: [
    {
      id: "i1",
      line_no: 1,
      product_id: "x",
      sku_code: "KHOAN-01",
      product_name: "Máy khoan pin",
      unit_price: 700000,
      quantity: 3,
      line_total: 2100000,
      price_quotable: false,
    },
  ],
  events: [],
};

function signInWith(codes: string[]) {
  useAuthStore.setState({
    isSuperAdmin: false,
    isProfileLoaded: true,
    isAuthenticated: true,
    permissionCodes: codes,
  });
}

describe("PvOrdersPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    mocks.listPvOrders.mockResolvedValue({
      data: [ROW],
      meta: { current_page: 1, per_page: 20, total: 1, last_page: 1 },
    });
    mocks.listPvPickupPoints.mockResolvedValue([]);
    mocks.getPvOrder.mockResolvedValue(DETAIL);
    mocks.transitionPvOrder.mockResolvedValue({
      ...DETAIL,
      status: "CONFIRMED",
      next_status: "PREPARING",
      version: 2,
    });
  });

  it("lists orders with the status in its own column", async () => {
    signInWith(["pv.order.view"]);
    renderWithProviders(<PvOrdersPage />);

    const table = await screen.findByTestId("pvo-orders-table");
    const row = (await within(table).findByText("PV-2612-00001")).closest(
      "tr",
    )!;
    expect(within(row).getByText("Nguyễn Văn A")).toBeInTheDocument();
    expect(within(row).getByText("0912345678")).toBeInTheDocument();
    expect(
      within(row).getByText("Cửa hàng Cầu Giấy · Kho Hà Nội"),
    ).toBeInTheDocument();

    const headers = within(table)
      .getAllByRole("columnheader")
      .map((cell) => cell.textContent);
    expect(headers).toEqual([
      "#",
      "Mã đơn",
      "Trạng thái",
      "Khách hàng",
      "Sản phẩm",
      "Tổng tiền",
      "Nhận hàng",
      "Ngày nhận",
      "Đặt lúc",
      "Chức năng",
    ]);
    const statusCell = within(row).getAllByRole("cell")[2];
    expect(statusCell).toHaveTextContent(/^Mới$/);
    expect(mocks.listPvOrders).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, status: "" }),
    );
  });

  it("has no refresh button, overview button, KPI cards or status tabs", async () => {
    signInWith(["pv.order.view"]);
    renderWithProviders(<PvOrdersPage />);
    await screen.findByText("PV-2612-00001");

    expect(
      screen.queryByRole("button", { name: /Làm mới|Tổng quan/ }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/Đơn mới chờ xác nhận/)).not.toBeInTheDocument();
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
  });

  it("filters by status and clears back to all orders", async () => {
    signInWith(["pv.order.view"]);
    renderWithProviders(<PvOrdersPage />);
    await screen.findByText("PV-2612-00001");
    expect(
      screen.queryByRole("button", { name: "Xóa lọc" }),
    ).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("combobox", { name: /Trạng thái/ }));
    await userEvent.click(
      await screen.findByRole("option", { name: /Hoàn tất/ }),
    );
    await waitFor(() =>
      expect(mocks.listPvOrders).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: "DONE", page: 1 }),
      ),
    );

    await userEvent.click(screen.getByRole("button", { name: "Xóa lọc" }));
    await waitFor(() =>
      expect(mocks.listPvOrders).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: "", page: 1 }),
      ),
    );
  });

  it("offers processing only when the role can and the order has a next step", async () => {
    mocks.listPvOrders.mockResolvedValue({
      data: [
        ROW,
        {
          ...ROW,
          id: "done",
          code: "PV-2612-00002",
          status: "DONE",
          next_status: null,
        },
      ],
      meta: { current_page: 1, per_page: 20, total: 2, last_page: 1 },
    });
    signInWith(["pv.order.view", "pv.order.process"]);
    const { unmount } = renderWithProviders(<PvOrdersPage />);
    expect(
      await screen.findByRole("button", { name: "Xử lý PV-2612-00001" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Xem PV-2612-00002" }),
    ).toBeInTheDocument();
    unmount();

    signInWith(["pv.order.view"]);
    renderWithProviders(<PvOrdersPage />);
    expect(
      await screen.findByRole("button", { name: "Xem PV-2612-00001" }),
    ).toBeInTheDocument();
  });

  it("enables the next-step button only after every task is ticked", async () => {
    signInWith(["pv.order.view", "pv.order.process"]);
    renderWithProviders(<PvOrdersPage />);
    await userEvent.click(await screen.findByText("PV-2612-00001"));

    const next = await screen.findByTestId("pvo-next");
    expect(next).toBeDisabled();
    for (const box of screen.getAllByRole("checkbox")) {
      await userEvent.click(box);
    }
    expect(next).toBeEnabled();
    await userEvent.click(next);
    await waitFor(() =>
      expect(mocks.transitionPvOrder).toHaveBeenCalledWith(
        ROW.id,
        1,
        "CONFIRMED",
        undefined,
      ),
    );
  });

  it("starts the task list over when the order moves to the next step", async () => {
    signInWith(["pv.order.view", "pv.order.process"]);
    renderWithProviders(<PvOrdersPage />);
    await userEvent.click(await screen.findByText("PV-2612-00001"));
    await screen.findByText("Việc cần làm · bước 1/5");

    mocks.getPvOrder.mockResolvedValue({
      ...DETAIL,
      status: "CONFIRMED",
      next_status: "PREPARING",
      version: 2,
    });
    for (const box of screen.getAllByRole("checkbox")) {
      await userEvent.click(box);
    }
    await userEvent.click(screen.getByTestId("pvo-next"));

    expect(
      await screen.findByText("Việc cần làm · bước 2/5"),
    ).toBeInTheDocument();
    for (const box of screen.getAllByRole("checkbox")) {
      expect(box).not.toBeChecked();
    }
    expect(screen.getByTestId("pvo-next")).toBeDisabled();
  });

  it("splits the order into overview, products and history tabs", async () => {
    mocks.getPvOrder.mockResolvedValue({
      ...DETAIL,
      has_unpriced_items: true,
      items: [
        DETAIL.items[0],
        {
          ...DETAIL.items[0],
          id: "i2",
          line_no: 2,
          product_name: "Bộ đầu tuýp",
          unit_price: null,
          line_total: null,
        },
      ],
      events: [
        {
          id: "e1",
          type: "CREATED",
          from_status: null,
          to_status: "NEW",
          note: null,
          actor_name: null,
          created_at: "2026-12-17T02:00:00Z",
        },
        {
          id: "e2",
          type: "NOTE",
          from_status: null,
          to_status: null,
          note: "Khách hẹn chiều",
          actor_name: "Quản lý kho",
          created_at: "2026-12-17T03:00:00Z",
        },
      ],
    });
    signInWith(["pv.order.view", "pv.order.process"]);
    renderWithProviders(<PvOrdersPage />);
    await userEvent.click(await screen.findByText("PV-2612-00001"));

    const drawer = await screen.findByRole("dialog", {
      name: "Đơn PV-2612-00001",
    });
    expect(
      await within(drawer).findByText("Khách hàng và giao nhận"),
    ).toBeInTheDocument();
    expect(within(drawer).getByText("1 Cầu Giấy")).toBeInTheDocument();
    expect(within(drawer).getByText("Gọi trước")).toBeInTheDocument();
    expect(within(drawer).getByText("Khách hẹn chiều")).toBeInTheDocument();

    await userEvent.click(
      within(drawer).getByRole("tab", { name: "Sản phẩm (2)" }),
    );
    const lines = await within(drawer).findByTestId("pvo-order-items");
    expect(within(lines).getByText("Bộ đầu tuýp")).toBeInTheDocument();
    expect(within(lines).getAllByText("Chưa có giá")).toHaveLength(2);
    expect(
      within(drawer).getByText("Tổng cộng chưa gồm 1 sản phẩm chưa có giá."),
    ).toBeInTheDocument();

    await userEvent.click(
      within(drawer).getByRole("tab", { name: "Lịch sử (2)" }),
    );
    await within(drawer).findByText("Khách đặt đơn trên App PV");
    const entries = within(drawer)
      .getAllByRole("listitem")
      .map((item) => item.textContent)
      .filter((text) => /Ghi chú|Khách đặt/.test(text ?? ""));
    expect(entries[0]).toContain("Khách hẹn chiều");
    expect(entries[1]).toContain("Khách đặt đơn trên App PV");
  });

  const UNPRICED: PvOrderDetail = {
    ...DETAIL,
    has_unpriced_items: true,
    items: [
      DETAIL.items[0],
      {
        ...DETAIL.items[0],
        id: "i2",
        line_no: 2,
        sku_code: "KIM-02",
        product_name: "Kìm cắt",
        unit_price: null,
        line_total: null,
        price_quotable: true,
      },
    ],
  };

  it("saves quoted prices only for products without a published price", async () => {
    signInWith(["pv.order.view", "pv.order.process"]);
    mocks.getPvOrder.mockResolvedValue(UNPRICED);
    const saved = {
      ...UNPRICED,
      version: 2,
      total: 2850000,
      has_unpriced_items: false,
      items: [
        UNPRICED.items[0],
        { ...UNPRICED.items[1], unit_price: 250000, line_total: 750000 },
      ],
    };
    mocks.quotePvOrderPrices.mockImplementation(async () => {
      mocks.getPvOrder.mockResolvedValue(saved);
      return saved;
    });
    renderWithProviders(<PvOrdersPage />);
    await userEvent.click(await screen.findByText("PV-2612-00001"));

    const task = await screen.findByRole("checkbox", { name: /giá/i });
    expect(task).toBeDisabled();
    expect(task).not.toBeChecked();
    await userEvent.click(screen.getByRole("button", { name: "Nhập giá" }));

    expect(
      screen.queryByRole("textbox", { name: "Đơn giá Máy khoan pin" }),
    ).not.toBeInTheDocument();
    const input = screen.getByRole("textbox", { name: "Đơn giá Kìm cắt" });
    const save = screen.getByRole("button", { name: "Lưu giá" });
    expect(save).toBeDisabled();
    await userEvent.type(input, "0");
    expect(save).toBeDisabled();
    await userEvent.clear(input);
    await userEvent.type(input, "250000");
    expect(input).toHaveValue("250.000");
    await userEvent.click(save);

    await waitFor(() =>
      expect(mocks.quotePvOrderPrices).toHaveBeenCalledWith(ROW.id, 1, [
        { id: "i2", unit_price: 250000 },
      ]),
    );
    await waitFor(() => expect(save).toBeDisabled());
    await userEvent.click(screen.getByRole("tab", { name: /Tổng quan/ }));
    await waitFor(() =>
      expect(screen.getByRole("checkbox", { name: /giá/i })).toBeChecked(),
    );
  });

  it("shows prices as text to roles that cannot process orders", async () => {
    signInWith(["pv.order.view"]);
    mocks.getPvOrder.mockResolvedValue(UNPRICED);
    renderWithProviders(<PvOrdersPage />);
    await userEvent.click(await screen.findByText("PV-2612-00001"));
    await userEvent.click(await screen.findByRole("tab", { name: /Sản phẩm/ }));

    const table = screen.getByTestId("pvo-order-items");
    expect(within(table).queryByRole("textbox")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Lưu giá" }),
    ).not.toBeInTheDocument();
  });

  it("keeps a note being typed and the ticked tasks while switching tabs", async () => {
    mocks.addPvOrderNote.mockResolvedValue(DETAIL);
    signInWith(["pv.order.view", "pv.order.process"]);
    renderWithProviders(<PvOrdersPage />);
    await userEvent.click(await screen.findByText("PV-2612-00001"));
    await userEvent.type(
      await screen.findByRole("textbox", { name: "Ghi chú nội bộ" }),
      "Giao sau 17h",
    );
    await userEvent.click(screen.getAllByRole("checkbox")[0]);

    await userEvent.click(screen.getByRole("tab", { name: /Sản phẩm/ }));
    await screen.findByTestId("pvo-order-items");
    await userEvent.click(screen.getByRole("tab", { name: "Tổng quan" }));

    expect(
      await screen.findByRole("textbox", { name: "Ghi chú nội bộ" }),
    ).toHaveValue("Giao sau 17h");
    expect(screen.getAllByRole("checkbox")[0]).toBeChecked();

    await userEvent.click(screen.getByRole("button", { name: "Thêm ghi chú" }));
    await waitFor(() =>
      expect(mocks.addPvOrderNote).toHaveBeenCalledWith(ROW.id, "Giao sau 17h"),
    );
    await waitFor(() =>
      expect(
        screen.getByRole("textbox", { name: "Ghi chú nội bộ" }),
      ).toHaveValue(""),
    );
  });

  it("cancels an order only after a reason is chosen", async () => {
    mocks.cancelPvOrder.mockResolvedValue(DETAIL);
    signInWith(["pv.order.view", "pv.order.cancel"]);
    renderWithProviders(<PvOrdersPage />);
    await userEvent.click(await screen.findByText("PV-2612-00001"));
    await userEvent.click(
      await screen.findByRole("button", { name: "Hủy đơn" }),
    );

    const confirm = await screen.findByRole("button", {
      name: "Xác nhận hủy đơn",
    });
    expect(confirm).toBeDisabled();
    await userEvent.click(
      await screen.findByRole("combobox", { name: /Lý do hủy/ }),
    );
    await userEvent.click(
      await screen.findByRole("option", { name: "Hết hàng" }),
    );
    await userEvent.click(confirm);
    await waitFor(() =>
      expect(mocks.cancelPvOrder).toHaveBeenCalledWith(
        ROW.id,
        1,
        "OUT_OF_STOCK",
        undefined,
      ),
    );
  });

  it("shows an error with a retry when the order cannot be loaded", async () => {
    mocks.getPvOrder.mockRejectedValue(new Error("offline"));
    signInWith(["pv.order.view"]);
    renderWithProviders(<PvOrdersPage />);
    await userEvent.click(await screen.findByText("PV-2612-00001"));

    const drawer = await screen.findByRole("dialog");
    const retry = await within(drawer).findByRole("button", {
      name: /Thử lại/,
    });
    mocks.getPvOrder.mockResolvedValue(DETAIL);
    await userEvent.click(retry);
    expect(
      await within(drawer).findByText("Khách hàng và giao nhận"),
    ).toBeInTheDocument();
  });

  it("hides processing actions from read-only roles", async () => {
    signInWith(["pv.order.view"]);
    renderWithProviders(<PvOrdersPage />);
    await userEvent.click(await screen.findByText("PV-2612-00001"));
    await screen.findByText("Khách hàng và giao nhận");
    for (const box of screen.getAllByRole("checkbox")) {
      expect(box).toBeDisabled();
    }
    expect(
      screen.queryByRole("textbox", { name: "Ghi chú nội bộ" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId("pvo-next")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Hủy đơn" }),
    ).not.toBeInTheDocument();
  });
});
