import { afterEach, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { renderWithProviders } from "@/test/test-utils";
import { cleanupTestState } from "@/test/setup";

const { load, save } = vi.hoisted(() => ({ load: vi.fn(), save: vi.fn() }));
vi.mock("@/modules/sales/services/sales-invoice.service", async (original) => ({
  ...(await original<object>()),
  getSalesMisaSettings: load,
  saveSalesMisaSettings: save,
}));

import { SalesMisaSettingsPanel } from "./SalesMisaSettingsPanel";

const accounts = {
  receivable_account: "131",
  revenue_account: "5111",
  vat_account: "33311",
  discount_account: "5211",
  cost_account: "632",
  stock_account: "1561",
};
const connection = {
  key: "HN",
  name: "MISA Hà Nội",
  configured: true,
  can_edit: true,
  version: 2,
  enabled: false,
  start_date: "2027-01-01",
  branch_id: "b1",
  ...accounts,
  branches: [{ id: "b1", name: "Hoa Nam" }],
  accounts: [],
};

afterEach(() => {
  cleanupTestState();
  vi.clearAllMocks();
});

it("lưu tài khoản và ngày bắt đầu đúng phiên bản, hiện lỗi máy chủ cạnh form", async () => {
  load.mockResolvedValue({ write_enabled: false, connections: [connection] });
  save.mockRejectedValueOnce(new Error("Cấu hình vừa được người khác sửa."));
  save.mockResolvedValueOnce(connection);
  renderWithProviders(<SalesMisaSettingsPanel />);
  expect(await screen.findByText("Chưa bật")).toBeVisible();
  expect(screen.getByText(/chưa mở quyền ghi sang MISA/)).toBeVisible();
  fireEvent.change(screen.getByLabelText(/TK doanh thu/), {
    target: { value: "5112" },
  });
  const button = screen.getByRole("button", { name: "Lưu cấu hình" });
  fireEvent.click(button);
  expect(await screen.findByRole("alert")).toBeInTheDocument();
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
  expect(save).toHaveBeenLastCalledWith("HN", {
    ...accounts,
    revenue_account: "5112",
    version: 2,
    enabled: false,
    start_date: "2027-01-01",
    branch_id: "b1",
  });
});

it("không phụ trách kho của kết nối thì chỉ xem", async () => {
  load.mockResolvedValue({
    write_enabled: true,
    connections: [{ ...connection, enabled: true, can_edit: false }],
  });
  renderWithProviders(<SalesMisaSettingsPanel />);
  expect(await screen.findByText("Đang gửi")).toBeVisible();
  expect(screen.getByLabelText(/TK doanh thu/)).toBeDisabled();
  expect(screen.queryByRole("button", { name: "Lưu cấu hình" })).toBeNull();
});
