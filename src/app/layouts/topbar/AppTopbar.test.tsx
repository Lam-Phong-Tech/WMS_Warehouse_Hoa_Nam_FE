import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NotificationItem } from "@/modules/notifications/types/notification.types";
import { ensureEnglishMessages } from "@/shared/i18n/english-messages";
import { ensureChineseMessages } from "@/shared/i18n/chinese-messages";

const shortcutPreferences = {
  version: 1,
  locale: "vi",
  timezone: "Asia/Ho_Chi_Minh",
  date_format: "DD/MM/YYYY",
  default_homepage: "dashboard",
  theme: "light",
  accent: "ocean",
  font_size: "medium",
  density: "comfortable",
  reduced_motion: false,
  notifications: { account: { in_app: true, email: false } },
};
vi.mock("@/modules/auth/services/profile.service", () => ({
  profileService: {
    getPreferences: vi.fn(async () => ({ ...shortcutPreferences })),
    updatePreferences: vi.fn(
      async (changes: Record<string, unknown>, version: number) => ({
        ...shortcutPreferences,
        ...changes,
        version: version + 1,
      }),
    ),
    getAvatar: vi.fn(),
  },
}));
const markAllRead = vi.hoisted(() => ({ mutate: vi.fn(), isPending: false }));
const markRead = vi.hoisted(() => ({ mutate: vi.fn() }));
const notificationData = vi.hoisted(() => ({
  items: [] as NotificationItem[],
}));

vi.mock("@/modules/notifications/hooks/useNotifications", () => ({
  useMarkAllNotificationsRead: () => markAllRead,
  useUnreadCountQuery: vi.fn(),
  useMarkNotificationRead: () => markRead,
  // Lọc như BE để thấy đúng danh sách của từng ô.
  useNotificationsQuery: (params: { unread?: boolean; severity?: string }) => ({
    data: {
      data: notificationData.items.filter(
        (item) =>
          (!params.unread || !item.read_at) &&
          (!params.severity || item.severity === params.severity),
      ),
    },
    isLoading: false,
    isError: false,
  }),
}));

import { AppTopbar } from "./AppTopbar";
import { useAuthStore } from "@/shared/store/auth.store";
import { useLanguageStore } from "@/shared/i18n/language.store";
import { useThemeStore } from "@/shared/ui/theme/theme.store";
import { useNotificationStore } from "@/shared/store/notification.store";
import { MESSAGES_VI } from "@/shared/i18n/messages";
import { MESSAGES_EN } from "@/shared/i18n/messages.en";

/**
 * Topbar là thứ hiện trên MỌI màn nên test ở đây khoá đúng những điều dễ vỡ:
 * các điều khiển còn lại, tìm kiếm chỉ gợi ý màn người dùng CÓ QUYỀN, và hai
 * công tắc Ngôn ngữ / Giao diện phải đổi thật chứ không chỉ đổi hình.
 */

function renderTopbar(isDashboard = false) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter
        initialEntries={[isDashboard ? "/dashboard" : "/master-data/skus"]}
      >
        <AppTopbar
          showMenuButton={false}
          onOpenMenu={() => {}}
          isDashboard={isDashboard}
        />
        <CurrentPath />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function CurrentPath() {
  const location = useLocation();
  return (
    <span data-testid="current-path" hidden>
      {location.pathname}
      {location.search}
    </span>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  markAllRead.isPending = false;
  notificationData.items = [];
  useNotificationStore.getState().reset();
  useAuthStore.setState({
    isProfileLoaded: true,
    isSuperAdmin: true,
    permissionCodes: [],
    isAuthenticated: true,
    token: "test-topbar-token",
    profile: null,
    user: {
      id: "topbar-user",
      user_id: "topbar-user",
      name: "Super Admin",
    } as never,
  });
});

afterEach(() => {
  cleanup();
  useLanguageStore.setState({ language: "vi" });
  useThemeStore.setState({ preference: "light", mode: "light" });
  localStorage.clear();
});

describe("AppTopbar", () => {
  it("updates cached notification titles and bodies when the language changes", async () => {
    await Promise.all([ensureEnglishMessages(), ensureChineseMessages()]);
    useLanguageStore.setState({ language: "vi" });
    notificationData.items = [
      {
        id: "translated-notification",
        notification_id: "translated-notification-event",
        event_key: "inbound.completed",
        source_module: "warehouse",
        title: "Đã hoàn tất nhập kho",
        body: "Phiếu nhập PN-TEST-01 đã Post Receipt thành công.",
        payload: { doc_no: "PN-TEST-01" },
        subject_type: "stock_document",
        subject_id: "doc-locale-1",
        actor_id: null,
        actor_name: null,
        read_at: null,
        severity: "info",
        created_at: new Date().toISOString(),
      },
    ];
    renderTopbar();
    fireEvent.click(screen.getByRole("button", { name: "Thông báo" }));
    expect(screen.getByText("Đã hoàn tất nhập kho")).toBeInTheDocument();
    act(() => useLanguageStore.setState({ language: "en" }));
    expect(screen.getByText("Inbound completed")).toBeInTheDocument();
    const row = () => screen.getByText("PN-TEST-01").closest("button");
    expect(row()).toHaveTextContent("Received into stock");
    expect(row()).toHaveAttribute(
      "title",
      "Inbound document PN-TEST-01 was successfully received into stock.",
    );
    expect(screen.queryByText("Đã hoàn tất nhập kho")).not.toBeInTheDocument();
    act(() => useLanguageStore.setState({ language: "zh" }));
    expect(screen.getByText("入库已完成")).toBeInTheDocument();
    expect(row()).toHaveTextContent("已入库");
    expect(row()).toHaveAttribute(
      "title",
      "入库单 PN-TEST-01 已成功登记入库。",
    );
  });

  describe("bảng thông báo", () => {
    const make = (
      id: string,
      event_key: string,
      extra: Partial<NotificationItem> = {},
    ): NotificationItem => ({
      id,
      notification_id: `event-${id}`,
      event_key,
      source_module: "warehouse",
      title: `Tiêu đề ${id}`,
      body: `Nội dung ${id}`,
      payload: { doc_no: `NK-${id}` },
      subject_type: "stock_document",
      subject_id: `doc-${id}`,
      actor_id: null,
      actor_name: null,
      read_at: null,
      severity: "info",
      created_at: new Date(Date.now() - 26 * 3_600_000).toISOString(),
      ...extra,
    });
    const openMenu = () => {
      renderTopbar();
      fireEvent.click(screen.getByRole("button", { name: /^Thông báo/ }));
      return screen.getByRole("menu", { name: "Thông báo" });
    };
    const rowTitles = (menu: HTMLElement) =>
      [...menu.querySelectorAll(".notification-row strong")].map(
        (node) => node.textContent,
      );

    beforeEach(() => {
      notificationData.items = [
        make("moi", "inbound.created"),
        make("cu", "outbound.created", {
          read_at: new Date().toISOString(),
        }),
        make("huy", "inbound.cancelled", { severity: "warning" }),
        make("thieu", "inbound.sku_info_pending", { severity: "warning" }),
      ];
      useNotificationStore.getState().setUnreadCount(3);
    });

    it("đưa việc cần xử lý lên đầu, không tính phiếu đã hủy", () => {
      const menu = openMenu();
      expect(rowTitles(menu)).toEqual([
        "Tiêu đề thieu",
        "Tiêu đề moi",
        "Tiêu đề cu",
        "Tiêu đề huy",
      ]);
      expect(
        within(menu).getByRole("menuitemradio", { name: "1 cần xử lý" }),
      ).toBeInTheDocument();
      expect(
        within(menu).getByText("NK-moi").closest("button"),
      ).toHaveTextContent(/NK-moi.*Nháp.*1 ngày/);
    });

    it("lọc bằng ba ô ở đầu bảng", () => {
      const menu = openMenu();
      const tile = (name: string) =>
        within(menu).getByRole("menuitemradio", { name });
      fireEvent.click(tile("3 chưa đọc"));
      expect(rowTitles(menu)).toEqual([
        "Tiêu đề thieu",
        "Tiêu đề moi",
        "Tiêu đề huy",
      ]);
      fireEvent.click(tile("1 cần xử lý"));
      expect(tile("1 cần xử lý")).toHaveAttribute("aria-checked", "true");
      expect(rowTitles(menu)).toEqual(["Tiêu đề thieu"]);
    });

    it("bấm vào dòng thì đánh dấu đã đọc và mở đúng phiếu", () => {
      const menu = openMenu();
      fireEvent.click(within(menu).getByText("NK-thieu"));
      expect(markRead.mutate).toHaveBeenCalledWith("thieu");
      expect(screen.getByTestId("current-path")).toHaveTextContent(
        "/inbound?screen=IN-03&id=doc-thieu",
      );
      expect(menu).not.toBeInTheDocument();
    });

    it("rút gọn đổi trạng thái bảo hành thành từ → sang", () => {
      notificationData.items = [
        make("bh", "warranty.status_changed", {
          payload: { from_status: "CHECKING", to_status: "COMPLETED" },
        }),
      ];
      expect(
        within(openMenu()).getByText("Đang kiểm tra → Hoàn tất"),
      ).toBeInTheDocument();
    });

    it("loại không gắn với phiếu nào thì hiện nguyên câu và mở trang thông báo", () => {
      notificationData.items = [
        make("tk", "user.account_changed", {
          payload: { action: "UPDATE" },
          read_at: new Date().toISOString(),
        }),
      ];
      const menu = openMenu();
      fireEvent.click(within(menu).getByText("Nội dung tk"));
      expect(markRead.mutate).not.toHaveBeenCalled();
      expect(screen.getByTestId("current-path")).toHaveTextContent(
        "/notifications",
      );
    });
  });

  it("menu tài khoản cho biết đang dùng tài khoản nào, chỉ có ba lựa chọn", () => {
    renderTopbar();
    const accountButton = screen.getByRole("button", {
      name: /Tài khoản Super Admin/,
    });
    expect(accountButton).toHaveTextContent("Super Admin");
    fireEvent.click(accountButton);

    const menu = screen.getByRole("menu", { name: "Tài khoản" });
    expect(within(menu).getByText("Super Admin")).toBeInTheDocument();
    expect(within(menu).getByText("Quản trị hệ thống")).toBeInTheDocument();
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["Thông tin tài khoản", "Đổi mật khẩu"]);
    expect(
      within(menu).getByRole("button", { name: "Đăng xuất" }),
    ).toBeInTheDocument();
    expect(
      within(menu).queryByText("Người dùng & phân quyền"),
    ).not.toBeInTheDocument();
    expect(within(menu).queryByText("Cấu hình kho")).not.toBeInTheDocument();
    expect(
      within(menu).queryByText("Nhật ký hoạt động"),
    ).not.toBeInTheDocument();

    fireEvent.click(
      within(menu).getByRole("menuitem", { name: "Đổi mật khẩu" }),
    );
    expect(screen.getByTestId("current-path")).toHaveTextContent(
      "/profile?section=security",
    );
    expect(
      screen.queryByRole("menu", { name: "Tài khoản" }),
    ).not.toBeInTheDocument();
  });

  it("hiển thị menu ngôn ngữ gọn như mẫu với đúng lựa chọn đang dùng", async () => {
    useLanguageStore.getState().setLanguage("en");
    renderTopbar();

    const trigger = await screen.findByRole("button", { name: "Language" });
    expect(trigger).toHaveTextContent("EN");
    fireEvent.click(trigger);

    const menu = screen.getByRole("menu", { name: "Language" });
    const options = within(menu).getAllByRole("menuitemradio");
    expect(options).toHaveLength(3);
    expect(options.map((option) => option.textContent?.trim())).toEqual([
      "Tiếng Việt",
      "English",
      "简体中文",
    ]);
    expect(
      within(menu).getByRole("menuitemradio", { name: "English" }),
    ).toHaveAttribute("aria-checked", "true");
    expect(
      within(menu).queryByText("Vietnamese is the default"),
    ).not.toBeInTheDocument();
  });

  it("hiện breadcrumb và các điều khiển cần dùng, không hiện lối tắt", () => {
    renderTopbar();
    expect(
      screen.getByPlaceholderText("Tìm kiếm chức năng"),
    ).toBeInTheDocument();
    for (const label of ["Ngôn ngữ", "Giao diện", "Thông báo"]) {
      expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    }
    expect(
      screen.getByRole("button", { name: /Tài khoản Super Admin/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Lối tắt nghiệp vụ" }),
    ).not.toBeInTheDocument();
    const breadcrumb = screen.getByRole("navigation", { name: "Đường dẫn" });
    expect(breadcrumb).toHaveTextContent("Danh mục");
    expect(breadcrumb).toHaveTextContent("Vật tư hàng hóa");
  });

  it("giữ kiểu thanh tổng quan riêng", () => {
    const { container } = renderTopbar(true);
    expect(container.querySelector(".hn-topbar-content")).toBeNull();
    expect(
      screen.queryByRole("navigation", { name: "Đường dẫn" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Lối tắt nghiệp vụ" }),
    ).not.toBeInTheDocument();
  });

  it("neo chấm trạng thái vào avatar, không vào toàn bộ nút tài khoản", () => {
    const { container } = renderTopbar();
    const accountButton = screen.getByRole("button", {
      name: /Tài khoản Super Admin/,
    });
    const avatarStatus = accountButton.querySelector(".avatar-status");
    const presenceDot = accountButton.querySelector(".presence-dot");

    expect(avatarStatus).not.toBeNull();
    expect(avatarStatus?.querySelector(".avatar")).not.toBeNull();
    expect(presenceDot).not.toBeNull();
    expect(presenceDot?.parentElement).toBe(avatarStatus);
    expect(
      container.querySelector(".topbar-profile-summary .presence-dot"),
    ).toBeNull();
  });

  it("tìm kiếm chỉ gợi ý màn mà người dùng có quyền", () => {
    // Không quyền nào: Tổng quan không đòi quyền nên còn, còn màn quản trị
    // người dùng phải biến mất — gợi ý một màn sẽ ăn 403 là gợi ý sai.
    useAuthStore.setState({ isSuperAdmin: false, permissionCodes: [] });
    renderTopbar();

    fireEvent.focusIn(screen.getByPlaceholderText("Tìm kiếm chức năng"));
    expect(screen.getByText("Tổng quan vận hành")).toBeInTheDocument();
    expect(
      screen.queryByText("Danh sách người dùng & phân quyền"),
    ).not.toBeInTheDocument();
  });

  it("gõ không dấu vẫn ra kết quả có dấu", () => {
    renderTopbar();
    const input = screen.getByPlaceholderText("Tìm kiếm chức năng");
    fireEvent.focusIn(input);
    fireEvent.change(input, { target: { value: "tong quan" } });
    expect(screen.getByText("Tổng quan vận hành")).toBeInTheDocument();
  });

  it("gõ tên cũ vẫn ra mục Nhập kho, Xuất kho và Xếp khay", () => {
    renderTopbar();
    const input = screen.getByPlaceholderText("Tìm kiếm chức năng");
    fireEvent.focusIn(input);
    fireEvent.change(input, { target: { value: "phieu nhap" } });
    expect(screen.getByText("Nhập kho")).toBeInTheDocument();
    fireEvent.change(input, { target: { value: "danh sách phiếu xuất" } });
    expect(screen.getByText("Xuất kho")).toBeInTheDocument();
    fireEvent.change(input, { target: { value: "linh kien cho xep khay" } });
    expect(screen.getByText("Xếp khay")).toBeInTheDocument();
  });

  it("đổi ngôn ngữ thì đổi chuỗi thật và ghi nhớ lựa chọn", async () => {
    renderTopbar();
    fireEvent.click(screen.getByRole("button", { name: "Ngôn ngữ" }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: /English/ }));

    // Từ điển EN nạp động nên chuỗi tiếng Anh về SAU một nhịp; trong lúc chờ
    // giao diện giữ tiếng Việt chứ không hiện khoá thô.
    expect(
      await screen.findByPlaceholderText("Search functions"),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(useLanguageStore.getState().language).toBe("en"),
    );
    // `persist` của zustand ghi cả bao JSON, không phải chuỗi trần — đọc đúng
    // hình dạng đã lưu để test không xanh giả khi khoá đổi kiểu.
    expect(
      JSON.parse(localStorage.getItem("erp-language") ?? "null")?.state
        ?.language,
    ).toBe("en");
    expect(document.documentElement.lang).toBe("en");
  });

  it("chọn tiếng Trung và lưu lựa chọn", async () => {
    renderTopbar();
    fireEvent.click(screen.getByRole("button", { name: "Ngôn ngữ" }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: /简体中文/ }));
    expect(await screen.findByPlaceholderText("搜索功能")).toBeInTheDocument();
    await waitFor(() =>
      expect(useLanguageStore.getState().language).toBe("zh"),
    );
    expect(
      JSON.parse(localStorage.getItem("erp-language") ?? "null")?.state
        ?.language,
    ).toBe("zh");
    expect(document.documentElement.lang).toBe("zh-CN");
  });

  it("đổi giao diện thì đặt data-theme và ghi nhớ lựa chọn", async () => {
    renderTopbar();
    fireEvent.click(screen.getByRole("button", { name: "Giao diện" }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Tối" }));

    await waitFor(() => expect(useThemeStore.getState().mode).toBe("dark"));
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem("hoa-nam-theme")).toBe("dark");
  });

  it("icon đánh dấu tất cả đã đọc gọi mutation và giữ bảng thông báo mở", () => {
    useNotificationStore.getState().setUnreadCount(24);
    renderTopbar();
    const notificationButton = screen.getByRole("button", {
      name: "Thông báo, 24",
    });
    expect(
      notificationButton.querySelector(".notification-dot"),
    ).toHaveTextContent("24");
    fireEvent.click(notificationButton);
    const markReadButton = screen.getByRole("menuitem", {
      name: "Đánh dấu tất cả đã đọc",
    });

    expect(markReadButton).toHaveAttribute("title", "Đánh dấu tất cả đã đọc");
    expect(markReadButton).toBeEnabled();
    fireEvent.click(markReadButton);

    expect(markAllRead.mutate).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole("button", { name: "Thông báo, 24" }),
    ).toHaveAttribute("aria-expanded", "true");
    // The existing mutation updates this shared count after the API succeeds.
    act(() => useNotificationStore.getState().setUnreadCount(0));
    expect(markReadButton).toBeDisabled();
    expect(screen.getByRole("button", { name: "Thông báo" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("khóa icon khi không còn thông báo chưa đọc", () => {
    renderTopbar();
    fireEvent.click(screen.getByRole("button", { name: "Thông báo" }));
    const markReadButton = screen.getByRole("menuitem", {
      name: "Đánh dấu tất cả đã đọc",
    });

    expect(markReadButton).toBeDisabled();
    fireEvent.click(markReadButton);
    expect(markAllRead.mutate).not.toHaveBeenCalled();
  });

  it("khóa icon trong khi đang gửi yêu cầu để tránh bấm lặp", () => {
    useNotificationStore.getState().setUnreadCount(3);
    markAllRead.isPending = true;
    renderTopbar();
    fireEvent.click(screen.getByRole("button", { name: "Thông báo, 3" }));
    const markReadButton = screen.getByRole("menuitem", {
      name: "Đánh dấu tất cả đã đọc",
    });

    expect(markReadButton).toBeDisabled();
    expect(markReadButton).toHaveAttribute("aria-busy", "true");
    fireEvent.click(markReadButton);
    expect(markAllRead.mutate).not.toHaveBeenCalled();
  });
});

/**
 * Chỉ soi namespace `topbar` ở đây. Parity toàn bộ từ điển VI/EN (đệ quy, mọi
 * namespace) và phủ khoá cây menu là việc của `src/shared/i18n/i18n.test.ts` —
 * không nhân bản sang đây để khỏi có hai guard lệch nhau.
 */
describe("từ điển topbar", () => {
  it("mọi khoá topbar tiếng Anh đều tồn tại ở bản tiếng Việt", () => {
    const vi: Record<string, string> = MESSAGES_VI.topbar;
    const missing = Object.keys(MESSAGES_EN.topbar ?? {}).filter(
      (key) => !(key in vi),
    );
    expect(missing).toEqual([]);
  });

  it("không bản dịch topbar nào rỗng — chuỗi rỗng còn tệ hơn giữ tiếng Việt", () => {
    const empty = Object.entries(MESSAGES_EN.topbar ?? {})
      .filter(([, value]) => String(value).trim() === "")
      .map(([key]) => key);
    expect(empty).toEqual([]);
  });
});
