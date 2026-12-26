import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DepartmentManagerModal } from "./DepartmentManagerModal";

const { createSpy, updateSpy } = vi.hoisted(() => ({
  createSpy: vi.fn(),
  updateSpy: vi.fn(),
}));
vi.mock("@/modules/iam/hooks/use-iam", () => ({
  useIamDepartments: () => ({
    data: [
      {
        department_id: "d1",
        department_code: "BAO_HANH",
        department_name: "Phòng bảo hành",
        status: "ACTIVE",
        description: null,
      },
      {
        department_id: "d2",
        department_code: "DU_AN",
        department_name: "Phòng dự án",
        status: "INACTIVE",
        description: "Tạm dừng",
      },
    ],
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useCreateIamDepartment: () => ({ mutateAsync: createSpy, isPending: false }),
  useUpdateIamDepartment: () => ({ mutateAsync: updateSpy, isPending: false }),
}));

const onClose = vi.fn();
const open = async () => {
  render(<DepartmentManagerModal open onClose={onClose} />);
  const dialog = screen.getByRole("dialog", { name: /Quản lý phòng ban/ });
  await within(dialog).findByRole("textbox", { name: "Tìm phòng ban" });
  return dialog;
};
const row = (dialog: HTMLElement, name: RegExp) =>
  within(dialog).getByRole("button", { name });

describe("DepartmentManagerModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    createSpy.mockResolvedValue({});
    updateSpy.mockResolvedValue({});
  });

  it("bấm vào dòng thì mở form ngay tại dòng đó và lưu đúng phòng ban", async () => {
    const dialog = await open();
    expect(within(dialog).queryByLabelText("Tên phòng ban *")).toBeNull();
    fireEvent.click(row(dialog, /Phòng dự án/));
    const name = await within(dialog).findByLabelText("Tên phòng ban *");
    expect(name).toHaveValue("Phòng dự án");
    expect(name.closest("li")).toHaveTextContent("DU_AN");
    fireEvent.change(name, { target: { value: "Phòng công trình" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }));
    await waitFor(() =>
      expect(updateSpy).toHaveBeenCalledWith({
        departmentId: "d2",
        payload: {
          department_code: "DU_AN",
          department_name: "Phòng công trình",
          status: "INACTIVE",
          description: "Tạm dừng",
        },
      }),
    );
    await waitFor(() =>
      expect(within(dialog).queryByLabelText("Tên phòng ban *")).toBeNull(),
    );
  });

  it("thêm mới: báo lỗi dưới ô còn trống, không gửi lên máy chủ", async () => {
    const dialog = await open();
    fireEvent.click(within(dialog).getByRole("button", { name: "Thêm" }));
    const code = await within(dialog).findByLabelText("Mã phòng ban *");
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }));
    expect(code).toHaveAccessibleDescription("Vui lòng nhập mã phòng ban.");
    await waitFor(() => expect(code).toHaveFocus());
    expect(createSpy).not.toHaveBeenCalled();
  });

  it("đang sửa dở mà đóng thì hỏi trước", async () => {
    const dialog = await open();
    fireEvent.click(row(dialog, /Phòng bảo hành/));
    fireEvent.change(await within(dialog).findByLabelText("Mô tả"), {
      target: { value: "Nháp" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Đóng" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Tiếp tục chỉnh sửa" }),
    );
    expect(onClose).not.toHaveBeenCalled();
    expect(within(dialog).getByLabelText("Mô tả")).toHaveValue("Nháp");
  });

  it("tìm không cần gõ dấu", async () => {
    const dialog = await open();
    fireEvent.change(
      within(dialog).getByRole("textbox", { name: "Tìm phòng ban" }),
      { target: { value: "du an" } },
    );
    expect(within(dialog).queryByText("Phòng bảo hành")).toBeNull();
    expect(within(dialog).getByText("Phòng dự án")).toBeInTheDocument();
  });
});
