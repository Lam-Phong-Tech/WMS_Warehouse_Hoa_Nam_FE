import { describe, expect, it } from "vitest";
import {
  applicableIamRoles,
  effectivePermissions,
} from "./iam-user-permissions";
import type { IamRole } from "@/modules/iam/types/iam.types";
const base: IamRole = {
  role_id: "r",
  role_code: "R",
  role_name: "Role",
  status: "ACTIVE",
};
describe("IAM permission source preview", () => {
  it("excludes expired, future, inactive and malformed assignments", () => {
    const roles: IamRole[] = [
      base,
      { ...base, role_id: "expired", pivot: { effective_to: "2026-11-03" } },
      { ...base, role_id: "future", pivot: { effective_from: "2026-11-05" } },
      { ...base, role_id: "inactive", status: "INACTIVE" },
      { ...base, role_id: "bad", pivot: { effective_to: "invalid" } },
    ];
    expect(
      applicableIamRoles(
        roles,
        [],
        Date.parse("2026-11-04T12:00:00+07:00"),
      ).map((role) => role.role_id),
    ).toEqual(["r"]);
  });
  it("keeps a date-only assignment through the Vietnam end of day", () => {
    const role = {
      ...base,
      pivot: { effective_from: "2026-11-04", effective_to: "2026-11-04" },
    };
    expect(
      applicableIamRoles([role], [], Date.parse("2026-11-04T23:59:59+07:00")),
    ).toHaveLength(1);
    expect(
      applicableIamRoles([role], [], Date.parse("2026-11-05T00:00:00+07:00")),
    ).toHaveLength(0);
  });
  it("uses latest catalog status and preserves assignment scope metadata", () => {
    const role = { ...base, pivot: { scope_ref: "warehouse-1" } };
    expect(
      applicableIamRoles([role], [{ ...base, status: "INACTIVE" }]),
    ).toEqual([]);
    expect(applicableIamRoles([role], [base])[0].pivot?.scope_ref).toBe(
      "warehouse-1",
    );
  });
});

describe("effectivePermissions", () => {
  const permission = (key: string, extra = {}) => ({
    permission_id: key,
    permission_key: key,
    permission_name: key,
    status: "ACTIVE" as const,
    ...extra,
  });
  const direct = (key: string) => ({
    user_permission_id: `up-${key}`,
    permission_id: key,
    permission_key: key,
    permission_name: key,
  });

  it("gộp quyền trùng giữa các vai trò, ghi đủ nguồn và bỏ quyền đã ngừng", () => {
    const catalog: IamRole[] = [
      {
        ...base,
        role_id: "a",
        role_name: "A",
        permissions: [
          permission("inbound.view"),
          permission("old.view", { status: "INACTIVE" }),
          permission("ghost.view", { is_enforced: false }),
        ],
      },
      {
        ...base,
        role_id: "b",
        role_name: "B",
        permissions: [permission("inbound.view")],
      },
    ];
    const result = effectivePermissions(
      [
        { ...base, role_id: "a", role_name: "A" },
        { ...base, role_id: "b", role_name: "B" },
      ],
      catalog,
      [direct("inbound.view"), direct("report.export")],
    );
    expect(
      result.map((row) => [
        row.permission_key,
        row.roleNames,
        row.direct?.user_permission_id,
      ]),
    ).toEqual([
      ["inbound.view", ["A", "B"], "up-inbound.view"],
      ["report.export", [], "up-report.export"],
    ]);
  });
});
