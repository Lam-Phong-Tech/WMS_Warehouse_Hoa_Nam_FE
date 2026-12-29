import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/shared/store/auth.store";
import type {
  Customer,
  CustomerRow,
  UnlinkedPartner,
} from "../services/partner-profile.service";
import { supplierApi as api } from "../services/supplier-profile.service";
import SupplierListPage from "./SupplierListPage";

vi.mock("../services/supplier-profile.service");
vi.mock("@/shared/lib/vn-address", async (original) => ({
  ...(await original<object>()),
  useVnProvinces: () => ({ data: [] }),
  useVnWards: () => ({ data: [] }),
}));

const ALL = ["supplier.view", "supplier.create", "supplier.update"];
const row: CustomerRow = {
  id: "s-1",
  code: "NCC-001",
  name: "Công ty Phụ tùng Bắc Hà",
  kind: "ORGANIZATION",
  is_customer: true,
  tax_code: "0109000012",
  contact_name: "Lê Hoa",
  phone: "0912345678",
  landline: null,
  address: null,
  group: null,
  status: "ACTIVE",
  version: 1,
  misa: [],
};
const supplier = {
  ...row,
  is_internal: false,
  code_locked: false,
  credit_days: null,
  credit_limit: null,
  bank_accounts: [],
  delivery_same_as_address: false,
  delivery_addresses: [],
  province_code: null,
  ward_code: null,
  country: "Việt Nam",
} as unknown as Customer;
const vendor = {
  amis_id: "p-1",
  code: "NCC00500",
  name: "Máy nông nghiệp Đông Á",
  inactive: false,
  kind: "ORGANIZATION",
  is_customer: false,
  tax_code: "0109000099",
  address: null,
  landline: null,
  phone: null,
  contact_name: null,
  credit_days: null,
  credit_limit: null,
  delivery_address: null,
  group: null,
  customer: null,
  sources: [
    { connection: "HN", amis_id: "p-1", code: "NCC00500", name: "Đông Á" },
  ],
  invalid: [],
} as UnlinkedPartner;
const pageOf = <T,>(rows: T[], total = rows.length) => ({
  rows,
  page: 1,
  perPage: 10,
  total,
  lastPage: 1,
});

function setup(permissions = ALL, path = "/master-data/suppliers") {
  useAuthStore.setState({
    permissionCodes: permissions,
    isSuperAdmin: false,
    isProfileLoaded: true,
  });
  render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false },
          },
        })
      }
    >
      <MemoryRouter initialEntries={[path]}>
        <SupplierListPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("trang Nhà cung cấp", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.list).mockResolvedValue(pageOf([row]));
    vi.mocked(api.get).mockResolvedValue(supplier);
    vi.mocked(api.formOptions).mockResolvedValue({
      next_code: "NCC00009",
      groups: [],
      payment_terms: [],
      sales_users: [],
      receivable_accounts: [{ number: "131", name: "Phải thu" }],
      payable_accounts: [{ number: "331", name: "Phải trả" }],
    });
    vi.mocked(api.misaStatus).mockResolvedValue({
      connections: [
        { key: "HN", name: "MISA", last_success_at: null, last_failed: false },
      ],
    });
    vi.mocked(api.unlinked).mockResolvedValue(pageOf([vendor], 4));
  });

  it("thêm nhà cung cấp với mã gợi ý và cờ Là khách hàng", async () => {
    vi.mocked(api.create).mockResolvedValue(supplier);
    setup();
    expect(await screen.findByText(row.name)).toBeVisible();
    expect(
      screen.getByRole("heading", { name: "Danh sách nhà cung cấp" }),
    ).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Thêm nhà cung cấp" }));
    await screen.findByDisplayValue("NCC00009");
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }));
    expect(
      await within(dialog).findByText("Nhập tên nhà cung cấp."),
    ).toBeVisible();
    expect(api.create).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByLabelText(/^Tên nhà cung cấp/), {
      target: { value: "Bắc Hà 2" },
    });
    fireEvent.click(
      within(dialog).getByRole("checkbox", { name: "Là khách hàng" }),
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }));
    await waitFor(() =>
      expect(api.create).toHaveBeenCalledWith(
        expect.objectContaining({
          code: "NCC00009",
          name: "Bắc Hà 2",
          is_customer: true,
          misa_links: [],
        }),
      ),
    );
  });

  it("sửa nhà cung cấp đã liên kết: đổi được mã, gửi kèm phiên bản đang mở", async () => {
    vi.mocked(api.update).mockResolvedValue(supplier);
    vi.mocked(api.get).mockResolvedValue({
      ...supplier,
      misa: [
        {
          connection: "HN",
          state: "LINKED",
          amis_id: "p-9",
          amis_code: "NCC-001",
          amis_name: null,
          amis_inactive: false,
        },
      ],
    });
    setup();
    fireEvent.click(await screen.findByText(row.name));
    fireEvent.change(await screen.findByDisplayValue(row.name), {
      target: { value: "Bắc Hà mới" },
    });
    fireEvent.change(screen.getByDisplayValue("NCC-001"), {
      target: { value: "NCC00077" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
    await waitFor(() =>
      expect(api.update).toHaveBeenCalledWith(
        "s-1",
        1,
        expect.objectContaining({ name: "Bắc Hà mới", code: "NCC00077" }),
      ),
    );
  });

  it("nút Chưa đồng bộ mở danh sách nhà cung cấp MISA", async () => {
    setup();
    fireEvent.click(
      await screen.findByRole("button", { name: /Chưa đồng bộ\s*4/ }),
    );
    expect(
      await screen.findByRole("heading", {
        name: "Nhà cung cấp MISA chưa đồng bộ",
      }),
    ).toBeVisible();
    expect(await screen.findByText(vendor.name)).toBeVisible();
  });

  it("chỉ có quyền xem thì không thêm, sửa được", async () => {
    setup(["supplier.view"]);
    fireEvent.click(await screen.findByText(row.name));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(
      screen.queryByRole("button", { name: /Thêm|Sửa|Đồng bộ/ }),
    ).toBeNull();
  });

  it("quyền thêm và quyền sửa tách nhau", async () => {
    setup(["supplier.view", "supplier.create"]);
    fireEvent.click(await screen.findByText(row.name));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(
      screen.getByRole("button", { name: "Thêm nhà cung cấp" }),
    ).toBeEnabled();
  });

  it("thiếu quyền xem thì không gọi danh sách", () => {
    setup([]);
    expect(api.list).not.toHaveBeenCalled();
    expect(
      screen.getByText("Bạn không có quyền xem danh sách nhà cung cấp."),
    ).toBeVisible();
  });
});
