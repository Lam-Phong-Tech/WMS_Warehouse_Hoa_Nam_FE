import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { renderWithProviders } from "@/test/test-utils";
import { cleanupTestState } from "@/test/setup";
import { AuditLogDetailDrawer } from "./AuditLogDetailDrawer";
import type { AuditLog } from "../types/audit-logs.types";

/** Bản ghi thật rút từ DB dev — đúng ca người dùng chụp màn hình 2026-09-07. */
const LOG: AuditLog = {
  id: "01a07b3c-0000-0000-0000-0000000036196c",
  actor_id: "user-1",
  actor: {
    user_id: "user-1",
    username: "quanlykho03",
    display_name: "Quản lý kho 03",
    email: "quanlykho03@gmail.com",
    phone: null,
    department_id: null,
    status: "ACTIVE",
    created_at: "2026-08-27T10:00:00Z",
    updated_at: "2026-08-27T10:00:00Z",
    deleted_at: null,
  },
  action: "POST_ISSUE",
  object_type: "stock_document",
  object_id: "ecd447d4-aae2-460b-8626-66b146951de1",
  module: "OUTBOUND",
  reason: null,
  description:
    "POST_ISSUE stock_document #ecd447d4-aae2-460b-8626-66b146951de1",
  request_id: null,
  result: "SUCCESS",
  error_code: null,
  ip_address: "127.0.0.1",
  before_data: { status: "SCANNING" },
  after_data: {
    status: "POSTED",
    doc_no: "PX-COV-00038",
    stock_effect: "NONE",
  },
  created_at: "2026-09-30T16:00:00Z",
};

describe("AuditLogDetailDrawer (Chi tiết nhật ký hệ thống)", () => {
  afterEach(() => {
    cleanupTestState();
  });

  it("mô tả và đối tượng là tiếng Việt, không in chuỗi ghép máy của BE", async () => {
    renderWithProviders(
      <AuditLogDetailDrawer open onClose={vi.fn()} auditLog={LOG} />,
    );

    expect(
      await screen.findByRole("heading", {
        name: "Quản lý kho 03 đã ghi nhận xuất kho",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByText(LOG.description)).not.toBeInTheDocument();
    // Email người thực hiện đã có ở danh sách, không lặp lại dưới đối tượng.
    expect(screen.queryByText("quanlykho03@gmail.com")).not.toBeInTheDocument();
    expect(screen.getByText("Phiếu nhập/xuất kho")).toBeInTheDocument();
    expect(screen.queryByText("stock_document")).not.toBeInTheDocument();
  });

  it("Đối tượng hiện SỐ PHIẾU do BE tra ngược, không còn UUID dù after_data không có số phiếu (phản ánh 10/09/2026)", () => {
    const posted: AuditLog = {
      ...LOG,
      action: "POST",
      object_id: "48a72bc5-5577-4681-b5f9-f4258e37b747",
      object_code: "PN-COV-00012",
      description: "POST stock_document #48a72bc5-5577-4681-b5f9-f4258e37b747",
      before_data: { status: "SCANNING" },
      after_data: { status: "POSTED" },
    };

    renderWithProviders(
      <AuditLogDetailDrawer open onClose={vi.fn()} auditLog={posted} />,
    );

    expect(screen.getByText("PN-COV-00012")).toBeInTheDocument();
    // Không một mẩu nào của UUID đối tượng — kể cả dạng rút gọn — còn trên màn.
    expect(document.body.textContent).not.toMatch(/48a72b|37b747/);
  });

  it("dữ liệu trước/sau thay đổi hiện dạng 'tên trường – giá trị', tuyệt đối không còn JSON (UAT TC_UI_13)", () => {
    renderWithProviders(
      <AuditLogDetailDrawer open onClose={vi.fn()} auditLog={LOG} />,
    );

    expect(screen.getByText("Dữ liệu trước thay đổi")).toBeInTheDocument();
    expect(screen.getByText("Dữ liệu sau thay đổi")).toBeInTheDocument();
    expect(screen.getAllByText("Trạng thái")).toHaveLength(1);
    expect(screen.getByText("Đang quét")).toBeInTheDocument();
    expect(screen.getByText("Đã ghi sổ")).toBeInTheDocument();
    expect(screen.getByText("Số chứng từ")).toBeInTheDocument();
    expect(screen.getByText("Không đổi tồn")).toBeInTheDocument();
    // UAT TC_UI_13: JSON thô không được xuất hiện dưới BẤT KỲ dạng nào —
    // nút "Xem dữ liệu gốc" đã bị gỡ hẳn.
    expect(screen.queryByText(/"status": "SCANNING"/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /dữ liệu gốc/i }),
    ).not.toBeInTheDocument();
  });
  it("mở bên phải, giữ IP / request / lỗi để tra soát và không suy thành công từ hành động", async () => {
    renderWithProviders(
      <AuditLogDetailDrawer
        open
        onClose={vi.fn()}
        auditLog={{
          ...LOG,
          result: null,
          request_id: "request-0123456789",
          error_code: "AUTH_DENIED",
        }}
      />,
    );
    expect(
      document.querySelector(".MuiDrawer-anchorRight [data-ui-drawer-body]"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Chưa xác định").closest(".MuiChip-root"),
    ).toHaveAttribute("data-settings-tone", "neutral");
    expect(screen.getByText("127.0.0.1")).toBeInTheDocument();
    expect(screen.getByText("AUTH_DENIED")).toBeInTheDocument();
    expect(screen.getByTitle("request-0123456789")).toBeInTheDocument();
    expect(
      await screen.findByRole("table", { name: "Nội dung thay đổi" }),
    ).toBeInTheDocument();
  });

  it.each([
    ["UPDATE", "FAILED", "Quản lý kho 03: Cập nhật"],
    ["UPDATE", "DENIED", "Quản lý kho 03: Cập nhật"],
    ["UPDATE", null, "Quản lý kho 03: Cập nhật"],
    ["LOGIN_DENIED", "SUCCESS", "Quản lý kho 03: Đăng nhập bị từ chối"],
  ] as const)(
    "%s với kết quả %s không được nói là đã làm xong",
    async (action, result, name) => {
      renderWithProviders(
        <AuditLogDetailDrawer
          open
          onClose={vi.fn()}
          auditLog={{ ...LOG, action, result }}
        />,
      );
      expect(await screen.findByRole("heading", { name })).toBeInTheDocument();
    },
  );

  it("thông tin tra soát gập sẵn khi không lỗi, bấm thì mở; có mã lỗi thì mở sẵn", async () => {
    const { unmount } = renderWithProviders(
      <AuditLogDetailDrawer open onClose={vi.fn()} auditLog={LOG} />,
    );
    const toggle = await screen.findByRole("button", {
      name: /Thông tin tra soát/,
    });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("Định danh bản ghi")).not.toBeVisible();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Định danh bản ghi")).toBeVisible();
    unmount();

    renderWithProviders(
      <AuditLogDetailDrawer
        open
        onClose={vi.fn()}
        auditLog={{ ...LOG, result: "FAILED", error_code: "AUTH_DENIED" }}
      />,
    );
    await waitFor(() => expect(screen.getByText("AUTH_DENIED")).toBeVisible());
  });

  it("hiện lý do khi nhật ký có ghi, không có thì bỏ hẳn dòng đó", () => {
    const { unmount } = renderWithProviders(
      <AuditLogDetailDrawer
        open
        onClose={vi.fn()}
        auditLog={{ ...LOG, reason: "Invalid credentials" }}
      />,
    );
    expect(screen.getByText("Lý do:")).toBeInTheDocument();
    expect(screen.getByText("Sai tài khoản hoặc mật khẩu")).toBeInTheDocument();
    unmount();

    renderWithProviders(
      <AuditLogDetailDrawer open onClose={vi.fn()} auditLog={LOG} />,
    );
    expect(screen.queryByText("Lý do:")).not.toBeInTheDocument();
  });
});
