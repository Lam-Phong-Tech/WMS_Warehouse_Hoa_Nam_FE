import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { IamUserWarehouseAccessPanel } from "@/modules/iam/components/IamUserWarehouseAccessPanel";

vi.unmock("antd");

const { mutateAsync, access } = vi.hoisted(() => ({
  mutateAsync: vi.fn().mockResolvedValue({}),
  access: {
    current: {
      user_id: "user-1",
      configured: true,
      items: [
        {
          warehouse_id: "wh-hn",
          warehouse_name: "Kho Hà Nội",
          can_view: true,
          can_write: true,
          is_default: true,
          effective_from: null,
          effective_to: null,
          is_effective: true,
          exception_reason: null,
        },
      ],
      readable_warehouse_ids: null,
      writable_warehouse_ids: ["wh-hn"],
      has_view_all: true,
      has_write_all: false,
      multi_warehouse_write: false,
    },
  },
}));

vi.mock("@/modules/iam/hooks/use-iam", () => ({
  useIamUserWarehouseAccess: () => ({
    data: access.current,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
  useReplaceIamUserWarehouseAccess: () => ({ isPending: false, mutateAsync }),
}));

const WAREHOUSES = [
  { id: "wh-hn", label: "Kho Hà Nội" },
  { id: "wh-hcm", label: "Kho TP. Hồ Chí Minh" },
];

function renderPanel(isSelf = false) {
  return render(
    <IamUserWarehouseAccessPanel
      userId="user-1"
      warehouses={WAREHOUSES}
      canManage
      isSelf={isSelf}
    />,
  );
}

describe("IamUserWarehouseAccessPanel", () => {
  beforeEach(() => mutateAsync.mockClear());

  it("shows the assigned warehouses and the role-wide view grant", () => {
    renderPanel();
    expect(screen.getByText("Kho Hà Nội")).toBeInTheDocument();
    expect(screen.getByText("Vai trò cho xem mọi kho")).toBeInTheDocument();
  });

  it("requires a reason before granting create/edit in two warehouses", async () => {
    renderPanel();
    fireEvent.click(screen.getByRole("button", { name: /Điều chỉnh kho/ }));
    fireEvent.click(
      screen.getByRole("checkbox", {
        name: "Cho lập/sửa ở kho Kho TP. Hồ Chí Minh",
      }),
    );

    // Lập/sửa kéo theo xem.
    expect(
      screen.getByRole("checkbox", { name: "Cho xem kho Kho TP. Hồ Chí Minh" }),
    ).toBeChecked();
    expect(
      screen.getByText(/được lập\/sửa phiếu ở 2 kho/),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Lưu phân quyền kho/ }));
    expect(mutateAsync).not.toHaveBeenCalled();
    expect(screen.getByText(/Vui lòng nhập lý do/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Lý do cho lập\/sửa nhiều kho/), {
      target: { value: "Trưởng kho kiêm nhiệm đến hết tháng" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Lưu phân quyền kho/ }));

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
    const { payload } = mutateAsync.mock.calls[0][0];
    expect(payload.exception_reason).toBe("Trưởng kho kiêm nhiệm đến hết tháng");
    expect(payload.items).toEqual([
      expect.objectContaining({
        warehouse_id: "wh-hn",
        can_write: true,
        is_default: true,
      }),
      expect.objectContaining({
        warehouse_id: "wh-hcm",
        can_view: true,
        can_write: true,
        is_default: false,
      }),
    ]);
  });

  it("omits warehouses that are neither viewable nor writable", async () => {
    renderPanel();
    fireEvent.click(screen.getByRole("button", { name: /Điều chỉnh kho/ }));
    fireEvent.click(screen.getByRole("button", { name: /Lưu phân quyền kho/ }));

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
    const { payload } = mutateAsync.mock.calls[0][0];
    expect(payload.items).toHaveLength(1);
    expect(payload.exception_reason).toBeNull();
  });

  it("does not let users adjust their own warehouse access", () => {
    renderPanel(true);
    expect(
      screen.getByRole("button", { name: /Điều chỉnh kho/ }),
    ).toBeDisabled();
  });
});
