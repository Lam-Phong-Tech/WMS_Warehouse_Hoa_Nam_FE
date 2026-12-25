/** Tab Nhóm VTHH: thêm ở WMS, tạo trên MISA và đồng bộ; không sửa ở WMS. */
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

const category = (over: Record<string, unknown>) => ({
  id: "c1",
  category_code: "HH",
  category_name: "Hàng hóa",
  description: null,
  parent_id: null,
  parent_code: null,
  status: "ACTIVE",
  version: 1,
  misa: [{ connection: "HN", state: "LINKED" }],
  ...over,
});

async function openItemCategories() {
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
  await user.click(screen.getByRole("tab", { name: /Nhóm VTHH/ }));
  await screen.findByText("Hàng hóa");
  return user;
}

let writeEnabled = true;

describe("CatalogMasterScreen · Nhóm VTHH", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    writeEnabled = true;
    useAuthStore.setState({ isSuperAdmin: true, permissionCodes: [] });
    vi.mocked(http.getPage).mockImplementation(async (url) => {
      const data =
        url === "/item-categories"
          ? [
              category({}),
              category({
                id: "c2",
                category_code: "LK",
                category_name: "Linh kiện",
                misa: [
                  { connection: "HCM", state: "LINKED" },
                  { connection: "HN", state: "MISSING" },
                ],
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

  it("hiện mã, tên và trạng thái MISA; cho thêm, không cho sửa", async () => {
    await openItemCategories();
    expect(http.getPage).toHaveBeenCalledWith(
      "/item-categories",
      expect.anything(),
    );
    expect(screen.getByText("LK")).toBeInTheDocument();
    expect(screen.getByText(/HCM · Đã liên kết/)).toBeInTheDocument();
    expect(screen.getByText(/HN · MISA đã xóa/)).toBeInTheDocument();
    expect(screen.getByText(/sửa trên AMIS/)).toBeVisible();
    expect(screen.queryByRole("button", { name: /^Sửa / })).toBeNull();
  });

  it("thêm nhóm chỉ gửi mã, tên, mô tả và nhóm cha", async () => {
    vi.mocked(http.post).mockResolvedValue(
      category({ id: "c3", category_code: "PIN", misa: [] }) as never,
    );
    const user = await openItemCategories();
    await user.click(
      screen.getByRole("button", { name: /^Tạo .*nhóm VTHH$/i }),
    );
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByPlaceholderText("LK"), "PIN");
    await user.type(
      within(dialog).getByPlaceholderText("Linh kiện"),
      "Pin máy",
    );
    expect(within(dialog).queryByLabelText(/Trạng thái/)).toBeNull();
    await user.click(within(dialog).getByRole("combobox"));
    await user.click(
      await screen.findByRole("option", { name: "LK · Linh kiện" }),
    );
    await user.click(within(dialog).getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(http.post).toHaveBeenCalledTimes(1));
    expect(vi.mocked(http.post).mock.calls[0]?.slice(0, 2)).toEqual([
      "/item-categories",
      {
        category_code: "PIN",
        category_name: "Pin máy",
        description: null,
        parent_id: "c2",
      },
    ]);
  });

  it("tạo trên MISA sau khi xác nhận", async () => {
    vi.mocked(http.post).mockResolvedValue(
      category({
        id: "c2",
        misa: [{ connection: "HN", state: "PENDING" }],
      }) as never,
    );
    const success = vi.spyOn(toast, "success");
    const user = await openItemCategories();
    await user.click(
      await screen.findByRole("button", { name: "Tạo Linh kiện trên MISA HN" }),
    );
    expect(http.post).not.toHaveBeenCalled();
    await user.click(
      await screen.findByRole("button", { name: "Tạo trên MISA" }),
    );
    await waitFor(() =>
      expect(http.post).toHaveBeenCalledWith(
        "/item-categories/c2/misa",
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

  it("ẩn nút tạo trên MISA khi máy chủ chưa bật quyền ghi", async () => {
    writeEnabled = false;
    await openItemCategories();
    await screen.findByRole("button", { name: "Đồng bộ MISA" });
    expect(screen.queryByRole("button", { name: /trên MISA HN$/ })).toBeNull();
  });

  it("đồng bộ gọi API Nhóm VTHH và báo kết quả", async () => {
    vi.mocked(http.post).mockResolvedValue([
      {
        connection: "HN",
        error: null,
        created: 2,
        linked: 1,
        renamed: 0,
        status_changed: 0,
        missing: 0,
      },
    ] as never);
    const success = vi.spyOn(toast, "success");
    const user = await openItemCategories();
    await user.click(
      await screen.findByRole("button", { name: "Đồng bộ MISA" }),
    );
    await waitFor(() =>
      expect(http.post).toHaveBeenCalledWith(
        "/item-categories/misa/sync",
        {},
        expect.anything(),
      ),
    );
    await waitFor(() =>
      expect(success).toHaveBeenCalledWith(expect.stringContaining("thêm 2")),
    );
  });
});
