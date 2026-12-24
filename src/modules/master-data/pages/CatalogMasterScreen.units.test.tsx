/** Tab Đơn vị tính: không có mã, hiện liên kết MISA, đồng bộ và tạo trên MISA. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { toast } from "sonner";
import { CatalogMasterScreen } from "./CatalogMasterScreen";
import { http } from "@/shared/api/http";
import { useAuthStore } from "@/shared/store/auth.store";

vi.mock("@/shared/api/http", () => ({
  http: { get: vi.fn(), getPage: vi.fn(), post: vi.fn(), patch: vi.fn() },
}));

const unit = (over: Record<string, unknown>) => ({
  id: "u1",
  unit_name: "Cái",
  description: null,
  status: "ACTIVE",
  sort_order: 0,
  version: 3,
  misa: [],
  ...over,
});

let writeEnabled = true;

async function openUnits() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <CatalogMasterScreen />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole("tab", { name: /Đơn vị tính/ }));
  await screen.findByText("Cái");
  return user;
}

describe("CatalogMasterScreen · Đơn vị tính", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    writeEnabled = true;
    useAuthStore.setState({ isSuperAdmin: true, permissionCodes: [] });
    vi.mocked(http.getPage).mockImplementation(async (url) => {
      const data =
        url === "/units"
          ? [
              unit({ misa: [{ connection: "HN", state: "LINKED" }] }),
              unit({ id: "u2", unit_name: "Kiện" }),
              unit({
                id: "u3",
                unit_name: "Cuộn",
                misa: [{ connection: "HN", state: "PENDING" }],
              }),
            ]
          : [];
      return {
        data,
        meta: { current_page: 1, per_page: 10, total: data.length },
      } as never;
    });
    vi.mocked(http.get).mockImplementation(
      async () =>
        ({
          write_enabled: writeEnabled,
          connections: [
            {
              key: "HN",
              name: "HN",
              last_success_at: null,
              last_failed: false,
            },
          ],
        }) as never,
    );
  });

  it("hiện trạng thái MISA và chỉ cho tạo trên MISA đơn vị chưa có", async () => {
    await openUnits();
    expect(screen.getByText(/HN · Đã liên kết/)).toBeInTheDocument();
    expect(screen.getByText(/HN · Chờ MISA tạo/)).toBeInTheDocument();
    expect(screen.getByText("Chỉ có ở WMS")).toBeInTheDocument();
    expect(await screen.findByText("Chưa đồng bộ với MISA")).toBeVisible();
    expect(
      screen.getAllByRole("button", { name: /trên MISA HN$/ }),
    ).toHaveLength(1);
  });

  it("chờ MISA quá 30 phút thì cảnh báo và cho gửi lại", async () => {
    const pushedAt = new Date(Date.now() - 45 * 60_000).toISOString();
    vi.mocked(http.getPage).mockResolvedValue({
      data: [
        unit({
          misa: [{ connection: "HN", state: "PENDING", pushed_at: pushedAt }],
        }),
      ],
      meta: { current_page: 1, per_page: 10, total: 1 },
    } as never);
    await openUnits();
    expect(screen.getByText(/HN · Chờ quá lâu/)).toBeInTheDocument();
    expect(
      await screen.findByRole("button", { name: "Tạo Cái trên MISA HN" }),
    ).toBeEnabled();
  });

  it("ẩn nút tạo trên MISA khi máy chủ chưa bật quyền ghi", async () => {
    writeEnabled = false;
    await openUnits();
    await screen.findByRole("button", { name: "Đồng bộ MISA" });
    expect(screen.queryByRole("button", { name: /trên MISA HN$/ })).toBeNull();
  });

  it("chỉ gửi sang MISA sau khi xác nhận", async () => {
    vi.mocked(http.post).mockResolvedValue(
      unit({
        id: "u2",
        unit_name: "Kiện",
        misa: [{ connection: "HN", state: "PENDING" }],
      }),
    );
    const success = vi.spyOn(toast, "success");
    const user = await openUnits();
    await user.click(
      await screen.findByRole("button", { name: "Tạo Kiện trên MISA HN" }),
    );
    expect(http.post).not.toHaveBeenCalled();
    await user.click(
      await screen.findByRole("button", { name: "Tạo trên MISA" }),
    );
    await waitFor(() =>
      expect(http.post).toHaveBeenCalledWith(
        "/units/u2/misa",
        { connection: "HN" },
        expect.anything(),
      ),
    );
    await waitFor(() =>
      expect(success).toHaveBeenCalledWith(
        expect.stringContaining("MISA đã nhận yêu cầu"),
      ),
    );
  });

  it("đồng bộ báo kết quả từng kết nối, kể cả lỗi", async () => {
    vi.mocked(http.post).mockResolvedValue([
      { connection: "HN", error: null, created: 36, linked: 1 },
      { connection: "HCM", error: { code: "X", message: "Mã sai" } },
    ]);
    const success = vi.spyOn(toast, "success");
    const failure = vi.spyOn(toast, "error");
    const user = await openUnits();
    await user.click(
      await screen.findByRole("button", { name: "Đồng bộ MISA" }),
    );
    await waitFor(() =>
      expect(success).toHaveBeenCalledWith(
        expect.stringContaining("HN: thêm 36, liên kết 1"),
      ),
    );
    expect(failure).toHaveBeenCalledWith("HCM: Mã sai");
  });

  it("tạo đơn vị không hỏi mã, nhận tên có dấu", async () => {
    vi.mocked(http.post).mockResolvedValue(unit({ id: "u9" }));
    const user = await openUnits();
    await user.click(screen.getByRole("button", { name: "Tạo đơn vị tính" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByLabelText(/Mã/)).toBeNull();
    await user.type(
      within(dialog).getByRole("textbox", { name: /^Tên đơn vị tính/ }),
      "Thùng gỗ",
    );
    await user.click(within(dialog).getByRole("button", { name: "Lưu" }));
    await waitFor(() =>
      expect(http.post).toHaveBeenCalledWith(
        "/units",
        expect.objectContaining({ unit_name: "Thùng gỗ", status: "ACTIVE" }),
      ),
    );
  });

  it("khóa tên đơn vị đã liên kết MISA", async () => {
    const user = await openUnits();
    await user.click(screen.getByRole("button", { name: "Sửa Cái" }));
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByRole("textbox", { name: /^Tên đơn vị tính/ }),
    ).toBeDisabled();
    expect(within(dialog).getByText(/Tên do MISA quản lý/)).toBeInTheDocument();
  });
});
