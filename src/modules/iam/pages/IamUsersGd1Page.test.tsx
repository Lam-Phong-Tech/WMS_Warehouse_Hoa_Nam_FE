import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { IamUsersGd1Page } from "./IamUsersGd1Page";

const access = vi.hoisted(() => ({ roles: true }));
vi.mock("@/shared/components/permission", () => ({
  useCan: () => access.roles,
}));
vi.mock("./IamUserScreen", () => ({
  IamUserScreen: ({ navigation }: { navigation?: ReactNode }) => (
    <main>{navigation}</main>
  ),
}));
vi.mock("./IamRolePermissionScreen", () => ({
  IamRolePermissionScreen: ({ navigation }: { navigation?: ReactNode }) => (
    <section aria-label="roles">{navigation}</section>
  ),
}));

const open = () =>
  render(
    <MemoryRouter>
      <IamUsersGd1Page />
    </MemoryRouter>,
  );

describe("IamUsersGd1Page", () => {
  beforeEach(() => {
    access.roles = true;
  });

  it("chuyển qua lại giữa Danh sách nhân viên và Vai trò & quyền bằng nút", () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Vai trò & quyền" }));
    expect(screen.getByRole("region", { name: "roles" })).toBeInTheDocument();
    expect(screen.queryByRole("main")).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Danh sách nhân viên" }),
    );
    expect(screen.getByRole("main")).toBeInTheDocument();
  });

  it("ẩn nút khi không được xem vai trò", () => {
    access.roles = false;
    open();
    expect(screen.getByRole("main")).toBeEmptyDOMElement();
  });
});
