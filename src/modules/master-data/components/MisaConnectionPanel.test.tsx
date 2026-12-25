import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { renderWithProviders } from "@/test/test-utils";
import { cleanupTestState } from "@/test/setup";

const api = vi.hoisted(() => ({
  loadInbound: vi.fn(),
  saveInbound: vi.fn(),
  sync: vi.fn(),
  loadSales: vi.fn(),
  saveSales: vi.fn(),
}));
vi.mock("@/modules/inbound/services/inboundMisaService", async (original) => ({
  ...(await original<object>()),
  fetchInboundMisaSettings: api.loadInbound,
  saveInboundMisaSettings: api.saveInbound,
  syncInboundMisaCatalogs: api.sync,
}));
vi.mock("@/modules/sales/services/sales-invoice.service", async (original) => ({
  ...(await original<object>()),
  getSalesMisaSettings: api.loadSales,
  saveSalesMisaSettings: api.saveSales,
}));

import { MisaConnectionPanel } from "./MisaConnectionPanel";

const shared = {
  key: "HN",
  name: "AMIS Hà Nội",
  configured: true,
  can_edit: true,
  branches: [{ id: "b1", name: "Hoa Nam" }],
  accounts: ["131", "1331", "156", "331", "33311", "5111", "521", "632"].map(
    (number) => ({ number, name: `TK ${number}` }),
  ),
};
const inboundSaved = {
  version: 3,
  enabled: true,
  debit_account: "156",
  credit_account: "331",
  vat_account: "1331",
  default_vat_rate: null,
  branch_id: "b1",
  purchase_purpose_id: "1",
};
const inbound = {
  ...shared,
  ...inboundSaved,
  last_synced_at: null,
  stocks: [{ code: "KM", name: "Kho máy" }],
  warehouses: [
    { id: "WH-1", code: "KHO-TONG-HN", name: "Kho Hà Nội", stock_code: "KM" },
  ],
};
const inboundPayload = {
  ...inboundSaved,
  warehouse_stocks: [{ warehouse_id: "WH-1", stock_code: "KM" }],
};
const salesPayload = {
  version: 2,
  enabled: false,
  receivable_account: "131",
  revenue_account: "5111",
  vat_account: "33311",
  discount_account: "5211",
  cost_account: "632",
  stock_account: "156",
};
const sales = { ...shared, ...salesPayload, branch_id: null };
const answer = (
  receipts: object[] = [inbound],
  vouchers: object[] = [sales],
  write_enabled = true,
) => {
  api.loadInbound.mockResolvedValue({
    write_enabled,
    purchase_purposes: [{ id: "1", name: "Nhóm 1" }],
    vat_rates: [0, 8, 10],
    connections: receipts,
  });
  api.loadSales.mockResolvedValue({ write_enabled, connections: vouchers });
};
const show = (canInbound = true, canSales = true) =>
  renderWithProviders(
    <MisaConnectionPanel canInbound={canInbound} canSales={canSales} />,
  );

beforeEach(() => answer());
afterEach(() => {
  cleanupTestState();
  vi.resetAllMocks();
});

it("bật tắt ngay trên thẻ, dùng chung chi nhánh; không còn ô ngày", async () => {
  api.saveSales.mockResolvedValue({ ...sales, version: 3 });
  show();
  const receipts = await screen.findByLabelText(/Gửi phiếu nhập kho/);
  const vouchers = screen.getByLabelText(/Gửi chứng từ bán hàng/);
  expect(receipts).toBeChecked();
  expect(vouchers).not.toBeChecked();
  expect(screen.queryByText(/ngày bắt đầu|từ ngày/i)).toBeNull();
  fireEvent.click(vouchers);
  await waitFor(() =>
    expect(api.saveSales).toHaveBeenCalledWith("HN", {
      ...salesPayload,
      enabled: true,
      branch_id: "b1",
    }),
  );
  expect(api.saveInbound).not.toHaveBeenCalled();
});

it("máy chủ không cho bật thì hiện lý do trong thẻ, công tắc về như cũ", async () => {
  api.saveSales.mockRejectedValue(new Error("Tài khoản không dùng được"));
  show();
  fireEvent.click(await screen.findByLabelText(/Gửi chứng từ bán hàng/));
  expect(await screen.findByRole("alert")).toBeInTheDocument();
  expect(screen.getByLabelText(/Gửi chứng từ bán hàng/)).not.toBeChecked();
});

it("form kế toán chỉ ra tài khoản hỏng và chỉ lưu phần có đổi", async () => {
  api.saveSales.mockResolvedValue({ ...sales, version: 3 });
  answer([inbound], [{ ...sales, branch_id: "b1" }]);
  show();
  expect(await screen.findByText("1 mục cần xem")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Sửa" }));
  const dialog = within(screen.getByRole("dialog"));
  expect(dialog.getByLabelText("Kho MISA Kho Hà Nội")).toBeInTheDocument();
  fireEvent.click(dialog.getByRole("tab", { name: "Bán hàng" }));
  expect(
    await dialog.findByText(/^5211: không dùng được trên MISA/),
  ).toBeVisible();
  fireEvent.mouseDown(dialog.getByRole("combobox", { name: "TK chiết khấu" }));
  fireEvent.click(await screen.findByRole("option", { name: /^521 / }));
  fireEvent.click(dialog.getByRole("button", { name: "Lưu cấu hình" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(api.saveSales).toHaveBeenCalledWith("HN", {
    ...salesPayload,
    discount_account: "521",
    branch_id: "b1",
  });
  expect(api.saveInbound).not.toHaveBeenCalled();
});

it("lưu lại sau khi một phần lỗi thì dùng phiên bản mới của phần đã lưu", async () => {
  answer([{ ...inbound, branch_id: "cũ" }], [{ ...sales, branch_id: "b1" }]);
  api.saveInbound.mockResolvedValue({ ...inbound, version: 4 });
  api.saveSales.mockRejectedValueOnce(new Error("Lỗi mạng"));
  api.saveSales.mockResolvedValueOnce({ ...sales, version: 3 });
  show();
  await screen.findByText("1 mục cần xem");
  fireEvent.click(screen.getByRole("button", { name: "Sửa" }));
  const dialog = within(screen.getByRole("dialog"));
  fireEvent.click(dialog.getByRole("tab", { name: "Bán hàng" }));
  fireEvent.mouseDown(
    await dialog.findByRole("combobox", { name: "TK chiết khấu" }),
  );
  fireEvent.click(await screen.findByRole("option", { name: /^521 / }));
  const button = dialog.getByRole("button", { name: "Lưu cấu hình" });
  fireEvent.click(button);
  expect(await dialog.findByRole("alert")).toBeInTheDocument();
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(api.saveInbound).toHaveBeenCalledTimes(1);
  expect(api.saveInbound).toHaveBeenCalledWith("HN", inboundPayload);
  expect(api.saveSales).toHaveBeenCalledTimes(2);
});

it("theo quyền và trạng thái: chỉ hiện phần được xem, chưa kết nối thì không có công tắc", async () => {
  answer(
    [],
    [
      { ...sales, can_edit: false },
      { ...sales, key: "HCM", name: "AMIS HCM", configured: false },
    ],
    false,
  );
  show(false, true);
  expect(await screen.findByLabelText(/Gửi chứng từ bán hàng/)).toBeDisabled();
  expect(screen.queryByLabelText(/Gửi phiếu nhập kho/)).toBeNull();
  expect(screen.getByText("Máy chủ đang khóa ghi sang MISA")).toBeVisible();
  expect(screen.getByText("Chưa kết nối")).toBeVisible();
  expect(screen.getByRole("button", { name: "Xem" })).toBeVisible();
  expect(screen.queryByRole("button", { name: /Kiểm tra/ })).toBeNull();
  expect(api.loadInbound).not.toHaveBeenCalled();
});
