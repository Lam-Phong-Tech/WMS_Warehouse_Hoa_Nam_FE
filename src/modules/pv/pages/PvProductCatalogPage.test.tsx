import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderWithProviders } from "@/test/test-utils";
import { useAuthStore } from "@/shared/store/auth.store";
import { PinnedSidebarContext } from "@/shared/ui/layout/pinned-sidebar-context";
import type { PvAdminProfile } from "@/modules/pv/types/pv.types";
import { createMockAxiosError } from "@/shared/api/api-error";

const {
  listPvAdminResourcesMock,
  createPvProfileMock,
  updatePvProfileMock,
  getMvpSkusMock,
  approvePvProfileMock,
} = vi.hoisted(() => ({
  listPvAdminResourcesMock: vi.fn(),
  createPvProfileMock: vi.fn(),
  updatePvProfileMock: vi.fn(),
  getMvpSkusMock: vi.fn(),
  approvePvProfileMock: vi.fn(),
}));

vi.mock("@/modules/pv/services/pv-admin.service", () => ({
  listPvAdminResources: listPvAdminResourcesMock,
  createPvProfile: createPvProfileMock,
  updatePvProfile: updatePvProfileMock,
  approvePvProfile: approvePvProfileMock,
  setPvProductPublished: vi.fn(),
  createPvIndustry: vi.fn(),
  updatePvIndustry: vi.fn(),
  createPvTag: vi.fn(),
  updatePvTag: vi.fn(),
  createPvRule: vi.fn(),
  updatePvRule: vi.fn(),
}));

vi.mock("@/modules/master-data/services/mvp-master.service", () => ({
  getMvpSkus: getMvpSkusMock,
  getMvpAgencies: vi.fn(),
  getMvpDefects: vi.fn(),
  getMvpProductCatalogs: vi.fn(),
  hasMvpSkuStock: vi.fn(),
  createMvpSku: vi.fn(),
  updateMvpSku: vi.fn(),
  setMvpSkuPublished: vi.fn(),
  createMvpAgency: vi.fn(),
  updateMvpAgency: vi.fn(),
  createMvpDefect: vi.fn(),
  updateMvpDefect: vi.fn(),
}));

import { PvProductCatalogPage } from "@/modules/pv/pages/PvProductCatalogPage";

const IMAGE_URL = "https://res.cloudinary.com/demo/image/upload/v1/pv/a.jpg";

const WITH_IMAGE: PvAdminProfile = {
  id: "33333333-3333-4333-8333-333333333333",
  sku_id: "11111111-1111-4111-8111-111111111111",
  sku_code: "SKU-PV-001",
  sku_name: "Máy khoan cầm tay",
  sku_status: "ACTIVE",
  display_name: "Máy khoan cầm tay HN",
  description: "Mô tả cho khách xem",
  sort_order: 7,
  published: true,
  industry_ids: [],
  tag_ids: [],
  images: [{ url: IMAGE_URL, alt_text: "Ảnh chính", is_primary: true }],
  version: 3,
};

const WITHOUT_IMAGE: PvAdminProfile = {
  ...WITH_IMAGE,
  id: "44444444-4444-4444-8444-444444444444",
  sku_id: "22222222-2222-4222-8222-222222222222",
  sku_code: "SKU-PV-002",
  sku_name: "Máy mài góc",
  display_name: "Máy mài góc HN",
  published: false,
  images: [],
};

function signInWith(permissionCodes: string[]) {
  useAuthStore.setState({
    isSuperAdmin: false,
    isProfileLoaded: true,
    isAuthenticated: true,
    permissionCodes,
  });
}

/**
 * MST-PV-01 — màn danh mục sản phẩm App PV.
 *
 * Hai thứ được khoá ở đây là hai thứ dễ vỡ trong im lặng nhất:
 *  1. ranh giới quyền pv.master.manage ↔ pv.publish (giống SCR-PV-ADM-01),
 *  2. `images` phải đi kèm payload khi lưu — thiếu nó thì ảnh vừa upload lên
 *     Cloudinary không bao giờ tới BE, và người dùng chỉ phát hiện khi mở lại.
 */
describe("MST-PV-01 · PvProductCatalogPage", () => {
  beforeEach(() => {
    listPvAdminResourcesMock
      .mockReset()
      .mockImplementation((resource: string) =>
        Promise.resolve({
          data:
            resource === "product-profiles" ? [WITH_IMAGE, WITHOUT_IMAGE] : [],
          meta: { current_page: 1, per_page: 20, total: 2, last_page: 1 },
        }),
      );
    createPvProfileMock.mockReset().mockResolvedValue(WITH_IMAGE);
    updatePvProfileMock.mockReset().mockResolvedValue(WITH_IMAGE);
    approvePvProfileMock
      .mockReset()
      .mockResolvedValue({ ...WITHOUT_IMAGE, published: true, version: 4 });
    getMvpSkusMock.mockReset().mockResolvedValue({ data: [], meta: {} });
  });

  it("shortens the visibility column header only while the sidebar is pinned", async () => {
    signInWith(["pv.master.manage", "pv.publish"]);
    const { unmount } = renderWithProviders(
      <PinnedSidebarContext.Provider value={true}>
        <PvProductCatalogPage />
      </PinnedSidebarContext.Provider>,
    );
    await screen.findByRole("table");
    expect(
      screen.getByRole("columnheader", { name: "Trạng thái" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("columnheader", { name: "Trạng thái hiển thị" }),
    ).not.toBeInTheDocument();
    unmount();

    renderWithProviders(
      <PinnedSidebarContext.Provider value={false}>
        <PvProductCatalogPage />
      </PinnedSidebarContext.Provider>,
    );
    await screen.findByRole("table");
    expect(
      screen.getByRole("columnheader", { name: "Trạng thái hiển thị" }),
    ).toBeInTheDocument();
  });

  it("offers hidden profiles including the current page, excludes published profiles, and saves with immediate publication", async () => {
    signInWith(["pv.master.manage", "pv.publish"]);
    const hidden = { ...WITHOUT_IMAGE, images: WITH_IMAGE.images };
    listPvAdminResourcesMock.mockImplementation(async (resource: string) => ({
      data: resource === "product-profiles" ? [WITH_IMAGE, hidden] : [],
      meta: { current_page: 1, per_page: 20, total: 2, last_page: 1 },
    }));
    renderWithProviders(<PvProductCatalogPage />);
    await screen.findByRole("table");
    fireEvent.click(screen.getByTestId("pv-catalog-add"));
    const picker = screen.getByRole("combobox", { name: /^SKU trong kho/ });
    fireEvent.mouseDown(picker);
    expect(
      await screen.findByRole("option", {
        name: `${hidden.sku_code} — ${hidden.sku_name}`,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("option", {
        name: `${WITH_IMAGE.sku_code} — ${WITH_IMAGE.sku_name}`,
      }),
    ).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("option", {
        name: `${hidden.sku_code} — ${hidden.sku_name}`,
      }),
    );
    expect(screen.getByRole("textbox", { name: /^Tên hiển thị/ })).toHaveValue(
      hidden.display_name,
    );
    expect(screen.getByRole("textbox", { name: "Mô tả" })).toHaveValue(
      hidden.description,
    );
    fireEvent.click(screen.getByTestId("pv-catalog-submit"));
    await waitFor(() =>
      expect(approvePvProfileMock).toHaveBeenCalledWith(
        hidden.sku_id,
        hidden.version,
        expect.objectContaining({
          display_name: hidden.display_name,
          description: hidden.description,
          images: hidden.images,
        }),
      ),
    );
    expect(createPvProfileMock).not.toHaveBeenCalled();
  });

  it("keeps the approval form open when the selected profile version is stale", async () => {
    signInWith(["pv.master.manage", "pv.publish"]);
    approvePvProfileMock.mockRejectedValue(
      createMockAxiosError({
        status: 412,
        data: {
          success: false,
          error_code: "STALE_VERSION",
          message: "Hồ sơ đã thay đổi. Vui lòng tải lại.",
        },
      }),
    );
    renderWithProviders(<PvProductCatalogPage />);
    await screen.findByRole("table");
    fireEvent.click(screen.getByTestId("pv-catalog-add"));
    fireEvent.mouseDown(
      screen.getByRole("combobox", { name: /^SKU trong kho/ }),
    );
    fireEvent.click(
      await screen.findByRole("option", {
        name: `${WITHOUT_IMAGE.sku_code} — ${WITHOUT_IMAGE.sku_name}`,
      }),
    );
    fireEvent.click(screen.getByTestId("pv-catalog-submit"));
    await waitFor(() => expect(approvePvProfileMock).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.getByTestId("pv-catalog-submit")).toBeEnabled(),
    );
    expect(screen.getByRole("textbox", { name: /^Tên hiển thị/ })).toHaveValue(
      WITHOUT_IMAGE.display_name,
    );
    expect(screen.getByTestId("pv-catalog-submit")).toBeEnabled();
    expect(createPvProfileMock).not.toHaveBeenCalled();
  });

  it("refreshes SKU eligibility when reopening the add form despite the master cache", async () => {
    signInWith(["pv.master.manage", "pv.publish"]);
    const client = new QueryClient({
      defaultOptions: {
        queries: { staleTime: 600000, retry: false, gcTime: 0 },
      },
    });
    let claimed = false;
    listPvAdminResourcesMock.mockImplementation(
      async (resource: string, params: Record<string, string> = {}) => ({
        data:
          resource !== "product-profiles"
            ? []
            : params.sku_status === "ACTIVE"
              ? claimed
                ? []
                : [WITHOUT_IMAGE]
              : [WITH_IMAGE, WITHOUT_IMAGE],
        meta: {},
      }),
    );
    const view = renderWithProviders(
      <QueryClientProvider client={client}>
        <PvProductCatalogPage />
      </QueryClientProvider>,
    );
    try {
      await screen.findByRole("table");
      fireEvent.click(screen.getByTestId("pv-catalog-add"));
      fireEvent.mouseDown(
        screen.getByRole("combobox", { name: /^SKU trong kho/ }),
      );
      expect(
        await screen.findByRole("option", {
          name: `${WITHOUT_IMAGE.sku_code} — ${WITHOUT_IMAGE.sku_name}`,
        }),
      ).toBeInTheDocument();
      fireEvent.keyDown(
        screen.getByRole("combobox", { name: /^SKU trong kho/ }),
        { key: "Escape" },
      );
      fireEvent.click(screen.getByRole("button", { name: "Hủy" }));
      claimed = true;
      fireEvent.click(screen.getByTestId("pv-catalog-add"));
      fireEvent.mouseDown(
        screen.getByRole("combobox", { name: /^SKU trong kho/ }),
      );
      await waitFor(() =>
        expect(
          screen.queryByRole("option", {
            name: `${WITHOUT_IMAGE.sku_code} — ${WITHOUT_IMAGE.sku_name}`,
          }),
        ).not.toBeInTheDocument(),
      );
    } finally {
      view.unmount();
      client.clear();
    }
  });

  it("uses the compact header on tablet widths even when the sidebar is not pinned", async () => {
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query.includes("max-width") && query.includes("979.98"),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as typeof window.matchMedia;

    try {
      signInWith(["pv.master.manage", "pv.publish"]);
      renderWithProviders(
        <PinnedSidebarContext.Provider value={false}>
          <PvProductCatalogPage />
        </PinnedSidebarContext.Provider>,
      );
      await screen.findByRole("table");
      expect(
        screen.getByRole("columnheader", { name: "Trạng thái" }),
      ).toBeInTheDocument();
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });

  it.each([false, true])(
    "caps name at 255 and description at 500 characters (editing: %s)",
    async (editing) => {
      const user = userEvent.setup();
      signInWith(["pv.master.manage", "pv.publish"]);
      renderWithProviders(<PvProductCatalogPage />);
      if (editing)
        await user.click((await screen.findAllByTestId("pv-catalog-edit"))[0]);
      else await user.click(screen.getByTestId("pv-catalog-add"));
      const name = await screen.findByRole("textbox", {
        name: /^Tên hiển thị/,
      });
      expect(name).toHaveAttribute("maxlength", "255");
      await user.clear(name);
      await user.click(name);
      await user.paste("N".repeat(256));
      expect(name).toHaveValue("N".repeat(255));
      const description = screen.getByRole("textbox", {
        name: "Mô tả",
      });
      expect(description).toHaveAttribute("maxlength", "500");
      await user.clear(description);
      await user.click(description);
      await user.paste("D".repeat(501));
      expect(description).toHaveValue("D".repeat(500));
    },
  );

  it("keeps the product filters while omitting the marked heading, description, and buttons", async () => {
    signInWith(["pv.master.manage", "pv.publish"]);
    renderWithProviders(<PvProductCatalogPage />);

    expect(await screen.findByTestId("pv-catalog-search")).toBeInTheDocument();
    expect(
      screen.getByTestId("pv-catalog-industry-filter"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("pv-catalog-published-filter"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Quản lý danh mục sản phẩm hiển thị trên App Preview"),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Danh sách sản phẩm")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Cập nhật danh sách sản phẩm" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Áp dụng" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Đặt lại" }),
    ).not.toBeInTheDocument();
  });

  it("vẽ lưới thẻ sản phẩm kèm ảnh đại diện", async () => {
    signInWith(["pv.master.manage", "pv.publish"]);

    renderWithProviders(<PvProductCatalogPage />);

    // Màn mở ra ở Dạng ngang, lưới thẻ nằm sau một cú bấm.
    fireEvent.click(screen.getByRole("button", { name: "Bộ lọc" }));
    fireEvent.click(await screen.findByTestId("pv-catalog-view-card"));

    const cards = await screen.findAllByTestId("pv-catalog-card");
    expect(cards).toHaveLength(2);
    expect(screen.getByAltText("Ảnh chính")).toBeInTheDocument();
    // Sản phẩm chưa có ảnh vẫn lên lưới, kèm nhãn thay cho ảnh trống.
    expect(screen.getByTestId("pv-catalog-card-no-image")).toBeInTheDocument();
    // Tên dài phải nằm trong khung cắt 2 dòng và nút Sửa vẫn hiện trong thẻ.
    const firstName = within(cards[0]).getByText(WITH_IMAGE.display_name);
    expect(firstName).toHaveClass("pv-catalog-card-name");
    expect(firstName).toHaveAttribute("title", WITH_IMAGE.display_name);
    expect(within(cards[0]).getByTestId("pv-catalog-edit")).toBeInTheDocument();
  });

  /**
   * Yêu cầu người dùng 07/09/2026: màn này chỉ có một kiểu hiển thị (lưới thẻ),
   * và vào trang phải mở sẵn ở DẠNG NGANG.
   *
   * Khoá luôn cả hai chiều đổi: dạng ngang phải cho ĐÚNG tập sản phẩm đang xem,
   * công tắc công bố / nút Sửa vẫn dùng được ở đó — nếu không thì đổi kiểu hiển
   * thị lại mất thao tác.
   */
  it("mở trang ở Dạng ngang, đổi qua Dạng hộp thì hiện lưới thẻ", async () => {
    signInWith(["pv.master.manage", "pv.publish"]);

    renderWithProviders(<PvProductCatalogPage />);

    const table = await screen.findByRole("table");
    expect(screen.getByTestId("pv-catalog-table")).toBeInTheDocument();
    expect(screen.queryByTestId("pv-catalog-grid")).not.toBeInTheDocument();
    // Hai sản phẩm của fixture, không rơi rớt dòng nào khi đổi kiểu hiển thị.
    expect(within(table).getByText("Máy khoan cầm tay HN")).toBeInTheDocument();
    expect(within(table).getByText("Máy mài góc HN")).toBeInTheDocument();
    expect(within(table).getByAltText("Ảnh chính")).toBeInTheDocument();
    expect(
      screen.queryByTestId("pv-catalog-publish-switch"),
    ).not.toBeInTheDocument();
    expect(screen.getAllByTestId("pv-catalog-edit")).toHaveLength(2);

    fireEvent.click(screen.getByRole("button", { name: "Bộ lọc" }));
    fireEvent.click(screen.getByTestId("pv-catalog-view-card"));
    expect(await screen.findByTestId("pv-catalog-grid")).toBeInTheDocument();
    expect(screen.queryByTestId("pv-catalog-table")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("pv-catalog-view-table"));
    expect(await screen.findByTestId("pv-catalog-table")).toBeInTheDocument();
    expect(screen.queryByTestId("pv-catalog-grid")).not.toBeInTheDocument();
  });

  it("người chỉ có pv.master.manage không bật/tắt được hiển thị", async () => {
    signInWith(["pv.master.manage"]);

    renderWithProviders(<PvProductCatalogPage />);
    expect(screen.getByTestId("pv-catalog-add")).toBeDisabled();

    const editButtons = await screen.findAllByTestId("pv-catalog-edit");
    fireEvent.click(editButtons[0]);
    expect(screen.getByTestId("pv-catalog-publish-switch")).toBeDisabled();
  });

  it("người chỉ có pv.publish không thêm được sản phẩm", async () => {
    signInWith(["pv.publish"]);

    renderWithProviders(<PvProductCatalogPage />);

    await waitFor(() =>
      expect(screen.getByTestId("pv-catalog-add")).toBeDisabled(),
    );
  });

  /**
   * Hồi quy chính của tính năng: sửa sản phẩm phải gửi `images` (kể cả khi
   * người dùng không đụng tới ảnh) để BE ghi lại đúng danh sách đang hiển thị
   * trên form, thay vì bỏ khoá đi và giữ nguyên ảnh cũ một cách ngầm định.
   */
  it("lưu sản phẩm gửi kèm danh sách ảnh", async () => {
    signInWith(["pv.master.manage", "pv.publish"]);

    renderWithProviders(<PvProductCatalogPage />);

    const editButtons = await screen.findAllByTestId("pv-catalog-edit");
    fireEvent.click(editButtons[0]);

    expect(await screen.findByTestId("pv-image-list")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("pv-catalog-submit"));

    await waitFor(() => expect(updatePvProfileMock).toHaveBeenCalledTimes(1));
    const [, version, payload] = updatePvProfileMock.mock.calls[0];
    expect(version).toBe(WITH_IMAGE.version);
    expect(payload.images).toEqual([
      { url: IMAGE_URL, alt_text: "Ảnh chính", is_primary: true },
    ]);
    // Form không còn ô "Thứ tự hiển thị", nhưng giá trị cũ phải đi nguyên vẹn
    // xuống BE — gửi 0 là xáo lại thứ tự hiển thị của cả danh mục App PV.
    expect(payload.sort_order).toBe(WITH_IMAGE.sort_order);
  });

  it("hiện giá kho chỉ đọc, chép sang giá App PV và gửi app_price khi lưu", async () => {
    signInWith(["pv.master.manage", "pv.publish"]);
    listPvAdminResourcesMock.mockImplementation((resource: string) =>
      Promise.resolve({
        data:
          resource === "product-profiles"
            ? [{ ...WITH_IMAGE, warehouse_price: 1250000, app_price: null }]
            : [],
        meta: { current_page: 1, per_page: 20, total: 1, last_page: 1 },
      }),
    );

    renderWithProviders(<PvProductCatalogPage />);
    fireEvent.click((await screen.findAllByTestId("pv-catalog-edit"))[0]);

    const warehouse = within(
      await screen.findByTestId("pv-catalog-warehouse-price"),
    ).getByRole("textbox");
    expect(warehouse).toBeDisabled();
    expect((warehouse as HTMLInputElement).value).toMatch(/1\.250\.000/);

    const appPrice = screen.getByTestId("pv-catalog-app-price");
    expect((appPrice as HTMLInputElement).value).toBe("");
    fireEvent.click(screen.getByTestId("pv-catalog-use-warehouse-price"));
    expect((appPrice as HTMLInputElement).value).toBe("1.250.000");
    fireEvent.change(appPrice, { target: { value: "990.000" } });

    fireEvent.click(screen.getByTestId("pv-catalog-submit"));
    await waitFor(() => expect(updatePvProfileMock).toHaveBeenCalledTimes(1));
    expect(updatePvProfileMock.mock.calls[0][2].app_price).toBe(990000);
  });

  it("không còn ô Thứ tự hiển thị trên form", async () => {
    signInWith(["pv.master.manage", "pv.publish"]);

    renderWithProviders(<PvProductCatalogPage />);

    fireEvent.click(await screen.findByTestId("pv-catalog-add"));

    await waitFor(() =>
      expect(screen.getByTestId("pv-catalog-sku-picker")).toBeVisible(),
    );
    expect(screen.queryByLabelText(/thứ tự hiển thị/i)).not.toBeInTheDocument();
  });

  /** Không chọn SKU thì không được gọi API — BE sẽ trả 422 cho payload rỗng. */
  it("thêm sản phẩm mà chưa chọn SKU thì báo lỗi tại ô, không gọi API", async () => {
    signInWith(["pv.master.manage", "pv.publish"]);

    renderWithProviders(<PvProductCatalogPage />);

    fireEvent.click(await screen.findByTestId("pv-catalog-add"));
    fireEvent.click(await screen.findByTestId("pv-catalog-submit"));

    expect(
      await screen.findByText(/chọn sku cần đưa lên app pv/i),
    ).toBeInTheDocument();
    expect(createPvProfileMock).not.toHaveBeenCalled();
  });

  /**
   * Ô ảnh phải LUÔN có vùng tải lên: ảnh đi qua API của hệ thống nên không còn
   * cấu hình bên thứ ba nào để thiếu. Ô dán URL vẫn giữ cho ảnh sẵn trên CDN khác.
   */
  it("ô ảnh luôn có vùng tải lên và ô dán URL", async () => {
    signInWith(["pv.master.manage", "pv.publish"]);

    renderWithProviders(<PvProductCatalogPage />);

    fireEvent.click(await screen.findByTestId("pv-catalog-add"));

    expect(await screen.findByTestId("pv-image-dropzone")).toBeInTheDocument();
    expect(
      screen.getByLabelText(/hoặc dán url ảnh có sẵn/i),
    ).toBeInTheDocument();
  });
});
