import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { toast } from "sonner";
import { renderWithProviders } from "@/test/test-utils";
import { cleanupTestState } from "@/test/setup";
import { useAuthStore } from "@/shared/store/auth.store";
import { createMockAxiosError } from "@/shared/api/api-error";

vi.mock("../hooks/use-iam", () => ({
  useIamRoles: vi.fn(),
  useIamPermissions: vi.fn(),
  useAllIamUsers: vi.fn(),
  useCreateIamRole: vi.fn(),
  useUpdateIamRole: vi.fn(),
  useDeleteIamRole: vi.fn(),
  useSyncIamRolePermissions: vi.fn(),
  useChangeIamUserRoles: vi.fn(),
}));
vi.mock("../services/iam.service", () => ({ getIamRole: vi.fn() }));
vi.mock("@/shared/components/permission", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/shared/components/permission")>();
  return {
    ...actual,
    useCan: (code: string) => {
      const state = useAuthStore.getState();
      return state.isSuperAdmin || state.permissionCodes.includes(code);
    },
  };
});
vi.mock("@/modules/audit-logs/services/audit-logs.service", () => ({
  auditLogService: { getAuditLogs: vi.fn() },
}));

import {
  useAllIamUsers,
  useChangeIamUserRoles,
  useCreateIamRole,
  useDeleteIamRole,
  useIamPermissions,
  useIamRoles,
  useSyncIamRolePermissions,
  useUpdateIamRole,
  type IamUserRoleChange,
} from "../hooks/use-iam";
import { getIamRole } from "../services/iam.service";
import { auditLogService } from "@/modules/audit-logs/services/audit-logs.service";
import type { IamPermission, IamRole, IamUser } from "../types/iam.types";
import { IamRolePermissionScreen } from "./IamRolePermissionScreen";

const permission = (
  id: string,
  key: string,
  name: string,
  extra: Partial<IamPermission> = {},
): IamPermission => ({
  permission_id: id,
  permission_key: key,
  permission_name: name,
  status: "ACTIVE",
  ...extra,
});
const VIEW = permission("p-view", "inbound.view", "Xem phiếu nhập");
const CREATE = permission("p-create", "inbound.create", "Tạo phiếu nhập");
/** Người thao tác không giữ quyền này nên không được cấp hay thu hồi. */
const POST = permission("p-post", "inbound.post", "Ghi sổ");
const LOCKED = permission("p-locked", "report.export", "Xuất");
const RETIRED = permission("p-retired", "legacy.manage", "Quyền cũ", {
  is_enforced: false,
});

const role = (id: string, code: string, name: string, extra = {}): IamRole => ({
  role_id: id,
  role_code: code,
  role_name: name,
  scope_type: "FUNCTION",
  status: "ACTIVE",
  permissions: [],
  ...extra,
});
const MANAGER = role("role-manager", "WAREHOUSE_MANAGER", "Quản lý kho", {
  permissions: [VIEW, LOCKED, RETIRED],
});
const KEEPER = role("role-keeper", "KEEPER", "Nhân viên kho", {
  permissions: [CREATE, POST],
});
const EMPTY = role("role-empty", "OLD_ROLE", "Vai trò cũ", {
  status: "INACTIVE",
});
const SYSTEM = role("role-system", "SUPER_ADMIN", "Quản trị hệ thống", {
  scope_type: "SYSTEM",
});

const user = (id: string, name: string, roles: IamRole[]): IamUser => ({
  user_id: id,
  username: id,
  display_name: name,
  email: `${id}@example.test`,
  status: "ACTIVE",
  version: 1,
  roles,
});
const ME = user("user-me", "Người thao tác", [MANAGER, KEEPER]);
const LONE = user("user-lone", "Nguyễn Thủ Kho", [MANAGER]);
const BOTH = user("user-both", "Lê Kiêm Nhiệm", [MANAGER, KEEPER]);
const OUTSIDE = user("user-outside", "Phạm Bên Ngoài", [KEEPER]);
const ROOT = user("user-root", "Trần Quản Trị", [SYSTEM]);

const sync = vi.fn();
const create = vi.fn();
const update = vi.fn();
const remove = vi.fn();
const changeRoles = vi.fn();
const refetch = vi.fn();
const query = (data: unknown, extra = {}) =>
  ({
    data,
    isPending: data === undefined,
    isFetching: false,
    isError: false,
    refetch,
    ...extra,
  }) as never;
const mutation = (mutateAsync: unknown) =>
  ({ mutateAsync, mutate: mutateAsync, isPending: false }) as never;
const mockRoles = (roles: IamRole[]) =>
  vi.mocked(useIamRoles).mockReturnValue(query(roles));

const openRole = async (name: string, tab?: string | RegExp) => {
  fireEvent.click(await screen.findByRole("button", { name: `Sửa ${name}` }));
  if (tab) fireEvent.click(await screen.findByRole("tab", { name: tab }));
};
const reasonBox = (dialog: HTMLElement) =>
  within(dialog).findByRole("textbox", { name: /Lý do/ });
const box = (name: string) => screen.getByRole("checkbox", { name });

describe("IamRolePermissionScreen", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      isSuperAdmin: false,
      profile: { user_id: ME.user_id } as never,
      permissionCodes: [
        "iam.role.view",
        "iam.role.manage",
        "iam.permission.view",
        "iam.user.manage",
        "inbound.view",
        "inbound.create",
      ],
    });
    mockRoles([EMPTY, KEEPER, MANAGER, SYSTEM]);
    vi.mocked(useIamPermissions).mockReturnValue(
      query([VIEW, CREATE, POST, LOCKED, RETIRED]),
    );
    vi.mocked(useAllIamUsers).mockReturnValue(
      query([ME, LONE, BOTH, OUTSIDE, ROOT]),
    );
    sync.mockReset().mockResolvedValue(MANAGER);
    create.mockReset().mockResolvedValue({
      role: role("role-new", "DONG_GOI", "Đóng gói"),
    });
    update.mockReset().mockResolvedValue(MANAGER);
    remove.mockReset();
    changeRoles.mockReset().mockResolvedValue(new Map());
    refetch.mockReset().mockResolvedValue({});
    vi.mocked(useSyncIamRolePermissions).mockReturnValue(mutation(sync));
    vi.mocked(useCreateIamRole).mockReturnValue(mutation(create));
    vi.mocked(useUpdateIamRole).mockReturnValue(mutation(update));
    vi.mocked(useDeleteIamRole).mockReturnValue(mutation(remove));
    vi.mocked(useChangeIamUserRoles).mockReturnValue(mutation(changeRoles));
    vi.mocked(getIamRole).mockResolvedValue(MANAGER);
  });
  afterEach(() => cleanupTestState());

  describe("danh sách", () => {
    it("hiện số quyền, số nhân viên và chỉ cho xem vai trò hệ thống", async () => {
      renderWithProviders(
        <IamRolePermissionScreen navigation={<nav aria-label="Mục">x</nav>} />,
      );
      expect(
        screen.getByRole("heading", { level: 1, name: "Vai trò & quyền" }),
      ).toBeInTheDocument();
      expect(screen.getByRole("navigation", { name: "Mục" })).toBeVisible();
      const manager = screen.getByText("WAREHOUSE_MANAGER").closest("tr")!;
      // Quyền đã bỏ không được tính vào số quyền.
      expect(within(manager).getByText("2/4")).toBeInTheDocument();
      expect(within(manager).getAllByRole("cell")[4]).toHaveTextContent("3");
      const system = screen.getByText("SUPER_ADMIN").closest("tr")!;
      expect(within(system).getByText("4/4")).toBeInTheDocument();
      expect(
        within(system).getByRole("button", { name: "Xem Quản trị hệ thống" }),
      ).toBeInTheDocument();
      expect(within(system).getAllByRole("button")).toHaveLength(1);
    });

    it("tìm không dấu và lọc theo trạng thái", () => {
      renderWithProviders(<IamRolePermissionScreen />);
      const search = screen.getByRole("textbox", { name: "Tìm vai trò" });
      fireEvent.change(search, { target: { value: "quan ly" } });
      expect(screen.getByText("Quản lý kho")).toBeInTheDocument();
      expect(screen.queryByText("Nhân viên kho")).not.toBeInTheDocument();
      fireEvent.change(search, { target: { value: "" } });
      fireEvent.click(screen.getByRole("button", { name: "Ngừng sử dụng" }));
      expect(screen.getByText("Vai trò cũ")).toBeInTheDocument();
      expect(screen.queryByText("Quản lý kho")).not.toBeInTheDocument();
    });

    it("chỉ cho xóa vai trò không còn ai giữ", async () => {
      renderWithProviders(<IamRolePermissionScreen />);
      fireEvent.click(
        screen.getByRole("button", { name: "Thao tác khác: Quản lý kho" }),
      );
      expect(
        await screen.findByRole("menuitem", { name: "Xóa vai trò" }),
      ).toHaveAttribute("aria-disabled", "true");
      fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
      await waitFor(() =>
        expect(screen.queryByRole("menu")).not.toBeInTheDocument(),
      );
      fireEvent.click(
        screen.getByRole("button", { name: "Thao tác khác: Vai trò cũ" }),
      );
      fireEvent.click(
        await screen.findByRole("menuitem", { name: "Xóa vai trò" }),
      );
      const dialog = await screen.findByRole("dialog", {
        name: "Xóa vai trò?",
      });
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Xóa vai trò" }),
      );
      await waitFor(() =>
        expect(remove).toHaveBeenCalledWith("role-empty", expect.anything()),
      );
    });

    it("hỏi lại trước khi ngừng sử dụng", async () => {
      renderWithProviders(<IamRolePermissionScreen />);
      fireEvent.click(
        screen.getByRole("button", { name: "Thao tác khác: Quản lý kho" }),
      );
      fireEvent.click(
        await screen.findByRole("menuitem", { name: "Ngừng sử dụng" }),
      );
      const dialog = await screen.findByRole("dialog", {
        name: "Ngừng sử dụng vai trò?",
      });
      expect(within(dialog).getByText(/3 nhân viên giữ/)).toBeInTheDocument();
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Ngừng sử dụng" }),
      );
      await waitFor(() =>
        expect(update).toHaveBeenCalledWith({
          roleId: "role-manager",
          payload: { status: "INACTIVE" },
        }),
      );
    });
  });

  describe("quyền", () => {
    it("khóa quyền ngoài phạm vi, ẩn quyền đã bỏ và chọn cả nhóm không đụng quyền khóa", async () => {
      renderWithProviders(<IamRolePermissionScreen />);
      await openRole("Quản lý kho");
      expect(box("Hoàn tất nhập kho")).toBeDisabled();
      expect(box("Xuất dữ liệu báo cáo")).toBeDisabled();
      expect(screen.queryByText("Quyền cũ")).not.toBeInTheDocument();
      const group = box("Chọn tất cả quyền nhóm Nhập kho");
      fireEvent.click(group);
      expect(box("Tạo phiếu nhập")).toBeChecked();
      expect(box("Hoàn tất nhập kho")).not.toBeChecked();
      expect(screen.getByText("1 thay đổi chưa lưu")).toBeInTheDocument();
      expect(
        screen.getByText("Thêm 1, bỏ 0 · ảnh hưởng 3 nhân viên"),
      ).toBeInTheDocument();
      fireEvent.click(group);
      expect(box("Tạo phiếu nhập")).not.toBeChecked();
      expect(box("Xem phiếu nhập")).not.toBeChecked();
      fireEvent.click(screen.getByRole("button", { name: "Hủy thay đổi" }));
      expect(box("Xem phiếu nhập")).toBeChecked();
      expect(screen.queryByText(/thay đổi chưa lưu/)).not.toBeInTheDocument();
    });

    it("lọc quyền đang có nhưng giữ lại dòng vừa bỏ chọn", async () => {
      renderWithProviders(<IamRolePermissionScreen />);
      await openRole("Quản lý kho");
      fireEvent.click(screen.getByRole("button", { name: "Đang có (2)" }));
      expect(
        screen.queryByRole("checkbox", { name: "Tạo phiếu nhập" }),
      ).not.toBeInTheDocument();
      fireEvent.click(box("Xem phiếu nhập"));
      expect(box("Xem phiếu nhập")).not.toBeChecked();
      expect(screen.getByText("Bỏ")).toBeInTheDocument();
    });

    it("bắt buộc lý do và gửi đủ quyền cũ, kể cả quyền đã bỏ", async () => {
      renderWithProviders(<IamRolePermissionScreen />);
      await openRole("Quản lý kho");
      fireEvent.click(box("Tạo phiếu nhập"));
      fireEvent.click(screen.getByRole("button", { name: "Xem lại & lưu" }));
      const dialog = await screen.findByRole("dialog", {
        name: "Xem lại thay đổi quyền",
      });
      const reason = await reasonBox(dialog);
      expect(within(dialog).getByText("Tạo phiếu nhập")).toBeInTheDocument();
      const save = within(dialog).getByRole("button", { name: "Lưu quyền" });
      fireEvent.click(save);
      expect(sync).not.toHaveBeenCalled();
      expect(
        within(dialog).getByText("Vui lòng nhập lý do (tối thiểu 5 ký tự)."),
      ).toBeInTheDocument();
      expect(reason).toHaveFocus();
      fireEvent.change(reason, { target: { value: "  Điều chuyển  " } });
      fireEvent.click(save);
      await waitFor(() =>
        expect(sync).toHaveBeenCalledWith({
          roleId: "role-manager",
          permissionIds: ["p-create", "p-locked", "p-retired", "p-view"],
          reason: "Điều chuyển",
        }),
      );
      await waitFor(() =>
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
      );
    });

    it("lấy quyền từ vai trò khác, bỏ qua quyền không được phép đổi", async () => {
      renderWithProviders(<IamRolePermissionScreen />);
      await openRole("Quản lý kho");
      fireEvent.click(
        screen.getByRole("button", { name: "Lấy quyền từ vai trò khác" }),
      );
      const dialog = await screen.findByRole("dialog", {
        name: "Lấy quyền từ vai trò khác",
      });
      expect(
        within(dialog).queryByRole("radio", { name: "Quản trị hệ thống" }),
      ).not.toBeInTheDocument();
      fireEvent.click(
        within(dialog).getByRole("radio", { name: "Nhân viên kho" }),
      );
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Lấy quyền này" }),
      );
      await waitFor(() =>
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
      );
      expect(box("Tạo phiếu nhập")).toBeChecked();
      expect(box("Xem phiếu nhập")).not.toBeChecked();
      expect(box("Hoàn tất nhập kho")).not.toBeChecked();
      expect(box("Xuất dữ liệu báo cáo")).toBeChecked();
      expect(sync).not.toHaveBeenCalled();
    });

    it("giữ bản đang sửa khi máy chủ báo xung đột rồi đối chiếu bản mới", async () => {
      sync.mockRejectedValue(
        createMockAxiosError({ status: 412, data: { message: "Đã đổi" } }),
      );
      renderWithProviders(<IamRolePermissionScreen />);
      await openRole("Quản lý kho");
      fireEvent.click(box("Tạo phiếu nhập"));
      fireEvent.click(screen.getByRole("button", { name: "Xem lại & lưu" }));
      const dialog = await screen.findByRole("dialog");
      fireEvent.change(await reasonBox(dialog), {
        target: { value: "Điều chuyển nhiệm vụ" },
      });
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Lưu quyền" }),
      );
      expect(
        await within(dialog).findByText(
          "Vai trò đã được cập nhật ở phiên khác",
        ),
      ).toBeInTheDocument();
      expect(await reasonBox(dialog)).toHaveValue("Điều chuyển nhiệm vụ");
      expect(
        within(dialog).getByRole("button", { name: "Lưu quyền" }),
      ).toBeDisabled();
      fireEvent.click(
        within(dialog).getByRole("button", {
          name: "Tải bản mới để đối chiếu",
        }),
      );
      expect(
        await within(dialog).findByText("Bản mới nhất: chưa có"),
      ).toBeInTheDocument();
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Dùng dữ liệu mới nhất" }),
      );
      await waitFor(() => expect(box("Tạo phiếu nhập")).not.toBeChecked());
      expect(sync).toHaveBeenCalledTimes(1);
    });

    it("không ghi đè khi quyền trên máy chủ đổi lúc đang sửa", async () => {
      const view = renderWithProviders(<IamRolePermissionScreen />);
      await openRole("Quản lý kho");
      fireEvent.click(box("Tạo phiếu nhập"));
      mockRoles([{ ...MANAGER, permissions: [VIEW, POST, LOCKED, RETIRED] }]);
      view.rerender(<IamRolePermissionScreen />);
      expect(box("Tạo phiếu nhập")).toBeChecked();
      expect(box("Tạo phiếu nhập")).toBeDisabled();
      expect(
        screen.getByText("Vai trò đã được cập nhật ở phiên khác"),
      ).toBeInTheDocument();
    });

    it("vai trò hệ thống chỉ xem ở mọi thẻ", async () => {
      useAuthStore.setState({ isSuperAdmin: true });
      const info = vi.spyOn(toast, "info");
      renderWithProviders(<IamRolePermissionScreen />);
      fireEvent.click(
        screen.getByRole("button", { name: "Xem Quản trị hệ thống" }),
      );
      await screen.findByRole("heading", { name: "Quản trị hệ thống" });
      expect(info).toHaveBeenCalledWith(
        "Vai trò hệ thống luôn có đủ quyền, không sửa được.",
        { id: "iam-role-system" },
      );
      expect(box("Tạo phiếu nhập")).toBeChecked();
      expect(box("Tạo phiếu nhập")).toBeDisabled();
      fireEvent.click(screen.getByRole("tab", { name: "Nhân viên (1)" }));
      await screen.findByText("Trần Quản Trị");
      expect(
        screen.queryByRole("button", { name: "Thêm nhân viên" }),
      ).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole("tab", { name: "Thông tin vai trò" }));
      expect(
        await screen.findByRole("textbox", { name: /Tên vai trò/ }),
      ).toBeDisabled();
      expect(
        screen.queryByRole("button", { name: "Lưu thông tin" }),
      ).not.toBeInTheDocument();
      expect(info).toHaveBeenCalledTimes(2);
      expect(info).toHaveBeenLastCalledWith(
        "Vai trò hệ thống không sửa và không xóa được.",
        { id: "iam-role-system-info" },
      );
      expect(
        screen.queryByText("Vai trò hệ thống không sửa và không xóa được."),
      ).not.toBeInTheDocument();
    });

    it("báo lỗi tải danh mục quyền và cho thử lại", async () => {
      vi.mocked(useIamPermissions).mockReturnValue(
        query(undefined, {
          isPending: false,
          isError: true,
          error: new Error("offline"),
        }),
      );
      renderWithProviders(<IamRolePermissionScreen />);
      await openRole("Quản lý kho");
      expect(
        await screen.findByText("Chưa tải được dữ liệu phân quyền"),
      ).toBeInTheDocument();
      expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
      expect(refetch).toHaveBeenCalled();
    });

    it("hỏi trước khi rời trang lúc còn thay đổi", async () => {
      renderWithProviders(<IamRolePermissionScreen />);
      await openRole("Quản lý kho");
      fireEvent.click(box("Tạo phiếu nhập"));
      fireEvent.click(
        screen.getByRole("button", { name: "Danh sách vai trò" }),
      );
      let dialog = await screen.findByRole("dialog", {
        name: "Bỏ thay đổi chưa lưu?",
      });
      fireEvent.click(within(dialog).getByRole("button", { name: "Ở lại" }));
      await waitFor(() =>
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
      );
      expect(box("Tạo phiếu nhập")).toBeChecked();
      fireEvent.click(
        screen.getByRole("button", { name: "Danh sách vai trò" }),
      );
      dialog = await screen.findByRole("dialog");
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Bỏ thay đổi" }),
      );
      expect(
        await screen.findByRole("heading", { name: "Vai trò & quyền" }),
      ).toBeInTheDocument();
    });
  });

  describe("nhân viên", () => {
    const assignment = (id: string) => ({
      role_id: id,
      scope_ref: "warehouse-1",
      effective_from: null,
      effective_to: null,
    });
    const submitted = () =>
      changeRoles.mock.calls[0][0] as {
        changes: IamUserRoleChange[];
        reason: string;
      };

    it("không cho tự gỡ mình và đánh dấu người chỉ có vai trò này", async () => {
      renderWithProviders(<IamRolePermissionScreen />);
      await openRole("Quản lý kho", "Nhân viên (3)");
      expect(
        await screen.findByRole("button", { name: "Gỡ Người thao tác" }),
      ).toBeDisabled();
      const lone = screen.getByText("Nguyễn Thủ Kho").closest("tr")!;
      expect(within(lone).getByText("Chỉ có vai trò này")).toBeInTheDocument();
      fireEvent.click(box("Chọn tất cả nhân viên"));
      expect(
        screen.getByRole("button", { name: "Gỡ khỏi vai trò (2)" }),
      ).toBeInTheDocument();
    });

    it("bắt chọn vai trò thay thế, giữ phạm vi và các vai trò còn lại khi gỡ", async () => {
      renderWithProviders(<IamRolePermissionScreen />);
      await openRole("Quản lý kho", "Nhân viên (3)");
      fireEvent.click(await screen.findByLabelText("Chọn tất cả nhân viên"));
      fireEvent.click(
        screen.getByRole("button", { name: "Gỡ khỏi vai trò (2)" }),
      );
      const dialog = await screen.findByRole("dialog", {
        name: "Gỡ khỏi vai trò Quản lý kho",
      });
      const confirm = within(dialog).getByRole("button", {
        name: "Gỡ khỏi vai trò",
      });
      fireEvent.click(confirm);
      expect(changeRoles).not.toHaveBeenCalled();
      expect(
        within(dialog).getByText("Chọn vai trò thay thế."),
      ).toBeInTheDocument();
      fireEvent.mouseDown(
        within(dialog).getByRole("combobox", {
          name: "Vai trò thay thế cho Nguyễn Thủ Kho",
        }),
      );
      // Vai trò ngừng sử dụng và vai trò hệ thống không dùng để thay thế.
      expect(
        (await screen.findAllByRole("option")).map((item) => item.textContent),
      ).toEqual(["Chọn vai trò thay thế", "Nhân viên kho"]);
      fireEvent.click(screen.getByRole("option", { name: "Nhân viên kho" }));
      fireEvent.change(await reasonBox(dialog), {
        target: { value: "Chuyển bộ phận" },
      });
      fireEvent.click(confirm);
      await waitFor(() => expect(changeRoles).toHaveBeenCalled());
      const { changes, reason } = submitted();
      expect(reason).toBe("Chuyển bộ phận");
      const byUser = new Map(changes.map((item) => [item.userId, item.change]));
      expect(byUser.get("user-lone")!([assignment("role-manager")])).toEqual([
        assignment("role-keeper"),
      ]);
      expect(
        byUser.get("user-both")!([
          assignment("role-manager"),
          assignment("role-keeper"),
        ]),
      ).toEqual([assignment("role-keeper")]);
      await waitFor(() =>
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
      );
    });

    it("thêm vào dạng kiêm nhiệm, không cho chọn người đã có và quản trị hệ thống", async () => {
      changeRoles.mockResolvedValueOnce(
        new Map([["user-outside", new Error("Máy chủ bận")]]),
      );
      renderWithProviders(<IamRolePermissionScreen />);
      await openRole("Quản lý kho", "Nhân viên (3)");
      fireEvent.click(
        await screen.findByRole("button", { name: "Thêm nhân viên" }),
      );
      const dialog = await screen.findByRole("dialog", {
        name: "Thêm nhân viên vào Quản lý kho",
      });
      expect(
        within(dialog)
          .getAllByRole("checkbox")
          .map((item) => item.getAttribute("aria-label")),
      ).toEqual(["Phạm Bên Ngoài"]);
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Thêm nhân viên" }),
      );
      expect(
        within(dialog).getByText("Chọn ít nhất một nhân viên."),
      ).toBeInTheDocument();
      fireEvent.click(within(dialog).getByRole("checkbox"));
      fireEvent.change(await reasonBox(dialog), {
        target: { value: "Kiêm nhiệm thêm" },
      });
      const submit = () =>
        fireEvent.click(
          within(dialog).getByRole("button", { name: "Thêm 1 nhân viên" }),
        );
      submit();
      // Lỗi của ai hiện tại dòng người đó, hộp thoại vẫn mở để thử lại.
      expect(await within(dialog).findByText("Máy chủ bận")).toBeVisible();
      const { change } = submitted().changes[0];
      expect(change([assignment("role-keeper")])).toEqual([
        assignment("role-keeper"),
        assignment("role-manager"),
      ]);
      const already = [assignment("role-manager")];
      expect(change(already)).toBe(already);
      submit();
      await waitFor(() =>
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
      );
    });

    it("ẩn thao tác khi không có quyền quản lý nhân viên", async () => {
      useAuthStore.setState({
        permissionCodes: ["iam.role.view", "iam.role.manage"],
      });
      renderWithProviders(<IamRolePermissionScreen />);
      await openRole("Quản lý kho", "Nhân viên (3)");
      await screen.findByText("Nguyễn Thủ Kho");
      expect(
        screen.queryByRole("button", { name: "Thêm nhân viên" }),
      ).not.toBeInTheDocument();
      expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    });
  });

  describe("thông tin và tạo mới", () => {
    it("lưu thông tin, báo mã trùng ngay dưới ô và khóa xóa khi còn nhân viên", async () => {
      renderWithProviders(<IamRolePermissionScreen />);
      await openRole("Quản lý kho", "Thông tin vai trò");
      const code = await screen.findByRole("textbox", { name: /Mã vai trò/ });
      const save = screen.getByRole("button", { name: "Lưu thông tin" });
      expect(save).toBeDisabled();
      expect(
        screen.getByRole("button", { name: "Xóa vai trò" }),
      ).toBeDisabled();
      fireEvent.change(code, { target: { value: "keeper" } });
      fireEvent.click(save);
      expect(screen.getByText("Mã vai trò đã có.")).toBeInTheDocument();
      expect(code).toHaveFocus();
      expect(update).not.toHaveBeenCalled();
      fireEvent.change(code, { target: { value: "quan_ly_kho" } });
      fireEvent.click(save);
      await waitFor(() =>
        expect(update).toHaveBeenCalledWith({
          roleId: "role-manager",
          payload: {
            role_code: "QUAN_LY_KHO",
            role_name: "Quản lý kho",
            scope_type: "FUNCTION",
            status: "ACTIVE",
          },
        }),
      );
    });

    it("tự tạo mã theo tên, gửi kèm quyền rồi mở thẻ Nhân viên", async () => {
      renderWithProviders(<IamRolePermissionScreen />);
      fireEvent.click(screen.getByRole("button", { name: "Tạo vai trò" }));
      const submit = await screen.findByRole("button", { name: "Tạo vai trò" });
      fireEvent.click(submit);
      expect(screen.getByText("Nhập tên vai trò")).toBeInTheDocument();
      const name = screen.getByRole("textbox", { name: /Tên vai trò/ });
      expect(name).toHaveFocus();
      fireEvent.change(name, { target: { value: "Đóng gói" } });
      expect(screen.getByRole("textbox", { name: /Mã vai trò/ })).toHaveValue(
        "DONG_GOI",
      );
      fireEvent.click(box("Xem phiếu nhập"));
      expect(screen.getByText("Đã chọn 1/4 quyền")).toBeInTheDocument();
      fireEvent.click(submit);
      await waitFor(() =>
        expect(create).toHaveBeenCalledWith({
          payload: {
            role_code: "DONG_GOI",
            role_name: "Đóng gói",
            scope_type: "FUNCTION",
            status: "ACTIVE",
          },
          permissionIds: ["p-view"],
          reason: "Cấp quyền khi tạo vai trò",
        }),
      );
      expect(
        await screen.findByRole("tab", { name: "Nhân viên (0)" }),
      ).toHaveAttribute("aria-selected", "true");
    });

    it("sao chép vai trò và giữ quyền đang chọn khi bước gán quyền lỗi", async () => {
      create.mockResolvedValue({
        role: role("role-new", "DONG_GOI", "Đóng gói"),
        permissionsError: new Error("offline"),
      });
      renderWithProviders(<IamRolePermissionScreen />);
      fireEvent.click(
        screen.getByRole("button", { name: "Thao tác khác: Nhân viên kho" }),
      );
      fireEvent.click(
        await screen.findByRole("menuitem", {
          name: "Sao chép thành vai trò mới",
        }),
      );
      expect(
        await screen.findByText(
          "Quyền được sao chép từ vai trò Nhân viên kho.",
        ),
      ).toBeInTheDocument();
      expect(box("Tạo phiếu nhập")).toBeChecked();
      expect(box("Hoàn tất nhập kho")).not.toBeChecked();
      fireEvent.change(screen.getByRole("textbox", { name: /Tên vai trò/ }), {
        target: { value: "Đóng gói" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Tạo vai trò" }));
      expect(
        await screen.findByText("1 thay đổi chưa lưu"),
      ).toBeInTheDocument();
      expect(box("Tạo phiếu nhập")).toBeChecked();
    });
  });

  describe("lịch sử", () => {
    it("không gọi nhật ký khi thiếu quyền xem", async () => {
      renderWithProviders(<IamRolePermissionScreen />);
      await openRole("Quản lý kho", "Lịch sử thay đổi");
      expect(
        await screen.findByText("Bạn không có quyền xem lịch sử thay đổi."),
      ).toBeInTheDocument();
      expect(auditLogService.getAuditLogs).not.toHaveBeenCalled();
    });

    it("chỉ hiện nhật ký của đúng vai trò với quyền và thông tin đã đổi", async () => {
      useAuthStore.setState({
        permissionCodes: [
          ...useAuthStore.getState().permissionCodes,
          "audit_log.view",
        ],
      });
      const row = (id: string, objectId: string, extra: object) => ({
        id,
        object_type: "role",
        object_id: objectId,
        action: "UPDATE",
        actor: null,
        created_at: "2026-11-04T09:00:00+07:00",
        ...extra,
      });
      vi.mocked(auditLogService.getAuditLogs).mockResolvedValue({
        data: [
          row("1", "role-manager", {
            action: "ASSIGN_PERMISSIONS",
            reason: "Bổ sung nhiệm vụ",
            before_data: { permission_ids: ["p-view", "p-post"] },
            after_data: { permission_ids: ["p-view", "p-create"] },
          }),
          row("2", "role-manager", {
            reason: null,
            before_data: { role_name: "Tên cũ" },
            after_data: { role_name: "Tên mới" },
          }),
          row("3", "role-khac", { reason: "Không phải vai trò này" }),
        ],
        meta: { total: 2 },
      } as never);
      renderWithProviders(<IamRolePermissionScreen />);
      await openRole("Quản lý kho", "Lịch sử thay đổi");
      const first = (await screen.findByText("Bổ sung nhiệm vụ")).closest(
        "tr",
      )!;
      expect(first).toHaveTextContent("Thêm 1 quyền: Tạo phiếu nhập");
      expect(first).toHaveTextContent("Bỏ 1 quyền: Hoàn tất nhập kho");
      expect(screen.getByText(/Tên cũ → Tên mới/)).toBeInTheDocument();
      expect(
        screen.queryByText("Không phải vai trò này"),
      ).not.toBeInTheDocument();
      expect(auditLogService.getAuditLogs).toHaveBeenCalledWith({
        q: "role-manager",
        page: 1,
        limit: 10,
      });
    });
  });
});
