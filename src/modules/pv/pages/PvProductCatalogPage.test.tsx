import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useLocation } from "react-router-dom";
import {
  cleanupCreatedQueryClients,
  renderWithProviders,
} from "@/test/test-utils";
import { createMockAxiosError } from "@/shared/api/api-error";
import { useAuthStore } from "@/shared/store/auth.store";
import { useLanguageStore } from "@/shared/i18n/language.store";
import type { PvAdminProfile } from "@/modules/pv/types/pv.types";

const api = vi.hoisted(() => ({
  listPvAdminResources: vi.fn(),
  setPvProductPublished: vi.fn(),
  updatePvProfile: vi.fn(),
  approvePvProfile: vi.fn(),
  createPvProfile: vi.fn(),
  createPvIndustry: vi.fn(),
  updatePvIndustry: vi.fn(),
  createPvTag: vi.fn(),
  updatePvTag: vi.fn(),
  createPvRule: vi.fn(),
  updatePvRule: vi.fn(),
}));
vi.mock("@/modules/pv/services/pv-admin.service", () => api);
vi.mock("@/modules/pv/services/pv-image.service", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/modules/pv/services/pv-image.service")
  >()),
  importPvProductImage: vi.fn(),
}));

import { PvProductCatalogPage } from "@/modules/pv/pages/PvProductCatalogPage";
import { importPvProductImage } from "@/modules/pv/services/pv-image.service";

const IMAGE = {
  url: "https://res.cloudinary.com/demo/image/upload/v1/pv/a.jpg",
  alt_text: "Ảnh chính",
  is_primary: true,
};
const make = (index: number, patch: Partial<PvAdminProfile> = {}) =>
  ({
    id: `profile-${index}`,
    sku_id: `sku-${index}`,
    sku_code: `SP-${String(index).padStart(3, "0")}`,
    sku_name: `Tên kho ${index}`,
    sku_status: "ACTIVE",
    display_name: `Sản phẩm ${index}`,
    description: `Mô tả ${index}`,
    sort_order: 7,
    published: false,
    industry_ids: [],
    tag_ids: [],
    images: [],
    app_price: null,
    warehouse_price: null,
    version: 3,
    ...patch,
  }) as PvAdminProfile;

const SHOWN = make(1, {
  published: true,
  industry_ids: ["tools"],
  images: [IMAGE],
  app_price: 990000,
  warehouse_price: 1250000,
});
const HIDDEN = make(2);

/** Dữ liệu giả của BE: lọc và phân trang như API thật, có 12 sản phẩm. */
let db: PvAdminProfile[];

function list(resource: string, params: Record<string, string> = {}) {
  if (resource !== "product-profiles") {
    const data =
      resource === "industries"
        ? [{ id: "tools", code: "TOOLS", name: "Dụng cụ", status: "ACTIVE" }]
        : [];
    return Promise.resolve({ data, meta: { total: data.length } });
  }
  const published =
    params.published && ["true", "1"].includes(String(params.published));
  const found = db.filter(
    (row) =>
      (!params.published || row.published === published) &&
      (!params.industry_id || row.industry_ids.includes(params.industry_id)) &&
      (!params.keyword ||
        `${row.display_name} ${row.sku_code}`.includes(params.keyword)),
  );
  const page = Number(params.page ?? 1);
  const size = Number(params.per_page ?? 10);
  return Promise.resolve({
    data: found.slice((page - 1) * size, page * size),
    meta: {
      current_page: page,
      per_page: size,
      total: found.length,
      last_page: Math.max(1, Math.ceil(found.length / size)),
    },
  });
}

/** Ghi vào dữ liệu giả với kiểm tra phiên bản như If-Match của BE. */
function publish(skuId: string, published: boolean, version: number) {
  const row = db.find((item) => item.sku_id === skuId)!;
  if (row.version !== version) return Promise.reject(httpError(412, "Cũ"));
  db = db.map((item) =>
    item.sku_id === skuId ? { ...item, published, version: version + 1 } : item,
  );
  return Promise.resolve({
    published_to_app: published,
    pv_profile_version: version + 1,
  });
}

const httpError = (status: number, message: string) =>
  createMockAxiosError({
    status,
    data: { success: false, error_code: `E${status}`, message },
  });

function signIn(permissionCodes = ["pv.master.manage", "pv.publish"]) {
  useAuthStore.setState({
    isSuperAdmin: false,
    isProfileLoaded: true,
    isAuthenticated: true,
    permissionCodes,
  });
}

const lastQuery = () =>
  api.listPvAdminResources.mock.calls
    .filter(([resource]) => resource === "product-profiles")
    .at(-1)?.[1];
const search = () =>
  screen.getByRole("textbox", { name: "Tên hoặc mã sản phẩm" });
const rowOf = (row: PvAdminProfile) =>
  screen.getByRole("button", { name: row.sku_code }).closest("tr")!;
const submit = () => screen.getByTestId("pv-catalog-submit");

async function open() {
  renderWithProviders(<PvProductCatalogPage />);
  await screen.findByText(SHOWN.display_name);
}
async function openDrawer(row: PvAdminProfile) {
  await open();
  fireEvent.click(within(rowOf(row)).getByTestId("pv-catalog-edit"));
  return screen.findByRole("dialog");
}
async function chooseFilter(testId: string, label: string) {
  fireEvent.mouseDown(within(screen.getByTestId(testId)).getByRole("combobox"));
  fireEvent.click(await screen.findByRole("option", { name: label }));
}

function LocationProbe() {
  return <output aria-label="Đường dẫn">{useLocation().pathname}</output>;
}

beforeEach(() => {
  signIn();
  useLanguageStore.setState({ language: "vi" });
  window.localStorage.clear();
  db = [
    SHOWN,
    HIDDEN,
    ...Array.from({ length: 10 }, (_, index) => make(index + 3)),
  ];
  api.listPvAdminResources.mockReset().mockImplementation(list);
  api.setPvProductPublished.mockReset().mockImplementation(publish);
  api.updatePvProfile.mockReset().mockImplementation((id, version, payload) =>
    Promise.resolve({
      ...db.find((row) => row.id === id),
      ...payload,
      version: version + 1,
    }),
  );
  api.approvePvProfile
    .mockReset()
    .mockResolvedValue({ ...HIDDEN, published: true, version: 4 });
});
afterEach(() => {
  cleanup();
  cleanupCreatedQueryClients();
});

describe("MST-PV-01 · danh sách", () => {
  it("hiện ảnh, mã, nhóm, giá App kèm giá kho và công tắc theo trạng thái", async () => {
    await open();
    const shown = rowOf(SHOWN);
    expect(within(shown).getByAltText("Ảnh chính")).toBeInTheDocument();
    expect(await within(shown).findByText("Dụng cụ")).toBeInTheDocument();
    expect(within(shown).getByText(/990\.000/)).toBeInTheDocument();
    expect(within(shown).getByText(/Giá kho: 1\.250\.000/)).toBeInTheDocument();
    expect(within(shown).getByRole("switch")).toBeChecked();

    const hidden = rowOf(HIDDEN);
    expect(
      within(hidden).getByRole("img", { name: "Chưa có ảnh" }),
    ).toBeInTheDocument();
    expect(within(hidden).getByText("Liên hệ")).toBeInTheDocument();
    expect(within(hidden).getByText("Chưa có giá kho")).toBeInTheDocument();
    expect(within(hidden).getByRole("switch")).not.toBeChecked();
    expect(screen.getByText("Hiển thị 1 – 10 / 12 sản phẩm")).toBeVisible();
    // Trạng thái là ô lọc, không còn dãy tab.
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
  });

  it("thay ảnh hỏng bằng ô máy ảnh có chú thích", async () => {
    await open();
    fireEvent.error(screen.getByAltText("Ảnh chính"));
    expect(
      screen.getByRole("img", { name: "Ảnh không tải được" }),
    ).toBeInTheDocument();
  });

  it("mở trang xem trước App PV", async () => {
    renderWithProviders(
      <>
        <PvProductCatalogPage />
        <LocationProbe />
      </>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Xem trước App PV" }));
    expect(screen.getByLabelText("Đường dẫn")).toHaveTextContent(/^\/pv$/);
  });

  it("lọc theo từ khóa, nhóm, trạng thái trên toàn bộ sản phẩm và về trang 1", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Go to page 2" }));
    await waitFor(() => expect(lastQuery()).toMatchObject({ page: "2" }));

    await chooseFilter("pv-catalog-industry-filter", "Dụng cụ");
    await waitFor(() =>
      expect(lastQuery()).toMatchObject({ industry_id: "tools", page: "1" }),
    );
    expect(
      await screen.findByText("Hiển thị 1 – 1 / 1 sản phẩm"),
    ).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Xóa lọc" }));
    await chooseFilter("pv-catalog-published-filter", "Đang ẩn");
    await waitFor(() =>
      expect(lastQuery()).toMatchObject({
        industry_id: "",
        published: "false",
      }),
    );
    expect(
      await screen.findByText("Hiển thị 1 – 10 / 11 sản phẩm"),
    ).toBeVisible();

    fireEvent.change(search(), { target: { value: "không có" } });
    expect(
      await screen.findByText("Không có sản phẩm khớp điều kiện lọc"),
    ).toBeVisible();
    expect(lastQuery()).toMatchObject({ keyword: "không có", page: "1" });
  });

  it("báo lỗi tải và tải lại được", async () => {
    let failed = false;
    api.listPvAdminResources.mockImplementation((resource, params) => {
      if (resource === "product-profiles" && !failed) {
        failed = true;
        return Promise.reject(httpError(422, "Hỏng"));
      }
      return list(resource, params);
    });
    renderWithProviders(<PvProductCatalogPage />);
    fireEvent.click(await screen.findByRole("button", { name: /Thử lại/i }));
    expect(await screen.findByText(SHOWN.display_name)).toBeInTheDocument();
  });

  it("công tắc trên dòng lưu ngay với đúng phiên bản, không mở ngăn sửa", async () => {
    await open();
    fireEvent.click(within(rowOf(HIDDEN)).getByRole("switch"));
    await waitFor(() =>
      expect(api.setPvProductPublished).toHaveBeenCalledExactlyOnceWith(
        HIDDEN.sku_id,
        true,
        HIDDEN.version,
      ),
    );
    await waitFor(() => {
      expect(within(rowOf(HIDDEN)).getByRole("switch")).toBeChecked();
      expect(within(rowOf(HIDDEN)).getByRole("switch")).toBeEnabled();
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    // Lần bấm sau phải dùng phiên bản mới.
    fireEvent.click(within(rowOf(HIDDEN)).getByRole("switch"));
    await waitFor(() =>
      expect(api.setPvProductPublished).toHaveBeenLastCalledWith(
        HIDDEN.sku_id,
        false,
        HIDDEN.version + 1,
      ),
    );
  });

  it.each([412, 428, 422])(
    "công tắc bị từ chối (%s) thì về trạng thái cũ và không tự gửi lại",
    async (status) => {
      api.setPvProductPublished.mockRejectedValue(httpError(status, "Lỗi"));
      await open();
      fireEvent.click(within(rowOf(HIDDEN)).getByRole("switch"));
      await waitFor(() =>
        expect(within(rowOf(HIDDEN)).getByRole("switch")).toBeEnabled(),
      );
      expect(within(rowOf(HIDDEN)).getByRole("switch")).not.toBeChecked();
      expect(api.setPvProductPublished).toHaveBeenCalledTimes(1);
    },
  );
});

describe("MST-PV-01 · bật tắt hàng loạt", () => {
  const check = (row: PvAdminProfile) =>
    fireEvent.click(
      screen.getByRole("checkbox", { name: `Chọn ${row.display_name}` }),
    );
  const button = (name: string) => screen.getByRole("button", { name });

  it("chỉ gửi sản phẩm chưa ở trạng thái đích, không hỏi lại khi đều đang thấy", async () => {
    await open();
    expect(screen.queryByTestId("pv-catalog-bulk")).not.toBeInTheDocument();
    check(SHOWN);
    check(HIDDEN);
    expect(screen.getByText("Đã chọn 2 sản phẩm")).toBeVisible();
    fireEvent.click(button("Hiển thị trên App"));
    await waitFor(() =>
      expect(screen.queryByTestId("pv-catalog-bulk")).not.toBeInTheDocument(),
    );
    expect(api.setPvProductPublished.mock.calls).toEqual([
      [HIDDEN.sku_id, true, HIDDEN.version],
    ]);
    expect(within(rowOf(HIDDEN)).getByRole("switch")).toBeChecked();
  });

  it("chọn cả danh sách đang lọc gồm trang khác, hỏi lại rồi mới đổi", async () => {
    await open();
    fireEvent.click(screen.getByRole("checkbox", { name: "Chọn cả trang" }));
    expect(screen.getByText("Đã chọn 10 sản phẩm")).toBeVisible();
    fireEvent.click(button("Chọn cả 12 sản phẩm đang lọc"));
    expect(await screen.findByText("Đã chọn 12 sản phẩm")).toBeVisible();

    fireEvent.click(button("Hiển thị trên App"));
    let dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Hiển thị 11 sản phẩm trên App PV?");
    fireEvent.click(within(dialog).getByRole("button", { name: "Hủy" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(api.setPvProductPublished).not.toHaveBeenCalled();

    fireEvent.click(button("Hiển thị trên App"));
    dialog = await screen.findByRole("dialog");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Hiển thị trên App" }),
    );
    await waitFor(() => expect(db.every((row) => row.published)).toBe(true));
    expect(api.setPvProductPublished).toHaveBeenCalledTimes(11);
  });

  it("bỏ kết quả chọn cả khi bộ lọc đã đổi trong lúc đang tải", async () => {
    await open();
    check(HIDDEN);
    let finish!: () => void;
    api.listPvAdminResources.mockImplementation((resource, params) =>
      params?.per_page === 100
        ? new Promise((resolve) => {
            finish = () => resolve(list(resource, params));
          })
        : list(resource, params),
    );
    fireEvent.click(button("Chọn cả 12 sản phẩm đang lọc"));
    await chooseFilter("pv-catalog-published-filter", "Đang hiển thị");
    await act(async () => finish());
    expect(screen.queryByTestId("pv-catalog-bulk")).not.toBeInTheDocument();
  });

  it("lỗi một sản phẩm không chặn sản phẩm còn lại, phiên bản mới dùng ngay", async () => {
    await open();
    check(HIDDEN);
    check(db[2]);
    check(db[3]);
    // Bật riêng một dòng đã chọn rồi ẩn cả nhóm: phải gửi phiên bản vừa tăng.
    fireEvent.click(within(rowOf(HIDDEN)).getByRole("switch"));
    fireEvent.click(within(rowOf(db[3])).getByRole("switch"));
    await waitFor(() => {
      expect(within(rowOf(HIDDEN)).getByRole("switch")).toBeEnabled();
      expect(within(rowOf(db[3])).getByRole("switch")).toBeEnabled();
    });
    api.setPvProductPublished
      .mockReset()
      .mockImplementation((id, on, version) =>
        id === HIDDEN.sku_id
          ? Promise.reject(httpError(422, "Không được"))
          : publish(id, on, version),
      );
    fireEvent.click(button("Ẩn khỏi App"));
    await waitFor(() =>
      expect(screen.queryByTestId("pv-catalog-bulk")).not.toBeInTheDocument(),
    );
    expect(api.setPvProductPublished.mock.calls).toEqual([
      [HIDDEN.sku_id, false, 4],
      [db[3].sku_id, false, 4],
    ]);
    expect(db[1].published).toBe(true);
    expect(db[3].published).toBe(false);
  });

  it("chạm giới hạn số lượt thì chờ rồi làm tiếp; mất quyền thì dừng", async () => {
    await open();
    check(HIDDEN);
    check(db[2]);
    const limited = Object.assign(httpError(429, "Nhanh quá"), {
      _retryAfterSeconds: 0.01,
    });
    api.setPvProductPublished.mockRejectedValueOnce(limited);
    fireEvent.click(button("Hiển thị trên App"));
    await waitFor(() =>
      expect(screen.queryByTestId("pv-catalog-bulk")).not.toBeInTheDocument(),
    );
    expect(api.setPvProductPublished).toHaveBeenCalledTimes(3);
    expect(db[1].published && db[2].published).toBe(true);

    check(HIDDEN);
    check(db[2]);
    api.setPvProductPublished
      .mockClear()
      .mockRejectedValueOnce(httpError(403, "Không có quyền"));
    fireEvent.click(button("Ẩn khỏi App"));
    await waitFor(() =>
      expect(screen.queryByTestId("pv-catalog-bulk")).not.toBeInTheDocument(),
    );
    expect(api.setPvProductPublished).toHaveBeenCalledTimes(1);
  });

  it("ẩn hết trang cuối thì lùi về trang còn sản phẩm", async () => {
    db = db.map((row) => ({ ...row, published: true }));
    await open();
    await chooseFilter("pv-catalog-published-filter", "Đang hiển thị");
    await waitFor(() =>
      expect(lastQuery()).toMatchObject({ published: "true" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Go to page 2" }));
    await screen.findByText("Hiển thị 11 – 12 / 12 sản phẩm");
    fireEvent.click(screen.getByRole("checkbox", { name: "Chọn cả trang" }));
    fireEvent.click(button("Ẩn khỏi App"));
    expect(
      await screen.findByText("Hiển thị 1 – 10 / 10 sản phẩm"),
    ).toBeVisible();
  });
});

describe("MST-PV-01 · quyền", () => {
  it("chỉ có quyền sửa: không đổi được hiển thị, không chọn hàng loạt, không thêm", async () => {
    signIn(["pv.master.manage"]);
    await openDrawer(SHOWN);
    expect(screen.getByTestId("pv-catalog-publish-switch")).toBeDisabled();
    expect(
      screen.getByRole("textbox", { name: /^Tên hiển thị/ }),
    ).toBeEnabled();
    expect(screen.getAllByTestId("pv-catalog-row-switch")[0]).toBeDisabled();
    expect(screen.getByTestId("pv-catalog-add")).toBeDisabled();
    expect(
      screen.queryByRole("checkbox", { name: "Chọn cả trang", hidden: true }),
    ).not.toBeInTheDocument();
  });

  it("chỉ có quyền hiển thị: đổi được công tắc, khóa phần thông tin", async () => {
    signIn(["pv.publish"]);
    await openDrawer(SHOWN);
    expect(
      screen.getByRole("textbox", { name: /^Tên hiển thị/ }),
    ).toBeDisabled();
    expect(screen.getByTestId("pv-catalog-add")).toBeDisabled();
    fireEvent.click(screen.getByTestId("pv-catalog-publish-switch"));
    fireEvent.click(submit());
    await waitFor(() =>
      expect(api.setPvProductPublished).toHaveBeenCalledExactlyOnceWith(
        SHOWN.sku_id,
        false,
        SHOWN.version,
      ),
    );
    expect(api.updatePvProfile).not.toHaveBeenCalled();
  });
});

describe("MST-PV-01 · ngăn sửa", () => {
  it("mở từ bất kỳ đâu trên dòng, chưa đổi gì thì không lưu được", async () => {
    await open();
    fireEvent.click(screen.getByText(SHOWN.display_name));
    expect(
      await screen.findByRole("textbox", { name: /^Tên hiển thị/ }),
    ).toHaveValue(SHOWN.display_name);
    expect(submit()).toBeDisabled();
  });

  it("gửi đủ ảnh, thứ tự cũ và giá mới kèm phiên bản khi lưu", async () => {
    await openDrawer(SHOWN);
    const price = screen.getByTestId("pv-catalog-app-price");
    expect(price).toHaveValue("990.000");
    expect(screen.getByTestId("pv-catalog-warehouse-price")).toHaveTextContent(
      "1.250.000",
    );
    fireEvent.click(screen.getByTestId("pv-catalog-use-warehouse-price"));
    expect(price).toHaveValue("1.250.000");
    fireEvent.change(price, { target: { value: "0880.000 đ" } });
    expect(price).toHaveValue("880.000");
    fireEvent.click(submit());
    await waitFor(() => expect(api.updatePvProfile).toHaveBeenCalledTimes(1));
    expect(api.updatePvProfile).toHaveBeenCalledWith(SHOWN.id, SHOWN.version, {
      display_name: SHOWN.display_name,
      description: SHOWN.description,
      sort_order: 7,
      industry_ids: ["tools"],
      tag_ids: [],
      images: [IMAGE],
      app_price: 880000,
    });
    expect(api.setPvProductPublished).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("xóa giá thì gửi null để khách thấy Liên hệ", async () => {
    await openDrawer(SHOWN);
    fireEvent.change(screen.getByTestId("pv-catalog-app-price"), {
      target: { value: "" },
    });
    fireEvent.click(submit());
    await waitFor(() => expect(api.updatePvProfile).toHaveBeenCalled());
    expect(api.updatePvProfile.mock.calls[0][2].app_price).toBeNull();
  });

  it("đổi thông tin và hiển thị cùng lúc: hiển thị dùng phiên bản vừa lưu, lỗi thì chỉ gửi lại phần còn thiếu", async () => {
    await openDrawer(SHOWN);
    fireEvent.change(screen.getByRole("textbox", { name: /^Tên hiển thị/ }), {
      target: { value: "Tên mới" },
    });
    fireEvent.click(screen.getByTestId("pv-catalog-publish-switch"));
    api.setPvProductPublished
      .mockReset()
      .mockRejectedValueOnce(httpError(422, "Không được"))
      .mockResolvedValue({ published_to_app: false, pv_profile_version: 5 });
    fireEvent.click(submit());
    await waitFor(() =>
      expect(api.setPvProductPublished).toHaveBeenCalledWith(
        SHOWN.sku_id,
        false,
        4,
      ),
    );
    await waitFor(() => expect(submit()).toBeEnabled());
    fireEvent.click(submit());
    await waitFor(() =>
      expect(api.setPvProductPublished).toHaveBeenCalledTimes(2),
    );
    expect(api.updatePvProfile).toHaveBeenCalledTimes(1);
  });

  it("chặn tên trống và giới hạn độ dài tên, mô tả", async () => {
    const user = userEvent.setup();
    await openDrawer(SHOWN);
    const name = screen.getByRole("textbox", { name: /^Tên hiển thị/ });
    await user.clear(name);
    await user.click(submit());
    expect(screen.getByText("Nhập tên hiển thị")).toBeVisible();
    expect(api.updatePvProfile).not.toHaveBeenCalled();
    await user.click(name);
    await user.paste("N".repeat(256));
    expect(name).toHaveValue("N".repeat(255));
    const description = screen.getByRole("textbox", { name: "Mô tả" });
    await user.clear(description);
    await user.click(description);
    await user.paste("D".repeat(501));
    expect(description).toHaveValue("D".repeat(500));
  });

  it("người khác vừa sửa thì giữ nguyên phần đang gõ và tải lại danh sách", async () => {
    api.updatePvProfile.mockRejectedValue(httpError(412, "Cũ"));
    await openDrawer(SHOWN);
    const name = screen.getByRole("textbox", { name: /^Tên hiển thị/ });
    fireEvent.change(name, { target: { value: "Tên mới" } });
    const calls = api.listPvAdminResources.mock.calls.length;
    fireEvent.click(submit());
    await waitFor(() =>
      expect(api.listPvAdminResources.mock.calls.length).toBeGreaterThan(calls),
    );
    expect(name).toHaveValue("Tên mới");
  });

  it("hủy tải ảnh ngay khi đóng và không lẫn sang sản phẩm mở sau", async () => {
    let finish!: (value: { url: string }) => void;
    let signal!: AbortSignal;
    vi.mocked(importPvProductImage).mockImplementation((_url, options) => {
      signal = options!.signal!;
      return new Promise((resolve) => {
        finish = resolve as typeof finish;
      });
    });
    await openDrawer(SHOWN);
    fireEvent.change(
      screen.getByRole("textbox", { name: "Hoặc dán URL ảnh có sẵn" }),
      { target: { value: "https://images.example.test/one.png" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Thêm" }));
    expect(submit()).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Hủy" }));
    expect(signal.aborted).toBe(true);
    fireEvent.click(screen.getByText(HIDDEN.display_name));
    await waitFor(() =>
      expect(
        screen.getByRole("textbox", { name: /^Tên hiển thị/ }),
      ).toHaveValue(HIDDEN.display_name),
    );
    await act(async () => finish({ url: "https://hoanam.test/stale.png" }));
    expect(screen.queryByTestId("pv-image-list")).not.toBeInTheDocument();
  });
});

describe("MST-PV-01 · thêm sản phẩm", () => {
  const add = () => fireEvent.click(screen.getByTestId("pv-catalog-add"));
  const pick = async (row: PvAdminProfile) =>
    fireEvent.click(
      await within(await screen.findByTestId("pv-catalog-picker")).findByRole(
        "button",
        { name: new RegExp(`${row.sku_code}$`) },
      ),
    );

  it("chỉ mời sản phẩm đang ẩn, nạp sẵn thông tin rồi lưu và hiển thị một lần", async () => {
    await open();
    add();
    const picker = await screen.findByTestId("pv-catalog-picker");
    expect(picker).not.toHaveTextContent(SHOWN.sku_code);
    expect(lastQuery()).toMatchObject({ published: "0", sku_status: "ACTIVE" });
    await pick(HIDDEN);
    expect(screen.getByRole("textbox", { name: /^Tên hiển thị/ })).toHaveValue(
      HIDDEN.display_name,
    );
    fireEvent.click(submit());
    await waitFor(() =>
      expect(api.approvePvProfile).toHaveBeenCalledExactlyOnceWith(
        HIDDEN.sku_id,
        HIDDEN.version,
        expect.objectContaining({ display_name: HIDDEN.display_name }),
      ),
    );
    expect(api.createPvProfile).not.toHaveBeenCalled();
  });

  it("sản phẩm vừa được người khác hiển thị thì quay lại danh sách mới", async () => {
    api.approvePvProfile.mockRejectedValue(httpError(409, "Đã hiển thị"));
    await open();
    add();
    await pick(HIDDEN);
    db = db.map((row) =>
      row.id === HIDDEN.id ? { ...row, published: true } : row,
    );
    fireEvent.click(submit());
    await waitFor(() =>
      expect(screen.getByTestId("pv-catalog-picker")).not.toHaveTextContent(
        HIDDEN.sku_code,
      ),
    );
  });

  it("đổi sang sản phẩm khác được trước khi lưu", async () => {
    await open();
    add();
    await pick(HIDDEN);
    fireEvent.click(screen.getByRole("button", { name: "Chọn sản phẩm khác" }));
    await pick(db[2]);
    expect(screen.getByRole("textbox", { name: /^Tên hiển thị/ })).toHaveValue(
      db[2].display_name,
    );
  });
});
