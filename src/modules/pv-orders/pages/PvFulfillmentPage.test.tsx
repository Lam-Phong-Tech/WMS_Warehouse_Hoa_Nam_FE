import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@/test/test-utils";
import type {
  PvFulfillmentSettings,
  PvPickupPoint,
} from "@/modules/pv-orders/types/pv-orders.types";
import { normalizeTime, openDaysText } from "./pv-fulfillment-form";

const mocks = vi.hoisted(() => ({
  listPvPickupPoints: vi.fn(),
  createPvPickupPoint: vi.fn(),
  updatePvPickupPoint: vi.fn(),
  getPvFulfillmentSettings: vi.fn(),
  savePvFulfillmentSettings: vi.fn(),
  listPvCustomers: vi.fn(),
}));
const perms = vi.hoisted(() => ({ canManageFulfillment: true }));

vi.mock(
  "@/modules/pv-orders/services/pv-orders.service",
  async (importOriginal) => ({
    ...(await importOriginal<object>()),
    ...mocks,
  }),
);
vi.mock("@/shared/data/reference-queries", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useWarehouseDirectory: () => ({
    data: [
      { id: "hn", name: "Kho Hoa Nam HN" },
      { id: "hcm", name: "Kho Tp.HCM" },
    ],
  }),
}));
vi.mock("./pv-orders-utils", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePvOrderPermissions: () => perms,
}));

import { PvFulfillmentPage } from "./PvFulfillmentPage";

const POINT: PvPickupPoint = {
  id: "p1",
  code: "HN-CG",
  name: "Cửa hàng Cầu Giấy",
  address: "Số 1 Trần Thái Tông, Hà Nội",
  phone: "0240000001",
  warehouse: { id: "hn", name: "Kho Hoa Nam HN" },
  agency_id: null,
  open_days: "1111110",
  open_time: "08:00",
  close_time: "17:30",
  ready_after: "SAME_DAY_4H",
  maps_url: null,
  is_visible: true,
  sort_order: 1,
  open_orders: 3,
  version: 4,
  updated_at: null,
};
const SETTINGS: PvFulfillmentSettings = {
  delivery_enabled: true,
  pickup_enabled: true,
  shipping_fee: 30000,
  free_shipping_from: 2000000,
  earliest_days: 1,
  max_advance_days: 14,
  cutoff_time: "16:00",
  time_slots: [
    { code: "08-12", label: "08:00 - 12:00" },
    { code: "chieu", label: "13:00 - 17:00" },
  ],
  default_delivery_warehouse_id: "hn",
  province_warehouses: { HCM: "hcm" },
  checkout_note: null,
};
const stale = () =>
  Object.assign(new Error("stale"), {
    isAxiosError: true,
    response: { status: 412, data: {} },
  });

const openSettings = async () => {
  renderWithProviders(<PvFulfillmentPage />);
  await userEvent.click(
    await screen.findByRole("tab", { name: /Cấu hình giao hàng/ }),
  );
  return screen.findByTestId("pv-fulfillment-settings");
};
const saveButton = () => screen.getByRole("button", { name: "Lưu cấu hình" });
const retype = async (box: HTMLElement, text: string) => {
  await userEvent.clear(box);
  await userEvent.type(box, text);
};

describe("PvFulfillmentPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    perms.canManageFulfillment = true;
    mocks.listPvPickupPoints.mockResolvedValue([
      POINT,
      {
        ...POINT,
        id: "p2",
        code: "HN-DD",
        name: "Cửa hàng Đống Đa",
        is_visible: false,
        open_orders: 0,
      },
    ]);
    mocks.getPvFulfillmentSettings.mockResolvedValue({
      settings: SETTINGS,
      version: 7,
      updated_at: null,
    });
    mocks.savePvFulfillmentSettings.mockResolvedValue({
      settings: SETTINGS,
      version: 8,
      updated_at: null,
    });
    mocks.updatePvPickupPoint.mockResolvedValue(POINT);
    mocks.createPvPickupPoint.mockResolvedValue(POINT);
    mocks.listPvCustomers.mockResolvedValue({
      data: [],
      meta: {
        current_page: 1,
        per_page: 1,
        total: 0,
        last_page: 1,
        provinces: [
          { code: "HN", name: "Hà Nội" },
          { code: "HCM", name: "TP. Hồ Chí Minh" },
        ],
      },
    });
  });

  it("lists stores in a table and links to their orders", async () => {
    renderWithProviders(<PvFulfillmentPage />);
    const table = await screen.findByTestId("pvo-points-table");
    expect(await within(table).findByText("HN-CG")).toBeInTheDocument();
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((cell) => cell.textContent),
    ).toEqual([
      "#",
      "Mã điểm",
      "Trạng thái",
      "Cửa hàng",
      "Giờ mở cửa",
      "Kho xuất hàng",
      "Đơn đang xử lý",
      "Chức năng",
    ]);
    expect(within(table).getByRole("link", { name: "3 đơn" })).toHaveAttribute(
      "href",
      "/zalo-pv/orders?pickup_point_id=p1",
    );
  });

  it("finds a store without diacritics and filters hidden ones", async () => {
    renderWithProviders(<PvFulfillmentPage />);
    await screen.findByText("HN-CG");
    const box = screen.getByRole("textbox");
    await userEvent.type(box, "dong da");
    expect(screen.queryByText("HN-CG")).toBeNull();
    expect(screen.getByText("Hiển thị 1 / 2 cửa hàng")).toBeInTheDocument();
    await userEvent.clear(box);
    await userEvent.click(screen.getByRole("combobox", { name: /Trạng thái/ }));
    await userEvent.click(
      await screen.findByRole("option", { name: "Đang ẩn (1)" }),
    );
    expect(screen.getByText("HN-DD")).toBeInTheDocument();
    expect(screen.queryByText("HN-CG")).toBeNull();
  });

  it("sends only the fields that changed on a store", async () => {
    renderWithProviders(<PvFulfillmentPage />);
    await userEvent.click(await screen.findByRole("button", { name: "HN-CG" }));
    const dialog = await screen.findByRole("dialog", {
      name: "Cửa hàng Cầu Giấy",
    });
    const save = within(dialog).getByRole("button", { name: "Lưu" });
    expect(save).toBeDisabled();
    await retype(within(dialog).getByLabelText(/^Đóng cửa/), "7");
    await userEvent.click(save);
    expect(
      await within(dialog).findByText("Phải sau giờ mở cửa."),
    ).toBeInTheDocument();
    expect(mocks.updatePvPickupPoint).not.toHaveBeenCalled();

    await retype(within(dialog).getByLabelText(/^Đóng cửa/), "2030");
    await userEvent.click(within(dialog).getByRole("button", { name: "CN" }));
    await userEvent.click(save);
    await waitFor(() =>
      expect(mocks.updatePvPickupPoint).toHaveBeenCalledWith("p1", 4, {
        open_days: "1111111",
        open_time: "08:00",
        close_time: "20:30",
      }),
    );
  });

  it("requires name, address, code and warehouse for a new store", async () => {
    renderWithProviders(<PvFulfillmentPage />);
    await screen.findByText("HN-CG");
    await userEvent.click(
      screen.getByRole("button", { name: "Thêm điểm nhận" }),
    );
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Thêm điểm nhận" }),
    );
    expect(await within(dialog).findAllByText("Bắt buộc nhập.")).toHaveLength(
      4,
    );
    expect(mocks.createPvPickupPoint).not.toHaveBeenCalled();
  });

  it("saves only the settings that changed and keeps them across tabs", async () => {
    const panel = await openSettings();
    expect(saveButton()).toBeDisabled();
    await retype(within(panel).getByLabelText("Phí mỗi đơn"), "45000");
    expect(panel).toHaveTextContent(/Sau khi lưu.*phí giao 45\.000/);

    await userEvent.click(screen.getByRole("tab", { name: /Điểm nhận hàng/ }));
    await screen.findByText("HN-CG");
    await userEvent.click(
      screen.getByRole("tab", { name: /Cấu hình giao hàng/ }),
    );
    expect(await screen.findByLabelText("Phí mỗi đơn")).toHaveValue("45.000");

    await userEvent.click(saveButton());
    await waitFor(() =>
      expect(mocks.savePvFulfillmentSettings).toHaveBeenCalledWith(7, {
        shipping_fee: 45000,
      }),
    );
  });

  it("keeps slot codes that orders already use and names new ones by time", async () => {
    const panel = await openSettings();
    await userEvent.click(
      within(panel).getByRole("button", { name: "Thêm khung giờ" }),
    );
    await userEvent.click(saveButton());
    expect(
      await within(panel).findByText("Nhập giờ dạng 08:00."),
    ).toBeInTheDocument();
    await userEvent.type(
      within(panel).getByRole("textbox", { name: "Khung giờ 3, từ giờ" }),
      "18",
    );
    await userEvent.type(
      within(panel).getByRole("textbox", { name: "Khung giờ 3, đến giờ" }),
      "2030",
    );
    await userEvent.click(saveButton());
    await waitFor(() =>
      expect(mocks.savePvFulfillmentSettings).toHaveBeenCalledWith(7, {
        time_slots: [
          ...SETTINGS.time_slots,
          { code: "18-2030", label: "18:00 - 20:30" },
        ],
      }),
    );
  });

  it("shows and edits the warehouse of each province", async () => {
    const panel = await openSettings();
    expect(
      await within(panel).findByText("TP. Hồ Chí Minh"),
    ).toBeInTheDocument();
    await userEvent.click(
      within(panel).getByRole("combobox", { name: /Thêm kho riêng/ }),
    );
    await userEvent.click(
      await screen.findByRole("option", { name: "Hà Nội" }),
    );
    await userEvent.click(
      within(panel).getByRole("button", {
        name: "Bỏ kho riêng của TP. Hồ Chí Minh",
      }),
    );
    await userEvent.click(saveButton());
    await waitFor(() =>
      expect(mocks.savePvFulfillmentSettings).toHaveBeenCalledWith(7, {
        province_warehouses: { HN: "hn" },
      }),
    );
  });

  it("keeps unsaved edits when someone else changed the settings", async () => {
    mocks.savePvFulfillmentSettings.mockRejectedValue(stale());
    const panel = await openSettings();
    await retype(within(panel).getByLabelText("Đặt trước tối đa"), "0");
    await userEvent.click(saveButton());
    expect(mocks.savePvFulfillmentSettings).not.toHaveBeenCalled();
    await retype(within(panel).getByLabelText("Đặt trước tối đa"), "7");
    await userEvent.click(saveButton());
    await waitFor(() =>
      expect(mocks.getPvFulfillmentSettings).toHaveBeenCalledTimes(2),
    );
    expect(within(panel).getByLabelText("Đặt trước tối đa")).toHaveValue("7");
    await userEvent.click(screen.getByRole("button", { name: "Bỏ thay đổi" }));
    expect(within(panel).getByLabelText("Đặt trước tối đa")).toHaveValue("14");
  });

  it("is read-only without the manage permission", async () => {
    perms.canManageFulfillment = false;
    const panel = await openSettings();
    expect(within(panel).getByLabelText("Phí mỗi đơn")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Lưu cấu hình" })).toBeNull();
    await userEvent.click(screen.getByRole("tab", { name: /Điểm nhận hàng/ }));
    await screen.findByText("HN-CG");
    expect(screen.queryByRole("button", { name: /Sửa|Thêm/ })).toBeNull();
  });

  it("normalizes typed times and shortens open days", () => {
    expect(
      ["8", "800", "8:5", "8h30", "24:00", "x"].map(normalizeTime),
    ).toEqual(["08:00", "08:00", "08:50", "08:30", "24:00", "x"]);
    const names = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
    expect(openDaysText("1111110", names, "Cả tuần")).toBe("T2 – T7");
    expect(openDaysText("1111111", names, "Cả tuần")).toBe("Cả tuần");
    expect(openDaysText("1010001", names, "Cả tuần")).toBe("T2, T4, CN");
  });
});
