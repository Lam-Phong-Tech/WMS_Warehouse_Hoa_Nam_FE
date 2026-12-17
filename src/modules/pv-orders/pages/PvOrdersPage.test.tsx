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
  getPvOrdersSummary: vi.fn(),
  getPvOrder: vi.fn(),
  transitionPvOrder: vi.fn(),
  listPvPickupPoints: vi.fn(),
}));

vi.mock("@/modules/pv-orders/services/pv-orders.service", () => ({
  listPvOrders: mocks.listPvOrders,
  getPvOrdersSummary: mocks.getPvOrdersSummary,
  getPvOrder: mocks.getPvOrder,
  transitionPvOrder: mocks.transitionPvOrder,
  listPvPickupPoints: mocks.listPvPickupPoints,
  cancelPvOrder: vi.fn(),
  addPvOrderNote: vi.fn(),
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
    mocks.listPvOrders.mockResolvedValue({
      data: [ROW],
      meta: { current_page: 1, per_page: 20, total: 1, last_page: 1 },
    });
    mocks.getPvOrdersSummary.mockResolvedValue({
      by_status: {
        NEW: 1,
        CONFIRMED: 0,
        PREPARING: 0,
        SHIPPING: 0,
        READY: 0,
        DONE: 0,
        CANCELLED: 0,
      },
      total: 1,
      today_new: 1,
      today_revenue: 2100000,
      pending_action: 1,
      due_today: 0,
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

  it("lists orders with pinned code/customer columns and status counts", async () => {
    signInWith(["pv.order.view"]);
    renderWithProviders(<PvOrdersPage />);

    const table = await screen.findByTestId("pvo-orders-table");
    expect(await within(table).findByText("PV-2612-00001")).toBeInTheDocument();
    expect(within(table).getByText("Nguyễn Văn A")).toBeInTheDocument();
    expect(within(table).getByText("Cửa hàng Cầu Giấy")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Mới/ })).toBeInTheDocument();
    expect(mocks.listPvOrders).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, status: "" }),
    );
  });

  it("filters by status tab", async () => {
    signInWith(["pv.order.view"]);
    renderWithProviders(<PvOrdersPage />);
    await screen.findByText("PV-2612-00001");

    await userEvent.click(screen.getByRole("tab", { name: /Hoàn tất/ }));
    await waitFor(() =>
      expect(mocks.listPvOrders).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: "DONE", page: 1 }),
      ),
    );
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

  it("hides processing actions from read-only roles", async () => {
    signInWith(["pv.order.view"]);
    renderWithProviders(<PvOrdersPage />);
    await userEvent.click(await screen.findByText("PV-2612-00001"));
    await screen.findByText("Máy khoan pin", { selector: "td" });
    expect(screen.queryByTestId("pvo-next")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Hủy đơn" }),
    ).not.toBeInTheDocument();
  });
});
