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
  kind: "ORGANIZATION",
  is_vendor: true,
  tax_code: "0109000012",
  contact_name: "Lê Hoa",
  phone: "0912345678",
  landline: null,
  address: null,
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

function setup(
  permissions = ["agency.view", "agency.manage"],
  path = "/master-data/agencies",
) {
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
const unlinked = (over: Partial<api.UnlinkedPartner>) =>
  ({
    ...partner,
    sources: [
      { connection: "HN", amis_id: "p-1", code: "KH00500", name: partner.name },
    ],
    invalid: [],
    ...over,
  }) as api.UnlinkedPartner;
const pageOf = (rows: api.UnlinkedPartner[], total = rows.length) => ({
  rows,
  page: 1,
  perPage: 10,
  total,
  lastPage: Math.max(1, Math.ceil(total / 10)),
});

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
    vi.mocked(api.listUnlinkedPartners).mockResolvedValue(pageOf([], 7));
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

  it("nút Chưa đồng bộ hiện số khách đang chờ và mở danh sách khách MISA", async () => {
    setup();
    const open = await screen.findByRole("button", {
      name: /Chưa đồng bộ\s*7/,
    });
    vi.mocked(api.listUnlinkedPartners).mockResolvedValue(
      pageOf([unlinked({})]),
    );
    fireEvent.click(open);
    expect(
      await screen.findByRole("heading", {
        name: "Khách hàng MISA chưa đồng bộ",
      }),
    ).toBeVisible();
    expect(await screen.findByText("Công ty Đông Á")).toBeVisible();
    fireEvent.click(
      screen.getByRole("button", { name: "Danh sách khách hàng" }),
    );
    expect(await screen.findByText("Công ty Minh Phát")).toBeVisible();
  });
});

describe("danh sách khách MISA chưa đồng bộ", () => {
  const PATH = "/master-data/agencies?view=misa";
  const twin = unlinked({
    amis_id: "p-3",
    code: "KH00001",
    name: "Khách trùng mã",
    customer: { id: "c-1", code: "KH00001", name: row.name, linked: false },
    sources: [
      { connection: "HN", amis_id: "p-3", code: "KH00001", name: "Trùng" },
    ],
  });
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.getCustomerMisaStatus).mockResolvedValue({
      connections: [
        { key: "HN", name: "MISA", last_success_at: null, last_failed: false },
        { key: "HCM", name: "MISA", last_success_at: null, last_failed: false },
      ],
    });
    vi.mocked(api.getCustomerFormOptions).mockResolvedValue({
      next_code: "KH00009",
      groups: [],
      payment_terms: [],
      sales_users: [],
      receivable_accounts: [{ number: "131", name: "Phải thu" }],
      payable_accounts: [{ number: "331", name: "Phải trả" }],
    });
    vi.mocked(api.listUnlinkedPartners).mockResolvedValue(
      pageOf([twin, unlinked({ invalid: ["phone"] })]),
    );
  });
  const pickAndOpen = async () => {
    fireEvent.click(await screen.findByLabelText("Chọn KH00500"));
    fireEvent.click(screen.getByRole("button", { name: "Thêm vào WMS (1)" }));
    return screen.getByRole("dialog");
  };

  it("khách trùng mã trên WMS không chọn được, chỉ liên kết và giữ liên kết kết nối khác", async () => {
    vi.mocked(api.getCustomer).mockResolvedValue({
      ...customer,
      misa: [
        {
          connection: "HCM",
          state: "LINKED",
          amis_id: "q-9",
          amis_code: "KH00001",
          amis_name: null,
          amis_inactive: false,
        },
      ],
    });
    vi.mocked(api.saveCustomerLinks).mockResolvedValue(customer);
    setup(undefined, PATH);
    expect(await screen.findByLabelText("Chọn KH00001")).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Liên kết KH00001" }));
    const dialog = screen.getByRole("dialog");
    await within(dialog).findByText("0109000012");
    fireEvent.click(within(dialog).getByRole("button", { name: "Liên kết" }));
    await waitFor(() =>
      expect(api.saveCustomerLinks).toHaveBeenCalledWith(
        expect.objectContaining({ id: "c-1", version: 0 }),
        [
          { connection: "HCM", amis_id: "q-9" },
          { connection: "HN", amis_id: "p-3" },
        ],
      ),
    );
  });

  it("thêm hàng loạt: báo ô sai định dạng trước, xong thì hiện khách chưa thêm được", async () => {
    vi.mocked(api.importMisaPartners).mockResolvedValue({
      results: [
        {
          code: "KH00500",
          name: "Công ty Đông Á",
          customer_id: null,
          invalid: [],
          error: "Đã có khách mã này trên WMS.",
        },
      ],
    });
    setup(undefined, PATH);
    const dialog = await pickAndOpen();
    expect(within(dialog).getByText(/: số điện thoại/)).toBeVisible();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Thêm 1 khách" }),
    );
    expect(await screen.findByText("1 khách chưa thêm được")).toBeVisible();
    expect(screen.getByText("Đã có khách mã này trên WMS.")).toBeVisible();
    expect(api.importMisaPartners).toHaveBeenCalledWith(["KH00500"]);
  });

  it("mất kết nối giữa chừng thì báo bị dừng và giữ khách đang chọn", async () => {
    vi.mocked(api.importMisaPartners).mockRejectedValue(new Error("mạng"));
    setup(undefined, PATH);
    const dialog = await pickAndOpen();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Thêm 1 khách" }),
    );
    expect(await screen.findByText(/Bị dừng giữa chừng/)).toBeVisible();
    expect(screen.getByText("Đã chọn 1")).toBeInTheDocument();
  });

  it("chọn tất cả các trang lấy đủ khách theo bộ lọc", async () => {
    vi.mocked(api.listUnlinkedPartners).mockResolvedValue(
      pageOf([unlinked({})], 25),
    );
    vi.mocked(api.listUnlinkedPicks).mockResolvedValue(
      Array.from({ length: 25 }, (_, index) => ({
        code: `KH${index}`,
        name: "Khách",
        inactive: false,
        invalid: [],
      })).concat({ code: "KH00500", name: "A", inactive: false, invalid: [] }),
    );
    setup(undefined, PATH);
    await screen.findByText("Công ty Đông Á");
    fireEvent.click(screen.getByLabelText("Chọn mọi khách trên trang"));
    fireEvent.click(
      screen.getByRole("button", { name: "Chọn tất cả các trang" }),
    );
    expect(await screen.findByText("Đã chọn 26")).toBeVisible();
    expect(api.listUnlinkedPicks).toHaveBeenCalledWith(
      expect.objectContaining({ status: "ACTIVE" }),
    );
  });

  it("Thêm ở một dòng mở form đã điền, lưu kèm liên kết mọi kết nối cùng mã", async () => {
    vi.mocked(api.listUnlinkedPartners).mockResolvedValue(
      pageOf([
        unlinked({
          inactive: true,
          sources: [
            { connection: "HN", amis_id: "p-1", code: "KH00500", name: "A" },
            { connection: "HCM", amis_id: "q-1", code: "kh00500", name: "B" },
          ],
        }),
      ]),
    );
    vi.mocked(api.createCustomer).mockResolvedValue(customer);
    setup(undefined, PATH);
    fireEvent.click(
      await screen.findByRole("button", { name: "Thêm KH00500" }),
    );
    const dialog = screen.getByRole("dialog");
    await within(dialog).findByDisplayValue("Công ty Đông Á");
    expect(
      within(dialog).queryByRole("button", { name: "Lưu và thêm" }),
    ).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }));
    await waitFor(() =>
      expect(api.createCustomer).toHaveBeenCalledWith(
        expect.objectContaining({
          code: "KH00500",
          status: "INACTIVE",
          misa_links: [
            { connection: "HN", amis_id: "p-1" },
            { connection: "HCM", amis_id: "q-1" },
          ],
        }),
      ),
    );
  });

  it("chỉ có quyền xem thì không vào được danh sách này", async () => {
    vi.mocked(api.listCustomers).mockResolvedValue({
      rows: [row],
      page: 1,
      perPage: 10,
      total: 1,
      lastPage: 1,
    });
    setup(["agency.view"], PATH);
    expect(await screen.findByText("Công ty Minh Phát")).toBeVisible();
    expect(api.listUnlinkedPartners).not.toHaveBeenCalled();
  });
});
