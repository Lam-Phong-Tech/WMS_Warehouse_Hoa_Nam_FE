import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/shared/store/auth.store";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { IamRolePermissionScreen } from "./IamRolePermissionScreen";

const fixtures = vi.hoisted(() => ({
  role: {
    role_id: "supplier-role",
    role_code: "SUPPLIER_OPERATOR",
    role_name: "Nhân viên NCC",
    status: "ACTIVE",
    scope_type: "FUNCTION",
    permissions: [],
  },
  permissions: ["view", "create", "update"].map((action) => ({
    permission_id: action,
    permission_key: `supplier.${action}`,
    permission_name: action,
    scope_type: "FUNCTION",
    status: "ACTIVE",
    is_enforced: true,
  })),
}));
vi.mock("@/modules/iam/hooks/use-iam", () => ({
  useIamPermissions: () => ({
    data: fixtures.permissions,
    isLoading: false,
    isError: false,
  }),
  useIamRoles: () => ({ data: [fixtures.role], isError: false }),
  useAllIamUsers: () => ({ data: [], isError: false }),
  useChangeIamUserRoles: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateIamRole: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCreateIamRole: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeleteIamRole: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useSyncIamRolePermissions: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
describe("supplier permissions in the role matrix", () => {
  beforeEach(() =>
    useAuthStore.setState({
      isSuperAdmin: true,
      permissionCodes: [],
      isProfileLoaded: true,
    }),
  );
  it("shows the Nhà cung cấp group with independent assignable view/create/update checkboxes", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <IamRolePermissionScreen />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Sửa Nhân viên NCC" }));
    expect(
      await screen.findByText("Nhà cung cấp (NCC)", { exact: true }),
    ).toBeInTheDocument();
    const view = screen.getByRole("checkbox", { name: "Xem nhà cung cấp" });
    const create = screen.getByRole("checkbox", { name: "Thêm nhà cung cấp" });
    const update = screen.getByRole("checkbox", { name: "Sửa nhà cung cấp" });
    expect(view).toBeEnabled();
    expect(create).toBeEnabled();
    expect(update).toBeEnabled();
    fireEvent.click(create);
    expect(create).toBeChecked();
    expect(update).not.toBeChecked();
    expect(view).not.toBeChecked();
  });
});
