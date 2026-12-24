import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import dayjs from "dayjs";
import { renderWithProviders } from "@/test/test-utils";
import { cleanupTestState } from "@/test/setup";
import { http } from "@/shared/api/http";

vi.mock("@/modules/audit-logs/services/audit-logs.service", () => ({
  auditLogService: { getAuditLogs: vi.fn() },
}));
vi.mock("@/modules/audit-logs/components/AuditLogDetailDrawer", () => ({
  AuditLogDetailDrawer: ({ open }: { open: boolean }) =>
    open ? <div data-testid="detail-drawer" /> : null,
}));

import { auditLogService } from "@/modules/audit-logs/services/audit-logs.service";
import { AuditLogsPage } from "./AuditLogsPage";

const LOG_ID = "01a042bb-b4b4-7120-80b9-fd91c0ec083f";

const LOGS = [
  {
    id: "log-1",
    actor_id: "user-1",
    actor: {
      user_id: "user-1",
      username: "admin",
      display_name: "Administrator",
      email: "admin@gmail.com",
      phone: null,
      department_id: null,
      status: "ACTIVE",
      created_at: "2026-08-27T10:00:00Z",
      updated_at: "2026-08-27T10:00:00Z",
      deleted_at: null,
    },
    action: "TOKEN_REFRESH",
    object_type: "app_user",
    object_id: LOG_ID,
    module: "SYSTEM" as const,
    reason: null,
    description: `TOKEN_REFRESH app_user #${LOG_ID}`,
    request_id: null,
    result: "SUCCESS" as const,
    error_code: null,
    ip_address: "172.19.0.1",
    before_data: null,
    after_data: null,
    created_at: "2026-08-27T18:05:00Z",
  },
  {
    id: "log-2",
    actor_id: null,
    actor: null,
    action: "CREATE",
    object_type: "document_attachment",
    object_id: "f1e03466-aec2-4a9e-bbe4-9295f917b5df",
    module: "INBOUND" as const,
    reason: null,
    description: "CREATE document_attachment",
    request_id: null,
    result: "SUCCESS" as const,
    error_code: null,
    ip_address: null,
    before_data: null,
    after_data: null,
    created_at: "2026-08-27T18:03:00Z",
  },
];

describe("AuditLogsPage (Nhật ký hệ thống)", () => {
  beforeEach(() => {
    vi.mocked(auditLogService.getAuditLogs).mockReset();
    vi.mocked(auditLogService.getAuditLogs).mockResolvedValue({
      data: LOGS,
      meta: { current_page: 1, per_page: 10, total: 2, last_page: 1 },
    } as never);
  });

  afterEach(() => {
    cleanupTestState();
    vi.restoreAllMocks();
  });

  it("hiển thị ảnh người thực hiện và giữ biểu tượng khi ảnh lỗi hoặc không có", async () => {
    const avatar = {
      mime_type: "image/png",
      size: 1,
      updated_at: "2026-08-27T10:00:00Z",
      url: "/api/v1/audit-logs/log-1/actor-avatar",
    };
    const download = vi
      .spyOn(http, "downloadBlob")
      .mockResolvedValue(new Blob());
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:audit-actor");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const entry = LOGS[0];
    vi.mocked(auditLogService.getAuditLogs).mockResolvedValue({
      data: [{ ...entry, actor: { ...entry.actor, avatar } }, LOGS[1]],
      meta: { current_page: 1, per_page: 10, total: 2, last_page: 1 },
    } as never);

    const { unmount } = renderWithProviders(<AuditLogsPage />);
    const row = (await screen.findByText("Administrator")).closest("tr");
    await waitFor(() => {
      expect(row?.querySelector("img")).toHaveAttribute(
        "src",
        "blob:audit-actor",
      );
    });
    expect(download).toHaveBeenCalledExactlyOnceWith(
      "/audit-logs/log-1/actor-avatar",
    );
    const systemRow = screen
      .getByText("Hệ thống", { selector: "strong" })
      .closest("tr");
    expect(
      systemRow?.querySelector(".hn-audit-actor-icon i"),
    ).toBeInTheDocument();

    fireEvent.error(row!.querySelector("img")!);
    expect(row?.querySelector("img")).toBeNull();
    expect(row?.querySelector(".hn-audit-actor-icon i")).toBeInTheDocument();
    unmount();
  });

  it("giữ lọc/phân trang/chọn xuất, bảng cùng khung danh sách phiếu nhập", async () => {
    renderWithProviders(<AuditLogsPage />);

    expect(await screen.findByText("Tài khoản người dùng")).toBeInTheDocument();

    // Toolbar cùng chuẩn WarrantyPage/InventoryPage.
    expect(
      screen.getByLabelText("Tìm theo người thực hiện hoặc hành động"),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Lọc phân hệ")).toBeInTheDocument();
    // Đã bỏ nút "Bộ lọc" cùng ô Hành động/Người dùng: ô tìm kiếm lo cả hai.
    expect(
      screen.queryByRole("button", { name: "Bộ lọc" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Lọc hành động")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Số dòng mỗi trang")).toBeInTheDocument();
    expect(screen.getByText("Hiển thị 1–2 / 2 bản ghi")).toBeInTheDocument();

    const table = screen.getByRole("table");
    // Cùng khung Phiếu nhập kho: kết quả nằm dưới Hành động, cột Chức năng cuối bảng.
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((cell) => cell.textContent),
    ).toEqual([
      "",
      "#",
      "Thời gian",
      "Hành động",
      "Người thực hiện",
      "Đối tượng",
      "Phân hệ",
      "Chức năng",
    ]);
    expect(
      screen.getByRole("button", { name: "Xuất Excel (0)" }),
    ).toBeDisabled();
    expect(
      screen.getAllByRole("button", { name: "Xem chi tiết nhật ký" })[0],
    ).toHaveTextContent(/^Xem$/);

    // Chọn nhiều: 1 checkbox header + 1 checkbox mỗi dòng.
    expect(
      screen.getByLabelText("Chọn tất cả nhật ký trong trang"),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("checkbox")).toHaveLength(LOGS.length + 1);
  });

  it("menu tiêu đề cột sắp xếp qua API và ghim/bỏ ghim cột", async () => {
    renderWithProviders(<AuditLogsPage />);
    await screen.findByText("Administrator");

    fireEvent.click(screen.getByRole("button", { name: "Thời gian" }));
    fireEvent.click(
      await screen.findByRole("menuitemradio", { name: "Giảm dần" }),
    );
    await waitFor(() =>
      expect(auditLogService.getAuditLogs).toHaveBeenLastCalledWith(
        expect.objectContaining({
          sort_by: "created_at",
          sort_order: "desc",
          page: 1,
        }),
      ),
    );
    expect(
      await screen.findByRole("columnheader", { name: "Thời gian" }),
    ).toHaveAttribute("aria-sort", "descending");

    // Cột BE không sắp xếp được thì chỉ có phần ghim cột.
    fireEvent.click(screen.getByRole("button", { name: "Đối tượng" }));
    expect(
      screen.queryByRole("menuitemradio", { name: "Tăng dần" }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Ghim cột" }));
    await waitFor(() =>
      expect(
        screen.getAllByRole("columnheader").map((cell) => cell.textContent),
      ).toEqual([
        "",
        "#",
        "Thời gian",
        "Hành động",
        "Đối tượng",
        "Người thực hiện",
        "Phân hệ",
        "Chức năng",
      ]),
    );
  });

  it("cột # và dòng tổng đếm tiếp theo trang đang xem", async () => {
    vi.mocked(auditLogService.getAuditLogs).mockResolvedValue({
      data: LOGS,
      meta: { current_page: 2, per_page: 10, total: 12, last_page: 2 },
    } as never);
    renderWithProviders(<AuditLogsPage />);

    const row = (await screen.findByText("Administrator")).closest("tr");
    expect(within(row!).getByText("11")).toBeInTheDocument();
    expect(screen.getByText("Hiển thị 11–12 / 12 bản ghi")).toBeInTheDocument();
  });

  it("UUID đối tượng hiển thị rút gọn, không in nguyên 36 ký tự làm vỡ cột", async () => {
    renderWithProviders(<AuditLogsPage />);
    await screen.findByText("Tài khoản người dùng");

    expect(screen.getByText(`#01a042bb…083f`)).toBeInTheDocument();
    // Chuỗi UUID đầy đủ chỉ còn ở tooltip (title), không nằm trong ô Đối tượng.
    expect(screen.queryByText(`#${LOG_ID}`)).not.toBeInTheDocument();
    expect(screen.getByTitle(LOG_ID)).toBeInTheDocument();
  });

  it("đối tượng có mã nghiệp vụ (BE tra ngược) hiện MÃ thay cho định danh rút gọn", async () => {
    const objectId = "48a72bc5-5577-4681-b5f9-f4258e37b747";
    vi.mocked(auditLogService.getAuditLogs).mockResolvedValue({
      data: [
        {
          ...LOGS[0],
          id: "log-3",
          action: "POST",
          object_type: "stock_document",
          object_id: objectId,
          object_code: "PN-COV-00012",
          module: "INBOUND" as const,
          description: `POST stock_document #${objectId}`,
        },
      ],
      meta: { current_page: 1, per_page: 10, total: 1, last_page: 1 },
    } as never);

    renderWithProviders(<AuditLogsPage />);

    expect(await screen.findByText("PN-COV-00012")).toBeInTheDocument();
    expect(screen.queryByText(/#48a72bc5/)).not.toBeInTheDocument();
    expect(screen.queryByTitle(objectId)).not.toBeInTheDocument();
  });

  it("cột Đối tượng và Mô tả là tiếng Việt, không in enum/tên bảng thô của BE", async () => {
    renderWithProviders(<AuditLogsPage />);
    await screen.findByText("Tài khoản người dùng");

    // `object_type` (tên bảng) chỉ còn ở tooltip, không phải chữ hiển thị.
    expect(screen.queryByText("app_user")).not.toBeInTheDocument();
    expect(screen.getByTitle("app_user")).toBeInTheDocument();

    // `description` của BE là chuỗi ghép máy "{ACTION} {object_type} #{uuid}".
    expect(
      screen.queryByText(`TOKEN_REFRESH app_user #${LOG_ID}`),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Làm mới phiên")).toBeInTheDocument();
    expect(screen.getByText("Tạo mới")).toBeInTheDocument();
  });

  it("lọc thời gian dùng lịch 'Từ ngày / Đến ngày', không phải ô datetime của trình duyệt", async () => {
    const user = userEvent.setup();
    const { container } = renderWithProviders(<AuditLogsPage />);
    await screen.findByText("Tài khoản người dùng");

    expect(container.querySelector('input[type="datetime-local"]')).toBeNull();
    expect(screen.getByLabelText("Lọc theo khoảng ngày")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Từ ngày" })).toHaveTextContent(
      /^Từ ngày$/,
    );
    expect(screen.getByRole("button", { name: "Đến ngày" })).toHaveTextContent(
      /^Đến ngày$/,
    );

    // Mỗi hộp lịch chỉ chọn một mốc; khoảng gửi lên BE vẫn là TRỌN NGÀY.
    const today = dayjs().startOf("day");
    const from = today.subtract(2, "day");
    await user.click(screen.getByRole("button", { name: "Từ ngày" }));
    let calendar = screen.getByRole("dialog", { name: "Từ ngày" });
    expect(within(calendar).queryByText("Đến ngày")).not.toBeInTheDocument();
    await user.click(
      within(calendar).getByRole("button", { name: from.format("DD/MM/YYYY") }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    await user.click(screen.getByRole("button", { name: "Đến ngày" }));
    calendar = screen.getByRole("dialog", { name: "Đến ngày" });
    expect(within(calendar).queryByText("Từ ngày")).not.toBeInTheDocument();
    expect(
      within(calendar).getByRole("button", {
        name: from.subtract(1, "day").format("DD/MM/YYYY"),
      }),
    ).toBeDisabled();
    expect(
      within(calendar).getByRole("button", {
        name: today.add(1, "day").format("DD/MM/YYYY"),
      }),
    ).toBeDisabled();
    await user.click(
      within(calendar).getByRole("button", {
        name: today.format("DD/MM/YYYY"),
      }),
    );

    await waitFor(() => {
      expect(auditLogService.getAuditLogs).toHaveBeenCalledWith(
        expect.objectContaining({
          date_from: `${from.format("YYYY-MM-DD")}T00:00:00+07:00`,
          date_to: `${today.format("YYYY-MM-DD")}T23:59:59.999999+07:00`,
        }),
      );
    });
  });

  it("cho phép chọn đến ngày trước và giới hạn từ ngày theo mốc đã chọn", async () => {
    const user = userEvent.setup();
    renderWithProviders(<AuditLogsPage />);
    await screen.findByText("Tài khoản người dùng");
    const end = dayjs().startOf("day").subtract(2, "day");
    await user.click(screen.getByRole("button", { name: "Đến ngày" }));
    const toCalendar = screen.getByRole("dialog", { name: "Đến ngày" });
    expect(within(toCalendar).queryByText("Từ ngày")).not.toBeInTheDocument();
    await user.click(
      within(toCalendar).getByRole("button", {
        name: end.format("DD/MM/YYYY"),
      }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(auditLogService.getAuditLogs).toHaveBeenLastCalledWith(
        expect.objectContaining({
          date_from: undefined,
          date_to: `${end.format("YYYY-MM-DD")}T23:59:59.999999+07:00`,
        }),
      ),
    );
    await user.click(screen.getByRole("button", { name: "Từ ngày" }));
    const fromCalendar = screen.getByRole("dialog", { name: "Từ ngày" });
    expect(
      within(fromCalendar).queryByText("Đến ngày"),
    ).not.toBeInTheDocument();
    expect(
      within(fromCalendar).getByRole("button", {
        name: end.add(1, "day").format("DD/MM/YYYY"),
      }),
    ).toBeDisabled();
  });

  it("chọn tất cả bật khối thao tác hàng loạt và bỏ chọn tắt đi", async () => {
    renderWithProviders(<AuditLogsPage />);
    await screen.findByText("Tài khoản người dùng");

    fireEvent.click(screen.getByLabelText("Chọn tất cả nhật ký trong trang"));
    expect(await screen.findByText("Đã chọn 2")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Xuất Excel \(2\)/ }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Bỏ chọn" }));
    await waitFor(() => {
      expect(screen.queryByText("Đã chọn 2")).not.toBeInTheDocument();
    });
  });

  it("tick chọn dòng không mở Dialog chi tiết, bấm nút Xem mới mở", async () => {
    renderWithProviders(<AuditLogsPage />);
    await screen.findByText("Tài khoản người dùng");

    const rowCheckboxes = screen
      .getAllByRole("checkbox")
      .filter(
        (node) =>
          node.getAttribute("aria-label") !== "Chọn tất cả nhật ký trong trang",
      );
    fireEvent.click(rowCheckboxes[0]);
    expect(screen.queryByTestId("detail-drawer")).not.toBeInTheDocument();

    fireEvent.click(
      screen.getAllByRole("button", { name: "Xem chi tiết nhật ký" })[0],
    );
    expect(await screen.findByTestId("detail-drawer")).toBeInTheDocument();
  });
  it("xóa lọc đang dùng trả về trang 1 và không gửi bộ lọc kết quả chưa được API hỗ trợ", async () => {
    renderWithProviders(<AuditLogsPage />);
    await screen.findByText("Tài khoản người dùng");
    expect(screen.queryByLabelText("Lọc kết quả")).not.toBeInTheDocument();
    fireEvent.change(
      screen.getByLabelText("Tìm theo người thực hiện hoặc hành động"),
      {
        target: { value: "stock_document" },
      },
    );
    await waitFor(() =>
      expect(auditLogService.getAuditLogs).toHaveBeenLastCalledWith(
        expect.objectContaining({ q: "stock_document", page: 1 }),
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "Xóa lọc" }));
    await waitFor(() =>
      expect(auditLogService.getAuditLogs).toHaveBeenLastCalledWith(
        expect.objectContaining({
          q: undefined,
          module: undefined,
          date_from: undefined,
          date_to: undefined,
          page: 1,
        }),
      ),
    );
    // Ô Hành động/Người dùng đã bỏ nên không gửi hai tham số này nữa.
    const lastParams = vi.mocked(auditLogService.getAuditLogs).mock
      .lastCall?.[0];
    expect(lastParams).not.toHaveProperty("action");
    expect(lastParams).not.toHaveProperty("user_id");
    expect(
      screen.queryByRole("button", { name: "Xóa lọc" }),
    ).not.toBeInTheDocument();
  });
});
