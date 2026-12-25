import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiEnvelopeError } from "@/shared/api/api-error";
import { useAuthStore } from "@/shared/store/auth.store";
import * as api from "../services/customer.service";
import CustomerListPage from "./CustomerListPage";

vi.mock("../services/customer.service");
vi.mock("@/shared/lib/vn-address", async (original) => ({
  ...(await original<object>()),
  useVnProvinces: () => ({ data: [] }),
  useVnWards: () => ({ data: [] }),
}));

const row: api.CustomerRow = {
  id: "c-1",
  code: "KH00001",
  name: "Công ty Minh Phát",
  recipient_type: "AGENCY",
  kind: "ORGANIZATION",
  is_vendor: true,
  tax_code: "0109000012",
  contact_name: "Lê Hoa",
  phone: "0912345678",
  landline: null,
  group: null,
  status: "ACTIVE",
  version: 0,
  misa: [],
};
const customer = {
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
} as unknown as api.Customer;
const partner = {
  amis_id: "p-1",
  code: "KH00500",
  name: "Công ty Đông Á",
  inactive: false,
  kind: "ORGANIZATION",
  is_vendor: false,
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
} as api.MisaPartner;

function setup(permissions = ["agency.view", "agency.manage"]) {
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
      <MemoryRouter>
        <CustomerListPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const openCreate = async () => {
  await screen.findByText("Công ty Minh Phát");
  fireEvent.click(screen.getByRole("button", { name: "Thêm khách hàng" }));
  await screen.findByDisplayValue("KH00009");
  return screen.getByRole("dialog");
};
const chooseType = (dialog: HTMLElement) => {
  fireEvent.mouseDown(
    within(dialog).getByRole("combobox", { name: /Loại khách hàng/ }),
  );
  fireEvent.click(screen.getByRole("option", { name: "Đại lý" }));
};

describe("trang Khách hàng", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.listCustomers).mockResolvedValue({
      rows: [row],
      page: 1,
      perPage: 10,
      total: 1,
      lastPage: 1,
    });
    vi.mocked(api.getCustomer).mockResolvedValue(customer);
    vi.mocked(api.getCustomerFormOptions).mockResolvedValue({
      next_code: "KH00009",
      groups: [],
      payment_terms: [],
      sales_users: [],
      receivable_accounts: [{ number: "131", name: "Phải thu" }],
      payable_accounts: [{ number: "331", name: "Phải trả" }],
    });
    vi.mocked(api.getCustomerMisaStatus).mockResolvedValue({
      connections: [
        {
          key: "HN",
          name: "MISA Hà Nội",
          last_success_at: "2026-12-25T01:00:00Z",
          last_failed: false,
        },
      ],
    });
    vi.mocked(api.searchMisaPartners).mockResolvedValue([partner]);
  });

  it("bấm vào dòng thì mở form sửa và lưu kèm phiên bản 0 của khách chưa sửa lần nào", async () => {
    vi.mocked(api.updateCustomer).mockResolvedValue(customer);
    setup();
    fireEvent.click(await screen.findByText("Công ty Minh Phát"));
    const name = await screen.findByDisplayValue("Công ty Minh Phát");
    fireEvent.change(name, { target: { value: "Minh Phát mới" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
    await waitFor(() =>
      expect(api.updateCustomer).toHaveBeenCalledWith(
        "c-1",
        0,
        expect.objectContaining({ name: "Minh Phát mới", code: "KH00001" }),
      ),
    );
  });

  it("thiếu ô bắt buộc thì báo dưới ô, không gọi API", async () => {
    setup();
    const dialog = await openCreate();
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }));
    expect(
      await within(dialog).findByText("Nhập tên khách hàng."),
    ).toBeInTheDocument();
    expect(within(dialog).getByText("Chọn loại khách hàng.")).toBeVisible();
    expect(api.createCustomer).not.toHaveBeenCalled();
  });

  it("lỗi máy chủ nằm ở đúng ô, không bắn thêm toast", async () => {
    const toastError = vi.spyOn(toast, "error");
    vi.mocked(api.createCustomer).mockRejectedValue(
      new ApiEnvelopeError({
        status: "error",
        message: "Dữ liệu không hợp lệ.",
        errors: { code: ["Mã khách hàng này đã có."] },
      }),
    );
    setup();
    const dialog = await openCreate();
    fireEvent.change(within(dialog).getByLabelText(/^Tên khách hàng/), {
      target: { value: "Khách trùng" },
    });
    chooseType(dialog);
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }));
    expect(
      await within(dialog).findByText("Mã khách hàng này đã có."),
    ).toBeInTheDocument();
    expect(toastError).not.toHaveBeenCalled();
    toastError.mockRestore();
  });

  it("lấy khách từ MISA thì điền form, khoá mã và gửi kèm liên kết", async () => {
    vi.mocked(api.createCustomer).mockResolvedValue({
      ...customer,
      code: "KH00500",
    });
    setup();
    const dialog = await openCreate();
    fireEvent.click(
      await within(dialog).findByRole("button", { name: "Lấy từ MISA" }),
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Chọn KH00500" }),
    );
    await waitFor(() =>
      expect(within(dialog).getByDisplayValue("KH00500")).toHaveAttribute(
        "readonly",
      ),
    );
    chooseType(dialog);
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }));
    await waitFor(() =>
      expect(api.createCustomer).toHaveBeenCalledWith(
        expect.objectContaining({
          code: "KH00500",
          name: "Công ty Đông Á",
          misa_links: [{ connection: "HN", amis_id: "p-1" }],
        }),
      ),
    );
    // Lưu xong thì danh sách tìm đúng mã vừa thêm.
    await waitFor(() =>
      expect(api.listCustomers).toHaveBeenLastCalledWith(
        expect.objectContaining({ keyword: "KH00500" }),
        expect.anything(),
      ),
    );
  });

  it("chỉ có quyền xem thì không thấy nút thêm, sửa, đồng bộ", async () => {
    setup(["agency.view"]);
    expect(await screen.findByText("Công ty Minh Phát")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Thêm|Sửa|Đồng bộ/ }),
    ).toBeNull();
    fireEvent.click(screen.getByText("Công ty Minh Phát"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
