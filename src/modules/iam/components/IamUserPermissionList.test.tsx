import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { IamUserPermissionList } from "./IamUserPermissionList";

const row = (key: string, name: string, roleNames = ["Quản lý kho"]) => ({
  permission_key: key,
  permission_name: name,
  roleNames,
});
const PERMISSIONS = [
  row("inbound.view", "Xem chứng từ nhập kho", ["Quản lý kho", "Kế toán"]),
  row("inbound.post", "FE alias cho stock_document.post ở Post Receipt"),
  row("supplier.view", "Xem nhà cung cấp"),
];

function renderList(props = {}) {
  return render(
    <IamUserPermissionList
      permissions={PERMISSIONS}
      loading={false}
      complete
      canManage
      onGrant={vi.fn()}
      onRevoke={vi.fn()}
      {...props}
    />,
  );
}

describe("IamUserPermissionList", () => {
  it("chỉ mở sẵn nhóm đầu, bấm tiêu đề để mở nhóm khác", () => {
    renderList();
    expect(screen.getByText("Xem nhà cung cấp")).toBeInTheDocument();
    expect(screen.queryByText("Xem chứng từ nhập kho")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^Nhập kho/ }));
    expect(screen.getByText("Xem chứng từ nhập kho")).toBeInTheDocument();
    expect(screen.getByText("Quản lý kho, Kế toán")).toBeInTheDocument();
    expect(screen.getByText("Hoàn tất nhập kho")).toBeInTheDocument();
  });

  it("tìm quyền thì mở luôn nhóm có kết quả và báo khi không có", () => {
    renderList();
    const search = screen.getByRole("textbox", { name: "Tìm quyền" });
    fireEvent.change(search, { target: { value: "hoàn tất" } });
    expect(screen.getByText("Hoàn tất nhập kho")).toBeInTheDocument();
    expect(screen.queryByText("Xem nhà cung cấp")).toBeNull();
    fireEvent.change(search, { target: { value: "không có đâu" } });
    expect(screen.getByText("Không có quyền phù hợp.")).toBeInTheDocument();
  });

  it("chưa tải đủ nguồn quyền thì không kết luận là không có quyền", () => {
    renderList({ permissions: [], complete: false });
    expect(screen.queryByText(/Chưa có quyền nào/)).toBeNull();
  });

  it("người chỉ được xem không thấy nút cấp và thu hồi", () => {
    renderList({
      canManage: false,
      permissions: [
        {
          ...row("report.export", "Xuất báo cáo", []),
          direct: {
            user_permission_id: "u",
            permission_id: "p",
            permission_key: "report.export",
            permission_name: "Xuất báo cáo",
          },
        },
      ],
    });
    expect(screen.getByText("Quyền cấp riêng")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
