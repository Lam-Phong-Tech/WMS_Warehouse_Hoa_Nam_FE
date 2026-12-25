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
  branch_id: "b1",
  ...accounts,
  branches: [{ id: "b1", name: "Hoa Nam" }],
  accounts: [],
};

afterEach(() => {
  cleanupTestState();
  vi.clearAllMocks();
});

it("bấm Sửa mở form, lưu đúng phiên bản, hiện lỗi máy chủ cạnh form", async () => {
  load.mockResolvedValue({ write_enabled: false, connections: [connection] });
  save.mockRejectedValueOnce(new Error("Cấu hình vừa được người khác sửa."));
  save.mockResolvedValueOnce(connection);
  renderWithProviders(<SalesMisaSettingsPanel />);
  expect(await screen.findByText("Đang tắt")).toBeVisible();
  expect(screen.getByText(/chưa mở quyền ghi sang MISA/)).toBeVisible();
  expect(screen.queryByLabelText(/TK doanh thu/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Sửa MISA Hà Nội" }));
  expect(screen.queryByText(/Gửi từ ngày/)).toBeNull();
  // Máy chủ chưa mở quyền ghi thì không bật được.
  expect(screen.getByLabelText(/Gửi sang MISA/)).toBeDisabled();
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
    branch_id: "b1",
  });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("chỉ ra tài khoản không có trên MISA và bật gửi không cần chọn ngày", async () => {
  const listed = ["131", "5111", "33311", "632", "156"];
  load.mockResolvedValue({
    write_enabled: true,
    connections: [
      { ...connection, accounts: listed.map((n) => ({ number: n, name: n })) },
      { ...connection, key: "HCM", name: "MISA HCM", configured: false },
    ],
  });
  save.mockResolvedValue(connection);
  renderWithProviders(<SalesMisaSettingsPanel />);
  expect(await screen.findByText("2 tài khoản cần chọn lại")).toBeVisible();
  expect(screen.getByText("Chưa kết nối")).toBeVisible();
  expect(screen.queryByRole("button", { name: /MISA HCM/ })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Sửa MISA Hà Nội" }));
  expect(screen.getByText(/^5211: không dùng được trên MISA/)).toBeVisible();
  expect(screen.getByText(/^1561: không dùng được trên MISA/)).toBeVisible();
  fireEvent.click(screen.getByLabelText(/Gửi sang MISA/));
  fireEvent.click(screen.getByRole("button", { name: "Lưu cấu hình" }));
  await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
  expect(save).toHaveBeenCalledWith("HN", {
    ...accounts,
    version: 2,
    enabled: true,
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
  fireEvent.click(screen.getByRole("button", { name: "Xem MISA Hà Nội" }));
  expect(screen.getByLabelText(/TK doanh thu/)).toBeDisabled();
  expect(screen.queryByRole("button", { name: "Lưu cấu hình" })).toBeNull();
});
