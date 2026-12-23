import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * Màn Hệ thống → Cấu hình kho, phần trạng thái kho (BA 07/09/2026).
 *
 * Nghĩa vụ của FE trong bốn mệnh đề Q01–Q04:
 *  · Q02/Q04 — ô trạng thái chỉ mở cho Super Admin, và mọi lần đổi đều phải qua hộp
 *    xác nhận. BE là chốt chặn thật (403 ACCESS_DENIED); ở đây chặn để người không đủ
 *    quyền không bấm rồi mới biết.
 *  · Q03 — khi kho đang tạm dừng, màn phải nói ra điều đó: mọi thao tác ghi ở màn khác
 *    đang trả 409 và người quản trị cần biết vì sao.
 *
 * Hợp đồng phía BE nằm ở tests/Feature/WarehousePauseContractTest.php (repo BE).
 */

const { createWarehouse, updateWarehouse, fetchWarehouse } = vi.hoisted(() => ({
  createWarehouse: vi.fn().mockResolvedValue({ id: "wh-9" }),
  updateWarehouse: vi.fn().mockResolvedValue({}),
  fetchWarehouse: vi.fn(),
}));

vi.mock("@/modules/master-data/services/warehouse.service", () => ({
  createWarehouse,
  updateWarehouse,
  fetchWarehouse,
  CANONICAL_WAREHOUSE_CODE: "KHO-TONG-HN",
}));

const misaApi = vi.hoisted(() => ({
  fetchWarehouseMisa: vi.fn(),
  syncWarehouseMisa: vi.fn(),
  linkWarehouseMisa: vi.fn(),
  pushWarehouseMisa: vi.fn(),
}));

vi.mock("@/modules/master-data/services/warehouse-misa.service", () => misaApi);

// setup.ts giả lập useCan luôn đúng; ở đây cần kiểm quyền thật.
vi.unmock("@/modules/auth/utils/permission");

const { useWarehouseDirectory } = vi.hoisted(() => ({
  useWarehouseDirectory: vi.fn(),
}));

vi.mock("@/shared/data/reference-queries", () => ({ useWarehouseDirectory }));

import { WarehouseConfigScreen } from "@/modules/master-data/pages/WarehouseConfigScreen";
import { ROUTES } from "@/shared/constants/routes";
import { useAuthStore } from "@/shared/store/auth.store";

const WAREHOUSE = {
  id: "wh-1",
  code: "KHO-TONG-HN",
  name: "Kho tổng Hoa Nam",
  address: "",
  contact_person: "",
  phone: "",
  status: "ACTIVE",
};

function setup({
  isSuperAdmin,
  status = "ACTIVE",
  others = [],
  permissionCodes = ["warehouse.view", "warehouse.manage"],
  misa = {},
}: {
  isSuperAdmin: boolean;
  status?: string;
  others?: Array<Record<string, unknown>>;
  permissionCodes?: string[];
  misa?: Record<string, unknown>;
}) {
  misaApi.fetchWarehouseMisa.mockResolvedValue({
    write_enabled: true,
    connections: [],
    links: [],
    ...misa,
  });
  window.localStorage.clear();
  const row = { ...WAREHOUSE, status };
  useWarehouseDirectory.mockReturnValue({
    data: [row, ...others],
    isLoading: false,
    error: null,
  });
  fetchWarehouse.mockResolvedValue(row);

  useAuthStore.setState({
    isProfileLoaded: true,
    isSuperAdmin,
    // warehouse.manage có ở cả hai kịch bản: điều được kiểm ở đây là RANH GIỚI giữa
    // "sửa được thông tin kho" và "bật/tắt được kho", không phải quyền vào màn.
    permissionCodes,
  });

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[ROUTES.WAREHOUSE_CONFIG]}>
        <WarehouseConfigScreen />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/**
 * MUI Select render một `div[role=combobox]` mang id, còn giá trị nằm ở input ẩn
 * không có id. Vì vậy "khoá" phải đọc bằng `aria-disabled` chứ không phải
 * `toBeDisabled()` (div không có thuộc tính disabled), và đổi giá trị phải mở
 * listbox rồi bấm option như người dùng thật.
 */
function statusSelect(): HTMLElement {
  return document.querySelector<HTMLElement>("#warehouse-status")!;
}

/** Mọi việc sửa nằm trong form mở từ nút "Sửa" của dòng. */
async function openEdit() {
  await userEvent.click(screen.getByRole("button", { name: "Sửa" }));
  await waitFor(() => expect(statusSelect()).toBeInTheDocument());
}

async function pickStatus(user: UserEvent, label: string) {
  await user.click(statusSelect());
  await user.click(await screen.findByRole("option", { name: label }));
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  useAuthStore.setState({
    permissionCodes: [],
    isSuperAdmin: false,
    isProfileLoaded: false,
  });
});

describe("WarehouseConfigScreen — trạng thái kho", () => {
  it("Q02/Q04: không phải Super Admin thì ô trạng thái bị khoá và nói rõ vì sao", async () => {
    setup({ isSuperAdmin: false });

    await openEdit();
    expect(statusSelect()).toHaveAttribute("aria-disabled", "true");
    expect(
      screen.getByText(/Chỉ Super Admin được đổi trạng thái/i),
    ).toBeInTheDocument();
  });

  it("Q02/Q04: Super Admin mở được ô trạng thái", async () => {
    setup({ isSuperAdmin: true });

    await openEdit();
    expect(statusSelect()).not.toHaveAttribute("aria-disabled");
    expect(
      screen.queryByText(/Chỉ Super Admin được đổi trạng thái/i),
    ).not.toBeInTheDocument();
  });

  it("Q02: tạm dừng phải qua hộp xác nhận nói rõ hậu quả, và chỉ ghi sau khi đồng ý", async () => {
    setup({ isSuperAdmin: true });
    await openEdit();

    const user = userEvent.setup();
    await pickStatus(user, "Ngừng hoạt động");
    await user.click(screen.getByRole("button", { name: /Lưu|Cập nhật/i }));

    // Hộp xác nhận phải nói ĐÚNG việc sắp xảy ra — đóng băng ghi toàn hệ thống —
    // chứ không phải một câu chung chung dùng cho cả hai chiều.
    expect(
      await screen.findByText(/Tạm dừng hoạt động kho\?/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/mọi nghiệp vụ ghi vào kho này bị khoá/i),
    ).toBeInTheDocument();
    // Chưa đồng ý thì chưa được gọi API.
    expect(updateWarehouse).not.toHaveBeenCalled();

    await user.click(screen.getByTestId("warehouse-status-confirm"));

    await waitFor(() => expect(updateWarehouse).toHaveBeenCalledTimes(1));
    expect(updateWarehouse.mock.calls[0][1]).toMatchObject({
      status: "INACTIVE",
    });
  });

  it("Q04: mở lại kho dùng câu chữ riêng, không dùng chung câu của tạm dừng", async () => {
    setup({ isSuperAdmin: true, status: "INACTIVE" });
    await openEdit();

    const user = userEvent.setup();
    await pickStatus(user, "Đang hoạt động");
    await user.click(screen.getByRole("button", { name: /Lưu|Cập nhật/i }));

    expect(
      await screen.findByText(/Mở lại hoạt động kho\?/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Tạm dừng hoạt động kho\?/i),
    ).not.toBeInTheDocument();

    // Yêu cầu Q04 ghi rõ "phải xác nhận TRƯỚC KHI thực thi": chiều mở lại cũng phải
    // chặn thật, không chỉ hiện một hộp thoại cho có. Kiểm cả hai chiều vì hai chiều
    // đi qua hai nhánh câu chữ khác nhau — sửa nhánh này mà quên nhánh kia là lỗi
    // rất dễ lọt.
    expect(updateWarehouse).not.toHaveBeenCalled();

    await user.click(screen.getByTestId("warehouse-status-confirm"));

    await waitFor(() => expect(updateWarehouse).toHaveBeenCalledTimes(1));
    expect(updateWarehouse.mock.calls[0][1]).toMatchObject({
      status: "ACTIVE",
    });
  });

  it("Q04: bấm Hủy trong hộp xác nhận thì KHÔNG ghi gì", async () => {
    setup({ isSuperAdmin: true, status: "INACTIVE" });
    await openEdit();

    const user = userEvent.setup();
    await pickStatus(user, "Đang hoạt động");
    await user.click(screen.getByRole("button", { name: /Lưu|Cập nhật/i }));
    await screen.findByText(/Mở lại hoạt động kho\?/i);

    await user.click(screen.getByRole("button", { name: /^Hủy$/i }));

    expect(updateWarehouse).not.toHaveBeenCalled();
  });

  it("Q03: màn KHÔNG tự dựng lại cảnh báo tạm dừng — shell đã lo", async () => {
    setup({ isSuperAdmin: true, status: "INACTIVE" });

    await openEdit();
    // Cảnh báo "kho đang tạm dừng" là trạng thái toàn hệ thống nên do
    // WarehousePausedBanner ở shell dựng một lần. Bản trước màn này dựng thêm một
    // dải giống hệt, và vì màn nằm TRONG shell nên người dùng thấy hai dải chồng
    // nhau — chỉ lộ ra khi chụp màn hình, không test đơn lẻ nào bắt được.
    expect(
      screen.queryByText(/Kho đang tạm dừng hoạt động/i),
    ).not.toBeInTheDocument();
    // Trạng thái vẫn phải đọc được ở nhãn trên dòng và ô trong form.
    expect(screen.getAllByText(/Ngừng hoạt động/i).length).toBeGreaterThan(0);
  });

  it("kho đang hoạt động thì không hiện cảnh báo tạm dừng", async () => {
    setup({ isSuperAdmin: true });

    await openEdit();
    expect(
      screen.queryByText(/Kho đang tạm dừng hoạt động/i),
    ).not.toBeInTheDocument();
  });

  it("sửa thông tin mà không đổi trạng thái thì lưu thẳng, không hỏi xác nhận", async () => {
    setup({ isSuperAdmin: true });
    await openEdit();

    const user = userEvent.setup();
    const name = document.querySelector<HTMLInputElement>("#warehouse-name")!;
    await user.clear(name);
    await user.type(name, "Kho tổng Hoa Nam 2");
    await user.click(screen.getByRole("button", { name: /Lưu|Cập nhật/i }));

    await waitFor(() => expect(updateWarehouse).toHaveBeenCalledTimes(1));
    expect(
      screen.queryByText(/Tạm dừng hoạt động kho\?/i),
    ).not.toBeInTheDocument();
  });
});

describe("WarehouseConfigScreen — danh sách kho", () => {
  const HCM = {
    ...WAREHOUSE,
    id: "wh-2",
    code: "KHO-HCM",
    name: "Kho Tp.Hồ Chí Minh",
    doc_prefix: "HCM",
    status: "INACTIVE",
  };
  const bodyRows = () =>
    screen
      .getAllByRole("row")
      .filter((row) => row.closest("tbody"))
      .map((row) => row.textContent ?? "");

  it("trang chỉ có bảng; form sửa mở từ nút Sửa của đúng dòng", async () => {
    setup({ isSuperAdmin: true, others: [HCM] });
    expect(bodyRows()).toHaveLength(2);
    expect(document.querySelector("#warehouse-name")).toBeNull();
    expect(
      screen.queryByRole("button", { name: /Lưu/ }),
    ).not.toBeInTheDocument();

    const row = screen
      .getAllByRole("row")
      .find((item) => item.textContent?.includes("KHO-HCM"))!;
    await userEvent.click(within(row).getByRole("button", { name: "Sửa" }));
    await waitFor(() => expect(fetchWarehouse).toHaveBeenCalledWith("wh-2"));
  });

  it("tìm không cần dấu, lọc trạng thái và xóa lọc", async () => {
    setup({ isSuperAdmin: true, others: [HCM] });
    const user = userEvent.setup();
    const search = screen.getByRole("textbox", { name: "Tìm kho" });
    await user.type(search, "ho chi minh");
    expect(bodyRows()).toHaveLength(1);
    expect(bodyRows()[0]).toContain("KHO-HCM");

    await user.clear(search);
    await user.type(search, "khong co kho nay");
    expect(screen.getByText("Không tìm thấy kho phù hợp")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Xóa lọc" }));
    expect(bodyRows()).toHaveLength(2);

    await user.click(
      screen.getByRole("combobox", { name: /Lọc kho theo trạng thái/ }),
    );
    await user.click(
      await screen.findByRole("option", { name: "Ngừng hoạt động" }),
    );
    expect(bodyRows()).toHaveLength(1);
    expect(bodyRows()[0]).toContain("KHO-HCM");
  });

  it("người chỉ có quyền xem: không có Thêm kho, Sửa", async () => {
    setup({ isSuperAdmin: false, permissionCodes: ["warehouse.view"] });
    expect(
      screen.queryByRole("button", { name: "Thêm kho" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Sửa" }),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Xem" }));
    expect(
      await screen.findByText(/chỉ có quyền xem nên không thể sửa/),
    ).toBeInTheDocument();
    expect(document.querySelector("#warehouse-name")).toBeNull();
  });

  it("đóng form khi đang sửa dở thì hỏi trước khi bỏ thay đổi", async () => {
    setup({ isSuperAdmin: true });
    await openEdit();
    const user = userEvent.setup();
    await user.type(
      document.querySelector<HTMLInputElement>("#warehouse-name")!,
      " mới",
    );
    await user.click(screen.getByRole("button", { name: "Hủy" }));
    expect(await screen.findByText("Bỏ thay đổi chưa lưu?")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Bỏ thay đổi" }));
    await waitFor(() =>
      expect(document.querySelector("#warehouse-name")).toBeNull(),
    );
    expect(updateWarehouse).not.toHaveBeenCalled();
  });

  it("chú thích tiền tố xem trước số phiếu xuất theo chữ đang gõ", async () => {
    setup({ isSuperAdmin: true });
    await openEdit();
    expect(screen.getByText("PX-…")).toBeInTheDocument();
    await userEvent.type(
      document.querySelector("#warehouse-doc-prefix")!,
      "hn2",
    );
    expect(screen.getByText("PX-HN2-…")).toBeInTheDocument();
    expect(screen.getByText(/Khóa khi đã có phiếu/)).toBeInTheDocument();
  });

  it("nút X đóng form; đang sửa dở thì hỏi trước", async () => {
    setup({ isSuperAdmin: true });
    const user = userEvent.setup();
    await openEdit();
    expect(
      screen.getByRole("dialog", { name: "Sửa thông tin kho" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Đóng" }));
    await waitFor(() => expect(statusSelect()).toBeNull());

    await openEdit();
    await user.type(document.querySelector("#warehouse-name")!, " mới");
    await user.click(screen.getByRole("button", { name: "Đóng" }));
    expect(await screen.findByText("Bỏ thay đổi chưa lưu?")).toBeVisible();
    expect(statusSelect()).toBeInTheDocument();
  });

  it("địa chỉ hiện dạng chữ, không lộ JSON và không lặp phường/thành phố", async () => {
    const json = (detail: string) =>
      JSON.stringify({
        detail,
        ward_code: 256,
        ward: "Phường Hai Bà Trưng",
        province_code: 1,
        province: "Thành phố Hà Nội",
      });
    const full =
      "Số 59 Phố Quang Trung, Phường Hai Bà Trưng, Thành Phố Hà Nội.";
    setup({
      isSuperAdmin: true,
      others: [
        { ...HCM, address: json(full) },
        { ...HCM, id: "wh-3", address: json("Số 1 Tràng Tiền") },
      ],
    });
    expect(screen.getByText(full.slice(0, -1))).toBeInTheDocument();
    expect(
      screen.getByText(
        "Số 1 Tràng Tiền, Phường Hai Bà Trưng, Thành phố Hà Nội",
      ),
    ).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/ward_code|\{"/);

    const search = screen.getByRole("textbox", { name: "Tìm kho" });
    await userEvent.type(search, "province");
    expect(screen.getByText("Không tìm thấy kho phù hợp")).toBeInTheDocument();
  });

  it("form sửa mở ngay bằng dữ liệu của dòng, không skeleton", async () => {
    setup({ isSuperAdmin: true });
    fetchWarehouse.mockReturnValue(new Promise(() => {}));
    await userEvent.click(screen.getByRole("button", { name: "Sửa" }));
    // Lượt đọc chi tiết chưa xong mà form đã đủ nội dung ngay sau cú bấm.
    expect(document.querySelector("#warehouse-name")).toHaveValue(
      "Kho tổng Hoa Nam",
    );
    const dialog = screen.getByRole("dialog", { name: "Sửa thông tin kho" });
    expect(dialog.querySelector(".hn-skeleton")).toBeNull();
    expect(dialog.querySelector('[data-loading-blocked="true"]')).toBeNull();
  });

  it("bản đọc ngầm cập nhật ô chưa sửa, giữ ô đang gõ; lưu chỉ gửi ô đã đổi", async () => {
    setup({ isSuperAdmin: true });
    let resolve: (value: unknown) => void = () => {};
    fetchWarehouse.mockReturnValue(new Promise((done) => (resolve = done)));
    const user = userEvent.setup();
    await openEdit();
    await user.type(document.querySelector("#warehouse-name")!, " A");
    resolve({ ...WAREHOUSE, name: "Tên khác", contact_person: "Trần Thị B" });
    expect(await screen.findByDisplayValue("Trần Thị B")).toBeInTheDocument();
    expect(document.querySelector("#warehouse-name")).toHaveValue(
      "Kho tổng Hoa Nam A",
    );
    await user.click(screen.getByRole("button", { name: /Lưu/ }));
    await waitFor(() =>
      expect(updateWarehouse).toHaveBeenCalledWith("wh-1", {
        name: "Kho tổng Hoa Nam A",
      }),
    );
  });

  it("lỗi khi lưu giữ form mở và hiện ngay trong form", async () => {
    setup({ isSuperAdmin: true });
    updateWarehouse.mockRejectedValueOnce(new Error("boom"));
    await openEdit();
    await userEvent.type(document.querySelector("#warehouse-name")!, " mới");
    await userEvent.click(screen.getByRole("button", { name: /Lưu/ }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(document.querySelector("#warehouse-name")).toBeInTheDocument();
  });

  const createField = (name: string) =>
    document.querySelector<HTMLInputElement>(`#warehouse-create-${name}`)!;

  it("form Thêm kho đủ ô như form Sửa và gửi đủ thông tin", async () => {
    setup({ isSuperAdmin: true });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Thêm kho" }));
    await user.type(createField("code"), "kho-dn");
    await user.type(createField("name"), "Kho Đà Nẵng");
    await user.type(createField("doc-prefix"), "dn");
    await user.type(createField("contact-person"), "Trần Thị B");
    await user.type(createField("phone"), "0912345678");
    expect(
      screen.getByRole("combobox", { name: /Tỉnh \/ Thành phố/ }),
    ).toBeInTheDocument();
    await user.click(createField("status"));
    await user.click(
      await screen.findByRole("option", { name: "Ngừng hoạt động" }),
    );
    await user.click(screen.getByRole("button", { name: "Tạo kho" }));
    await waitFor(() =>
      expect(createWarehouse).toHaveBeenCalledWith({
        code: "KHO-DN",
        name: "Kho Đà Nẵng",
        doc_prefix: "DN",
        address: null,
        contact_person: "Trần Thị B",
        phone: "0912345678",
        status: "INACTIVE",
      }),
    );
    await waitFor(() => expect(createField("code")).toBeNull());
  });

  it("Thêm kho: thiếu hoặc sai thông tin thì báo dưới ô, không gửi", async () => {
    setup({ isSuperAdmin: false });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Thêm kho" }));
    // Không phải Super Admin: trạng thái khóa ở Đang hoạt động.
    expect(createField("status")).toHaveAttribute("aria-disabled", "true");
    await user.type(createField("phone"), "123");
    await user.click(screen.getByRole("button", { name: "Tạo kho" }));
    for (const name of ["code", "name", "doc-prefix", "phone"]) {
      expect(createField(name)).toHaveAttribute("aria-invalid", "true");
    }
    expect(createWarehouse).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Hủy" }));
    expect(await screen.findByText("Bỏ thay đổi chưa lưu?")).toBeVisible();
  });
});

describe("WarehouseConfigScreen — kho MISA", () => {
  const HN = {
    key: "HN",
    name: "MISA Hà Nội",
    can_edit: true,
    last_success_at: null,
    last_failed: false,
    stocks: [{ code: "KHO-HN", name: "Kho Hà Nội" }],
  };
  const link = (patch: Record<string, unknown> = {}) => ({
    warehouse_id: "wh-1",
    connection: "HN",
    stock_code: "KHO-HN",
    stock_name: "Kho Hà Nội",
    state: "LINKED",
    last_error: null,
    ...patch,
  });
  const misaSelect = () =>
    screen.findByRole("combobox", { name: "Kho MISA của KHO-TONG-HN" });

  it("trạng thái là cột riêng, không còn nằm dưới mã kho", async () => {
    setup({ isSuperAdmin: true });
    expect(
      document.querySelector(
        'td[data-col="status"], td[data-label="Trạng thái"]',
      ),
    ).toHaveTextContent("Đang hoạt động");
    expect(document.querySelector(".hn-inbound-code")).toHaveTextContent(
      /^KHO-TONG-HN$/,
    );
    expect(await screen.findByText("Chưa kết nối MISA")).toBeInTheDocument();
    expect(screen.queryByTestId("warehouse-misa-sync")).not.toBeInTheDocument();
  });

  it("chọn kho MISA là lưu ngay và không mở form của dòng", async () => {
    misaApi.linkWarehouseMisa.mockResolvedValue({});
    setup({ isSuperAdmin: true, misa: { connections: [HN] } });
    const user = userEvent.setup();
    await user.click(await misaSelect());
    await user.click(
      await screen.findByRole("option", { name: "KHO-HN · Kho Hà Nội" }),
    );
    await waitFor(() =>
      expect(misaApi.linkWarehouseMisa).toHaveBeenCalledWith(
        "wh-1",
        "HN",
        "KHO-HN",
      ),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("tạo trên MISA và bỏ liên kết đều phải xác nhận", async () => {
    misaApi.pushWarehouseMisa.mockResolvedValue({ state: "PENDING" });
    setup({ isSuperAdmin: true, misa: { connections: [HN] } });
    const user = userEvent.setup();
    await user.click(await misaSelect());
    await user.click(
      await screen.findByRole("option", {
        name: "Tạo kho này trên MISA Hà Nội",
      }),
    );
    expect(misaApi.pushWarehouseMisa).not.toHaveBeenCalled();
    await user.click(
      await screen.findByRole("button", { name: "Tạo trên MISA" }),
    );
    await waitFor(() =>
      expect(misaApi.pushWarehouseMisa).toHaveBeenCalledWith("wh-1", "HN"),
    );

    cleanup();
    setup({
      isSuperAdmin: true,
      misa: { connections: [HN], links: [link()] },
    });
    await user.click(await misaSelect());
    await user.click(
      await screen.findByRole("option", { name: "Chưa liên kết" }),
    );
    expect(misaApi.linkWarehouseMisa).not.toHaveBeenCalled();
    await user.click(
      await screen.findByRole("button", { name: "Bỏ liên kết" }),
    );
    await waitFor(() =>
      expect(misaApi.linkWarehouseMisa).toHaveBeenCalledWith(
        "wh-1",
        null,
        null,
      ),
    );
  });

  it("lỗi tạo trên MISA hiện lý do và nút gửi lại; chưa mở quyền ghi thì không mời tạo", async () => {
    const failed = link({
      state: "FAILED",
      stock_code: "KHO-TONG-HN",
      stock_name: null,
      last_error: "Chi nhánh sai",
    });
    setup({ isSuperAdmin: true, misa: { connections: [HN], links: [failed] } });
    expect(
      await screen.findByText(/Tạo trên MISA lỗi: Chi nhánh sai/),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Gửi lại" })).toBeInTheDocument();

    cleanup();
    setup({
      isSuperAdmin: true,
      misa: { write_enabled: false, connections: [HN], links: [failed] },
    });
    await misaSelect();
    expect(
      screen.queryByRole("button", { name: "Gửi lại" }),
    ).not.toBeInTheDocument();
  });

  it("người chỉ xem thấy kho MISA nhưng không đổi hay đồng bộ được", async () => {
    setup({
      isSuperAdmin: false,
      permissionCodes: ["warehouse.view"],
      misa: { connections: [HN], links: [link()] },
    });
    expect(await screen.findByText("KHO-HN · Kho Hà Nội")).toBeInTheDocument();
    expect(
      screen.queryByRole("combobox", { name: "Kho MISA của KHO-TONG-HN" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId("warehouse-misa-sync")).not.toBeInTheDocument();
  });

  it("nút đồng bộ gọi API", async () => {
    misaApi.syncWarehouseMisa.mockResolvedValue({
      results: [
        { connection: "HN", name: HN.name, error: null, unlinked_stocks: 1 },
      ],
    });
    setup({ isSuperAdmin: true, misa: { connections: [HN] } });
    await userEvent.click(await screen.findByTestId("warehouse-misa-sync"));
    await waitFor(() =>
      expect(misaApi.syncWarehouseMisa).toHaveBeenCalledTimes(1),
    );
  });

  async function fillCreate(user: UserEvent) {
    await user.click(screen.getByTestId("warehouse-create-open"));
    const type = (id: string, value: string) =>
      user.type(document.querySelector<HTMLInputElement>(id)!, value);
    await type("#warehouse-create-code", "KHO-HCM3");
    await type("#warehouse-create-name", "Kho 3");
    await type("#warehouse-create-doc-prefix", "HCM3");
  }

  it("thêm kho: một kết nối thì chọn sẵn và gửi kèm", async () => {
    setup({ isSuperAdmin: true, misa: { connections: [HN] } });
    const user = userEvent.setup();
    await misaSelect();
    await fillCreate(user);
    await user.click(screen.getByTestId("warehouse-create-submit"));
    await waitFor(() =>
      expect(createWarehouse).toHaveBeenCalledWith(
        expect.objectContaining({ code: "KHO-HCM3", misa_connection: "HN" }),
      ),
    );
  });

  it("thêm kho: nhiều kết nối thì bắt chọn, chọn không tạo thì không gửi", async () => {
    setup({
      isSuperAdmin: true,
      misa: { connections: [HN, { ...HN, key: "HCM", name: "MISA HCM" }] },
    });
    const user = userEvent.setup();
    await misaSelect();
    await fillCreate(user);
    await user.click(screen.getByTestId("warehouse-create-submit"));
    expect(
      await screen.findByText("Chọn MISA để tạo kho, hoặc chọn không tạo"),
    ).toBeInTheDocument();
    expect(createWarehouse).not.toHaveBeenCalled();
    await user.click(document.querySelector("#warehouse-create-misa")!);
    await user.click(
      await screen.findByRole("option", { name: "Không tạo trên MISA" }),
    );
    await user.click(screen.getByTestId("warehouse-create-submit"));
    await waitFor(() => expect(createWarehouse).toHaveBeenCalled());
    expect(createWarehouse.mock.calls[0][0]).not.toHaveProperty(
      "misa_connection",
    );
  });
});
