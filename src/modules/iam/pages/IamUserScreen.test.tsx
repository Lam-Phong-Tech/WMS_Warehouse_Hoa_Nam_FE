import {
  fireEvent,
  render,
  screen,
  within,
  waitFor,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { IamUserScreen } from "@/modules/iam/pages/IamUserScreen";
import { useAuthStore } from "@/shared/store/auth.store";

vi.unmock("antd");

const { mutation, updateSpy, createSpy, usersSpy } = vi.hoisted(() => ({
  usersSpy: vi.fn(),
  updateSpy: vi.fn().mockResolvedValue({}),
  createSpy: vi.fn().mockResolvedValue({}),
  mutation: () => ({
    isPending: false,
    mutateAsync: vi.fn().mockResolvedValue({}),
  }),
}));

vi.mock("@/modules/iam/hooks/use-iam", () => ({
  useIamUsers: (params: { page: number }) => ({
    ...(usersSpy(params) as object | undefined),
    data:
      params.page > 1
        ? undefined
        : {
            data: [
              {
                user_id: "user-1",
                display_name: "Nguyễn Văn Kho",
                username: "nvkho01",
                phone: "0901234567",
                email: "nvkho01@gmail.com",
                department_id: "dept-1",
                status: "ACTIVE",
                version: 2,
                last_login_at: "2026-08-10T08:14:00+07:00",
                roles: [
                  {
                    role_id: "role-warehouse",
                    role_code: "WAREHOUSE_STAFF",
                    role_name: "Nhân viên kho",
                    scope_type: "WAREHOUSE",
                    status: "ACTIVE",
                    pivot: {
                      scope_ref: null,
                      effective_from: "2026-01-01",
                      effective_to: "2035-12-31",
                    },
                  },
                  {
                    role_id: "role-report",
                    role_code: "REPORT_VIEWER",
                    role_name: "Theo dõi báo cáo",
                    scope_type: "FUNCTION",
                    status: "ACTIVE",
                    pivot: { scope_ref: null },
                  },
                ],
              },
            ],
            meta: { current_page: 1, per_page: 10, total: 25, last_page: 3 },
          },
    isLoading: params.page > 1,
    error: null,
    refetch: vi.fn(),
  }),
  useIamRoles: () => ({
    data: [
      {
        role_id: "role-warehouse",
        role_code: "WAREHOUSE_STAFF",
        role_name: "Nhân viên kho",
        scope_type: "WAREHOUSE",
        status: "ACTIVE",
      },
    ],
    isLoading: false,
    error: null,
  }),
  // BR-IAM-08: IAM-02 chọn phạm vi dữ liệu theo kho.
  useIamScopeWarehouses: () => ({
    data: [{ id: "wh-1", code: "KHO-TONG-HN", name: "Kho tổng Hoa Nam" }],
    isLoading: false,
    error: null,
  }),
  // REQ-011: dropdown Phòng ban (lọc + gán) trên màn User.
  useIamDepartments: () => ({
    data: [
      {
        department_id: "dept-1",
        department_code: "KHO",
        department_name: "Phòng Kho vận",
        status: "ACTIVE",
      },
    ],
    isLoading: false,
    error: null,
  }),
  useCreateIamUser: () => ({ isPending: false, mutateAsync: createSpy }),
  useUpdateIamUser: () => ({ isPending: false, mutateAsync: updateSpy }),
  // Quyền cấp riêng theo tài khoản (yêu cầu #2/#4) — không dùng trong các test
  // hiện có nên trả dữ liệu rỗng/no-op là đủ.
  useIamPermissions: () => ({
    data: [],
    isLoading: false,
    error: null,
  }),
  useIamUserPermissionOverrides: () => ({
    data: [
      {
        user_permission_id: "override-1",
        permission_id: "permission-report",
        permission_key: "report.export",
        permission_name: "Xuất báo cáo",
      },
    ],
    isLoading: false,
    error: null,
  }),
  useGrantIamUserPermission: mutation,
  useRevokeIamUserPermission: mutation,
}));

describe("IamUserScreen", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ isSuperAdmin: true, permissionCodes: [] });
  });

  it("renders backend users and opens create inside IAM-01", () => {
    render(<IamUserScreen />);
    const row = screen.getByText("Nguyễn Văn Kho").closest("tr");
    expect(row).not.toBeNull();
    expect(
      within(row as HTMLTableRowElement).getByText("Nhân viên kho"),
    ).toBeInTheDocument();

    // Nút dùng icon PlusOutlined + label (redesign "thêm icon full cho các hành động").
    fireEvent.click(screen.getByRole("button", { name: /Thêm nhân viên/ }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeInTheDocument();
    expect(dialog.querySelector("#iam-email")).toBeRequired();
    expect(dialog.querySelector("#iam-username")).toBeNull();
  });

  it("opens the user detail from anywhere on a row", async () => {
    render(<IamUserScreen />);
    fireEvent.click(screen.getByText("Nguyễn Văn Kho"));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("opens edit with server data and optimistic-lock version", async () => {
    render(<IamUserScreen />);
    fireEvent.click(screen.getByText("Nguyễn Văn Kho"));

    fireEvent.click(
      await within(screen.getByRole("dialog")).findByRole("button", {
        name: "Sửa",
      }),
    );
    const dialog = screen.getByRole("dialog");
    expect(await within(dialog).findByLabelText("Họ và tên *")).toHaveValue(
      "Nguyễn Văn Kho",
    );
    expect(dialog.querySelector("#iam-email")).toHaveValue("nvkho01@gmail.com");
  });

  it("nút Sửa trên dòng mở thẳng biểu mẫu sửa", () => {
    render(<IamUserScreen />);
    fireEvent.click(screen.getByRole("button", { name: "Sửa Nguyễn Văn Kho" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Sửa nhân viên")).toBeInTheDocument();
    expect(dialog.querySelector("#iam-email")).toHaveValue("nvkho01@gmail.com");
  });

  it("người chỉ được xem thấy nút Xem, không thấy nút thêm và sửa", () => {
    useAuthStore.setState({
      isSuperAdmin: false,
      permissionCodes: ["iam.user.view"],
    });
    render(<IamUserScreen />);
    expect(screen.queryByRole("button", { name: /^Sửa/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Thêm nhân viên/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Xem Nguyễn Văn Kho" }));
    expect(
      screen.getByRole("dialog", {
        name: "Chi tiết nhân viên: Nguyễn Văn Kho",
      }),
    ).toBeInTheDocument();
  });

  it("hiện phòng ban, email và thời hạn vai trò đúng cột", () => {
    render(<IamUserScreen />);
    const row = screen.getByText("Nguyễn Văn Kho").closest("tr")!;
    expect(
      screen.getAllByRole("columnheader").map((cell) => cell.textContent),
    ).toEqual([
      "#",
      "Nhân viên",
      "Phòng ban",
      "Vai trò",
      "Phạm vi",
      "Đăng nhập cuối",
      "Trạng thái",
      "Chức năng",
    ]);
    expect(within(row).getByText("nvkho01@gmail.com")).toBeInTheDocument();
    expect(within(row).getByText("Phòng Kho vận")).toBeInTheDocument();
    expect(
      within(row).getByText("+1 vai trò · đến 31-12-2035"),
    ).toBeInTheDocument();
  });

  it("sang trang 2 không bị nhảy về trang 1 khi dữ liệu còn đang tải", () => {
    render(<IamUserScreen />);
    fireEvent.click(screen.getByText("2", { selector: "button" }));
    expect(usersSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 2 }),
    );
  });

  it("converts legacy IAM-02 into the IAM-01 create modal", () => {
    render(<IamUserScreen openCreateOnMount />);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Nguyễn Văn Kho")).toBeInTheDocument();
  });
  it("keeps page size in the footer and clears active filters", () => {
    render(<IamUserScreen />);
    expect(
      screen.getByRole("navigation", { name: /Phân trang/ }),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Tìm nhân viên" }), {
      target: { value: "Kho" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Xóa lọc" }));
    expect(screen.getByRole("textbox", { name: "Tìm nhân viên" })).toHaveValue(
      "",
    );
  });

  it("saves a reviewed profile update with the original optimistic version", async () => {
    render(<IamUserScreen />);
    fireEvent.click(screen.getByText("Nguyễn Văn Kho"));
    fireEvent.click(
      await within(screen.getByRole("dialog")).findByRole("button", {
        name: "Sửa",
      }),
    );
    const dialog = screen.getByRole("dialog");
    fireEvent.change(await within(dialog).findByLabelText("Họ và tên *"), {
      target: { value: "Tên mới" },
    });
    fireEvent.change(dialog.querySelector("#iam-reason")!, {
      target: { value: "Cập nhật thông tin liên hệ" },
    });
    fireEvent.submit(dialog.querySelector("form")!);
    await waitFor(() =>
      expect(updateSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: "user-1",
          payload: expect.objectContaining({
            version: 2,
            display_name: "Tên mới",
          }),
          assignment: expect.objectContaining({ role_id: "role-warehouse" }),
        }),
      ),
    );
  });

  it("thêm nhân viên: không chọn sẵn vai trò, báo lỗi dưới ô và đưa con trỏ tới ô lỗi đầu tiên", async () => {
    render(<IamUserScreen />);
    fireEvent.click(screen.getByRole("button", { name: /Thêm nhân viên/ }));
    const dialog = screen.getByRole("dialog");
    const role = within(dialog).getByRole("combobox", {
      name: /Vai trò chính/,
    });
    expect(role).toHaveValue("");
    fireEvent.submit(dialog.querySelector("form")!);
    const name = within(dialog).getByLabelText("Họ và tên *");
    expect(name).toHaveAttribute("aria-invalid", "true");
    await waitFor(() => expect(name).toHaveFocus());
    expect(role).toHaveAccessibleDescription("Vui lòng chọn vai trò.");
    expect(createSpy).not.toHaveBeenCalled();
  });
  it("hiện và ẩn mật khẩu tạm ngay trên ô", () => {
    render(<IamUserScreen />);
    fireEvent.click(screen.getByRole("button", { name: /Thêm nhân viên/ }));
    const dialog = screen.getByRole("dialog");
    const password = within(dialog).getByLabelText("Mật khẩu tạm *");
    expect(password).toHaveAttribute("type", "password");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Hiện mật khẩu" }),
    );
    expect(password).toHaveAttribute("type", "text");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Ẩn mật khẩu" }),
    );
    expect(password).toHaveAttribute("type", "password");
  });
  it("chi tiết nhân viên: vai trò chính, vai trò kiêm nhiệm và thời hạn trong một bảng", async () => {
    render(<IamUserScreen />);
    fireEvent.click(screen.getByText("Nguyễn Văn Kho"));
    const dialog = screen.getByRole("dialog");
    const main = (await within(dialog).findByText("Nhân viên kho")).closest(
      "tr",
    )!;
    expect(within(main).getByText("Vai trò chính")).toBeInTheDocument();
    expect(
      within(main).getByText("01-01-2026 → 31-12-2035"),
    ).toBeInTheDocument();
    const extra = within(dialog).getByText("Theo dõi báo cáo").closest("tr")!;
    expect(within(extra).getByText("Kiêm nhiệm")).toBeInTheDocument();
    expect(within(dialog).getByText("Phòng Kho vận")).toBeInTheDocument();
  });

  it("tách quyền cấp riêng lên đầu và cho thu hồi ngay tại dòng", async () => {
    render(<IamUserScreen />);
    fireEvent.click(screen.getByText("Nguyễn Văn Kho"));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(
      await within(dialog).findByRole("tab", { name: "Quyền hiệu lực (1)" }),
    );
    expect(
      await within(dialog).findByText("Quyền cấp riêng"),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("Xuất dữ liệu báo cáo"),
    ).toBeInTheDocument();
    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "Thu hồi Xuất dữ liệu báo cáo",
      }),
    );
    expect(
      await screen.findByRole("dialog", { name: "Thu hồi quyền cấp riêng" }),
    ).toBeInTheDocument();
  });
});
