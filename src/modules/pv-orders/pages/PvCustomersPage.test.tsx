import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@/test/test-utils";
import type {
  PvCustomerDetail,
  PvOrderRow,
} from "@/modules/pv-orders/types/pv-orders.types";

const mocks = vi.hoisted(() => ({
  listPvCustomers: vi.fn(),
  getPvCustomer: vi.fn(),
  getPvOrder: vi.fn(),
}));

vi.mock(
  "@/modules/pv-orders/services/pv-orders.service",
  async (importOriginal) => ({
    ...(await importOriginal<object>()),
    ...mocks,
  }),
);

import { PvCustomersPage } from "@/modules/pv-orders/pages/PvCustomersPage";

const ORDER: PvOrderRow = {
  id: "o1",
  code: "PV-2612-00003",
  status: "SHIPPING",
  fulfillment_method: "DELIVERY",
  customer_id: "c1",
  customer_name: "Phạm Minh Đức",
  phone: "0900000104",
  zalo_name: "Đức (Zalo)",
  province_name: "TP. Hồ Chí Minh",
  item_count: 3,
  quantity_total: 8,
  first_item_name: "Bộ đầu tuýp 94 chi tiết",
  subtotal: 0,
  shipping_fee: 30000,
  total: 30000,
  has_unpriced_items: true,
  requested_date: "2026-12-19",
  time_slot: "08-12",
  warehouse: { id: "w1", name: "Kho Tp.HCM" },
  pickup_point: null,
  next_status: "DONE",
  cancellable: true,
  version: 1,
  created_at: "2026-12-17T03:14:00Z",
  updated_at: null,
};

const DETAIL: PvCustomerDetail = {
  id: "c1",
  full_name: "Phạm Minh Đức",
  phone: "0900000104",
  zalo_name: "Đức (Zalo)",
  zalo_user_id: null,
  province_code: "HCM",
  province_name: "TP. Hồ Chí Minh",
  orders_count: 2,
  total_value: 60000,
  last_order_at: "2026-12-17T03:14:00Z",
  created_at: "2026-12-14T01:03:00Z",
  pii_masked: false,
  orders: [
    ORDER,
    { ...ORDER, id: "o2", code: "PV-2612-00002", status: "DONE" },
    { ...ORDER, id: "o3", code: "PV-2612-00001", status: "CANCELLED" },
  ],
};

const page = (provinces?: { code: string; name: string }[]) => ({
  data: [DETAIL],
  meta: { current_page: 1, per_page: 10, total: 1, last_page: 1, provinces },
});

describe("PvCustomersPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    mocks.listPvCustomers.mockResolvedValue(
      page([
        { code: "HN", name: "Hà Nội" },
        { code: "HCM", name: "TP. Hồ Chí Minh" },
      ]),
    );
    mocks.getPvCustomer.mockResolvedValue(DETAIL);
    mocks.getPvOrder.mockReturnValue(new Promise(() => {}));
  });

  it("lists customers in the shared list frame without the KPI card", async () => {
    renderWithProviders(<PvCustomersPage />);
    const table = await screen.findByTestId("pvo-customers-table");
    expect(await within(table).findByText("Phạm Minh Đức")).toBeInTheDocument();
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((cell) => cell.textContent),
    ).toEqual([
      "#",
      "Khách hàng",
      "Điện thoại",
      "Tỉnh / thành",
      "Số đơn",
      "Tổng giá trị",
      "Đơn gần nhất",
      "Chức năng",
    ]);
    expect(
      screen.getByText("Hiển thị 1 – 1 / 1 khách hàng"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/gộp theo số điện thoại/)).toBeNull();
  });

  it("searches only once the phone number is complete", async () => {
    renderWithProviders(<PvCustomersPage />);
    await screen.findByText("Phạm Minh Đức");
    const input = screen.getByRole("textbox", { name: /số điện thoại/ });

    await userEvent.type(input, "09000");
    expect(
      await screen.findByText("Nhập đủ số điện thoại để tìm."),
    ).toBeInTheDocument();
    expect(mocks.listPvCustomers).toHaveBeenCalledTimes(1);

    await userEvent.type(input, "00104");
    await waitFor(() =>
      expect(mocks.listPvCustomers).toHaveBeenLastCalledWith(
        expect.objectContaining({ q: "0900000104" }),
      ),
    );
  });

  it("filters by the provinces the server reports and clears again", async () => {
    renderWithProviders(<PvCustomersPage />);
    await userEvent.click(
      await screen.findByRole("combobox", { name: /Tỉnh/ }),
    );
    await userEvent.click(
      await screen.findByRole("option", { name: /Hồ Chí Minh/ }),
    );
    await waitFor(() =>
      expect(mocks.listPvCustomers).toHaveBeenLastCalledWith(
        expect.objectContaining({ province_code: "HCM", page: 1 }),
      ),
    );
    await userEvent.click(screen.getByRole("button", { name: "Xóa lọc" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Xóa lọc" }),
      ).not.toBeInTheDocument(),
    );
  });

  it("hides the province filter when the server sends no provinces", async () => {
    mocks.listPvCustomers.mockResolvedValue(page());
    renderWithProviders(<PvCustomersPage />);
    await screen.findByText("Phạm Minh Đức");
    expect(screen.queryByRole("combobox", { name: /Tỉnh/ })).toBeNull();
  });

  it("shows the customer on one page and opens an order from it", async () => {
    renderWithProviders(<PvCustomersPage />);
    await userEvent.click(
      await screen.findByRole("button", { name: "Xem Phạm Minh Đức" }),
    );
    const orders = await screen.findByTestId("pvo-customer-orders");
    const dialog = screen.getByRole("dialog", { name: "Phạm Minh Đức" });
    expect(within(dialog).queryByRole("tab")).toBeNull();
    // Đơn hủy không tính: 1 đơn đang giao, 2 đơn còn thiếu giá.
    expect(
      within(dialog).getByText("Đang xử lý").nextElementSibling,
    ).toHaveTextContent(/^1$/);
    expect(within(dialog).getByText(/chưa có giá ở 2 đơn/)).toBeInTheDocument();
    expect(within(orders).getByText("Đang giao")).toBeInTheDocument();

    await userEvent.click(
      within(orders).getByRole("button", { name: "PV-2612-00003" }),
    );
    await waitFor(() => expect(mocks.getPvOrder).toHaveBeenCalledWith("o1"));
  });

  it("offers a retry when the customer cannot be loaded", async () => {
    mocks.getPvCustomer.mockRejectedValue(new Error("boom"));
    renderWithProviders(<PvCustomersPage />);
    await userEvent.click(await screen.findByText("Phạm Minh Đức"));
    expect(
      await screen.findByText(/Không tải được dữ liệu/, undefined, {
        timeout: 5000,
      }),
    ).toBeInTheDocument();
  });
});
