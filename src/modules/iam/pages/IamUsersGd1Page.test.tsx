import { render, screen } from "@testing-library/react";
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
  IamRolePermissionScreen: () => null,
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

  it("chỉ còn hai mục Nhân viên và Vai trò & quyền", () => {
    open();
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Nhân viên",
      "Vai trò & quyền",
    ]);
  });

  it("ẩn thanh chuyển khi không được xem vai trò", () => {
    access.roles = false;
    open();
    expect(screen.getByRole("main")).toBeEmptyDOMElement();
  });
});
