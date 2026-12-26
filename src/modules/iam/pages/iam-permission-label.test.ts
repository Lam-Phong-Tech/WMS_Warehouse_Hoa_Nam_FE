import { describe, expect, it } from "vitest";
import { tStatic } from "@/shared/i18n/useT";
import { permissionLabel } from "./iam-permission-label";

const label = (key: string, name = "Nghiệp vụ") =>
  permissionLabel(
    { permission_key: key, permission_name: name },
    tStatic,
    "vi",
  );

describe("permissionLabel", () => {
  it("phân biệt các quyền có tên máy chủ trùng nhau", () => {
    expect(label("scan.inbound")).toBe("Quét mã nhập kho");
    expect(label("scan.outbound")).toBe("Quét mã xuất kho");
    expect(label("report.stock_reconcile.view")).toBe(
      "Báo cáo tồn kho & đối soát",
    );
  });

  it("thay ghi chú kỹ thuật của máy chủ bằng tên dễ đọc", () => {
    expect(label("putaway.view", "Xem tác vụ cất hàng (Annex C)")).toBe(
      "Xem tác vụ xếp khay",
    );
    expect(label("inbound.create", "Tạo và sửa phiếu nhập nháp")).toBe(
      "Tạo và sửa phiếu nhập nháp",
    );
  });
});
