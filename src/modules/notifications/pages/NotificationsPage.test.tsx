import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@/test/test-utils";
import type { NotificationItem } from "@/modules/notifications/types/notification.types";

const querySpy = vi.fn();
const markReadSpy = vi.fn();
const attentionSpy = vi.fn();
const navigateSpy = vi.fn();

vi.mock("react-router-dom", async (load) => ({
  ...(await load<typeof import("react-router-dom")>()),
  useNavigate: () => navigateSpy,
}));

vi.mock("@/modules/notifications/hooks/useNotifications", () => ({
  // Truy vấn "cần xử lý" tách riêng để các test cũ chỉ xem truy vấn danh sách.
  useNotificationsQuery: (params: { severity?: string }) =>
    params.severity ? attentionSpy(params) : querySpy(params),
  useMarkNotificationRead: () => ({ mutate: markReadSpy }),
  useMarkAllNotificationsRead: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock("@/modules/notifications/components/NotificationDetailModal", () => ({
  NotificationDetailModal: ({ item }: { item: NotificationItem | null }) =>
    item ? <div data-testid="notification-detail">{item.title}</div> : null,
}));

import NotificationsPage from "./NotificationsPage";

const item: NotificationItem = {
  id: "recipient-1",
  notification_id: "notification-1",
  event_key: "warranty.case_created",
  title: "Đã tiếp nhận ca bảo hành mới",
  body: "Ca bảo hành WC-01 vừa được tiếp nhận.",
  severity: "info",
  source_module: "warehouse",
  subject_type: "warranty_case",
  subject_id: "case-1",
  actor_id: null,
  actor_name: null,
  payload: null,
  read_at: null,
  created_at: "2026-11-03T10:00:00+07:00",
};

const result = (items: NotificationItem[], total = items.length) => ({
  data: { data: items, meta: { total } },
  isLoading: false,
  isError: false,
});

describe("NotificationsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    attentionSpy.mockReturnValue(result([]));
  });

  it("filters unread notifications and opens a row with the keyboard", async () => {
    querySpy.mockReturnValue({
      data: { data: [item], meta: { total: 1 } },
      isLoading: false,
      isError: false,
    });

    renderWithProviders(<NotificationsPage />);

    expect(
      screen.getByRole("navigation", { name: "Phân trang" }),
    ).toBeInTheDocument();

    fireEvent.click(
      within(screen.getByRole("group", { name: "Lọc thông báo" })).getByRole(
        "button",
        { name: /Chưa đọc/ },
      ),
    );
    expect(querySpy).toHaveBeenLastCalledWith({
      page: 1,
      per_page: 10,
      unread: true,
    });

    const row = screen.getByRole("button", {
      name: /^Đã tiếp nhận ca bảo hành mới/,
    });
    row.focus();
    await userEvent.keyboard("{Enter}");
    expect(screen.getByTestId("notification-detail")).toBeInTheDocument();
    expect(markReadSpy).toHaveBeenCalledWith("recipient-1");
  });

  it("shows the next page when there are more than ten notifications", () => {
    querySpy.mockReturnValue({
      data: { data: [item], meta: { total: 11 } },
      isLoading: false,
      isError: false,
    });

    renderWithProviders(<NotificationsPage />);

    fireEvent.click(
      within(screen.getByRole("navigation", { name: "Phân trang" })).getByRole(
        "button",
        { name: /page 2$/ },
      ),
    );
    expect(querySpy).toHaveBeenLastCalledWith({ page: 2, per_page: 10 });
  });

  it("hiện số phiếu, trạng thái và mở thẳng phiếu bằng nút Mở", async () => {
    querySpy.mockReturnValue(
      result([
        {
          ...item,
          event_key: "inbound.completed",
          title: "Đã hoàn tất nhập kho",
          subject_type: "stock_document",
          subject_id: "doc-1",
          payload: { doc_no: "NK000009" },
        },
        {
          ...item,
          id: "recipient-2",
          event_key: "user.account_changed",
          title: "Tài khoản của bạn đã được cập nhật",
          body: "Thông tin tài khoản vừa được cập nhật.",
          subject_type: "user",
          read_at: "2026-11-03T11:00:00+07:00",
        },
      ]),
    );
    renderWithProviders(<NotificationsPage />);

    const [, received, account] = screen.getAllByRole("row");
    expect(
      within(received).getByRole("cell", { name: "NK000009" }),
    ).toBeInTheDocument();
    expect(
      within(received).getByRole("cell", { name: "Đã nhập kho" }),
    ).toBeInTheDocument();
    // Không có trạng thái thì phải thấy nguyên câu; không gắn phiếu thì không có nút Mở.
    expect(account).toHaveTextContent("Thông tin tài khoản vừa được cập nhật.");
    expect(within(account).queryByRole("button", { name: /^Mở/ })).toBeNull();

    await userEvent.click(
      within(received).getByRole("button", { name: "Mở: Xem phiếu nhập" }),
    );
    expect(navigateSpy).toHaveBeenCalledWith("/inbound?screen=IN-03&id=doc-1");
    expect(markReadSpy).toHaveBeenCalledWith("recipient-1");
    expect(screen.queryByTestId("notification-detail")).toBeNull();
  });

  it("tab Cần xử lý chỉ giữ việc phải làm và tự chia trang", async () => {
    querySpy.mockReturnValue(result([item]));
    const waiting = Array.from({ length: 11 }, (_, index) => ({
      ...item,
      id: `wait-${index}`,
      event_key: "inbound.sku_info_pending",
      severity: "warning" as const,
      title: `Việc ${index}`,
      payload: { doc_no: `NK-${index}` },
    }));
    attentionSpy.mockReturnValue(
      result([
        {
          ...item,
          id: "huy",
          event_key: "inbound.cancelled",
          severity: "warning",
          title: "Đã hủy chứng từ",
        },
        ...waiting,
      ]),
    );
    renderWithProviders(<NotificationsPage />);

    await userEvent.click(screen.getByRole("button", { name: "Cần xử lý 11" }));
    expect(screen.queryByText("Đã hủy chứng từ")).toBeNull();
    expect(screen.getAllByRole("row")).toHaveLength(11);
    await userEvent.click(screen.getByRole("button", { name: /page 2$/ }));
    expect(screen.getAllByRole("row")).toHaveLength(2);
    expect(screen.getByText("NK-10")).toBeInTheDocument();
  });
});
