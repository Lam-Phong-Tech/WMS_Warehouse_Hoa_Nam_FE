import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { useLocation } from "react-router-dom";
import { cleanupTestState } from "@/test/setup";
import { renderWithProviders } from "@/test/test-utils";
import { useAuthStore } from "@/shared/store/auth.store";
import { WMS_PERMISSION_CATALOG as P } from "@/shared/constants/wms-permissions";
import type { InboundDocument } from "@/modules/inbound/types";

const { misaSummary } = vi.hoisted(() => ({
  misaSummary: { data: undefined as unknown },
}));
vi.mock("@/modules/inbound/hooks/use-inbound-misa", () => ({
  useInboundMisaSummary: () => misaSummary,
}));
vi.mock("@/modules/inbound/hooks/use-inbound", () => ({
  useInboundDocuments: vi.fn(),
}));
vi.mock("@/shared/data/reference-queries", () => ({
  useActiveWarehouses: () => ({
    data: [{ id: "WH-1", name: "Kho Hoa Nam", code: "WH01" }],
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));
vi.mock("@/modules/inbound/components/InboundOverview", () => ({
  InboundOverview: () => <div data-testid="inbound-overview-mock" />,
}));
vi.mock("@/modules/inbound/components/InboundDraftModal", () => ({
  InboundDraftModal: ({
    documentId,
    onClose,
    onSaved,
    onBusyChange,
  }: {
    documentId: string | null;
    onClose: () => void;
    onSaved: (id: string) => void;
    onBusyChange?: (busy: boolean) => void;
  }) => (
    <div role="dialog" aria-label="Phiếu nháp kiểm thử">
      <span>{documentId ?? "Phiếu mới"}</span>
      <button onClick={() => onBusyChange?.(true)}>
        Tải chứng từ kiểm thử
      </button>
      <button onClick={() => onBusyChange?.(false)}>
        Kết thúc tải kiểm thử
      </button>
      <button type="button" onClick={onClose}>
        Đóng phiếu nháp
      </button>
      <button type="button" onClick={() => onSaved(documentId ?? "IN-NEW")}>
        Lưu phiếu kiểm thử
      </button>
    </div>
  ),
}));
vi.mock("@/modules/inbound/pages/MvpInboundScreens", () => ({
  InboundScanModal: ({
    documentId,
    onClose,
    onChanged,
    onEdit,
  }: {
    documentId: string;
    onClose: () => void;
    onChanged: () => void;
    onEdit?: () => void;
  }) => (
    <div role="dialog" aria-label="Nhận hàng kiểm thử">
      <span>{documentId}</span>
      <button type="button" onClick={onClose}>
        Đóng nhận hàng
      </button>
      <button type="button" onClick={onChanged}>
        Cập nhật nhận hàng
      </button>
      {onEdit ? (
        <button type="button" onClick={onEdit}>
          Sửa thông tin
        </button>
      ) : null}
    </div>
  ),
}));

import { useInboundDocuments } from "@/modules/inbound/hooks/use-inbound";
import InboundPage from "./InboundPage";

function receipt(
  id: string,
  status: InboundDocument["status"],
): InboundDocument {
  return {
    id,
    code: `PN-${id}`,
    source: "Nhà cung cấp A",
    date: "2026-09-10T09:00:00+07:00",
    warehouseId: "WH-1",
    expected: 5,
    scanned: 5,
    skuCount: 2,
    posted: status === "POSTED" ? 5 : 0,
    remaining: 0,
    status,
    createdBy: "Nguyễn Văn A",
    updatedAt: "2026-09-10T10:00:00+07:00",
    note: "Kiểm tra bao bì khi nhận",
    version: 1,
    pendingProductInfo: false,
    pendingProductInfoCount: 0,
  };
}
const ROWS = [
  receipt("DRAFT", "DRAFT"),
  receipt("SCANNING", "SCANNING"),
  receipt("POSTED", "POSTED"),
];
const refetch = vi.fn();
let queryOverrides: Record<string, unknown>;
const initialAuth = useAuthStore.getState();

beforeEach(() => {
  queryOverrides = {};
  window.sessionStorage.clear();
  misaSummary.data = undefined;
  refetch.mockResolvedValue({});
  vi.spyOn(window.history, "back").mockImplementation(() => {});
  window.history.replaceState({}, "");
  useAuthStore.setState({
    permissionCodes: [P.INBOUND_CREATE, P.INBOUND_SCAN, P.INBOUND_VIEW],
    isSuperAdmin: false,
  });
  vi.mocked(useInboundDocuments).mockImplementation(
    (params) =>
      ({
        data: {
          data: ROWS,
          meta: { current_page: params.page ?? 1, total: 23, last_page: 3 },
        },
        isLoading: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch,
        ...queryOverrides,
      }) as unknown as ReturnType<typeof useInboundDocuments>,
  );
});

afterEach(() => {
  cleanup();
  cleanupTestState();
  useAuthStore.setState(initialAuth);
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

function row(id: string) {
  return within(
    screen.getByRole("button", { name: `PN-${id}` }).closest("tr")!,
  );
}
function LocationState() {
  const location = useLocation();
  return <output aria-label="Địa chỉ hiện tại">{location.search}</output>;
}
function renderPage(entry = "/inbound?screen=IN-01") {
  return renderWithProviders(
    <>
      <InboundPage />
      <LocationState />
    </>,
    [entry],
  );
}
function expectLatestQuery(fields: Record<string, unknown>) {
  expect(useInboundDocuments).toHaveBeenLastCalledWith(
    expect.objectContaining(fields),
  );
}

describe("IN-01 · preserved receipt actions", () => {
  it("creates a receipt then opens the saved receipt for scanning", async () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Tạo phiếu nhập" }));
    expect(
      screen.getByRole("dialog", { name: "Phiếu nháp kiểm thử" }),
    ).toHaveTextContent("Phiếu mới");

    fireEvent.click(screen.getByRole("button", { name: "Lưu phiếu kiểm thử" }));
    expect(
      screen.queryByRole("dialog", { name: "Phiếu nháp kiểm thử" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("dialog", { name: "Nhận hàng kiểm thử" }),
    ).toHaveTextContent("IN-NEW");

    fireEvent.click(screen.getByRole("button", { name: "Cập nhật nhận hàng" }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("opens the detail drawer from anywhere on a receipt row", () => {
    renderPage();
    fireEvent.click(row("DRAFT").getByText("Nguyễn Văn A"));
    expect(
      screen.getByRole("dialog", { name: "Nhận hàng kiểm thử" }),
    ).toHaveTextContent("DRAFT");
  });

  it("opens DRAFT details and reaches editing from the detail drawer", () => {
    renderPage();
    fireEvent.click(row("DRAFT").getByRole("button", { name: "Xem" }));
    expect(
      screen.getByRole("dialog", { name: "Nhận hàng kiểm thử" }),
    ).toHaveTextContent("DRAFT");
    fireEvent.click(screen.getByRole("button", { name: "Sửa thông tin" }));
    expect(
      screen.getByRole("dialog", { name: "Phiếu nháp kiểm thử" }),
    ).toHaveTextContent("DRAFT");
  });

  it("opens SCANNING details and keeps editing in the detail drawer", () => {
    renderPage();
    fireEvent.click(row("SCANNING").getByRole("button", { name: "Xem" }));
    expect(
      screen.getByRole("dialog", { name: "Nhận hàng kiểm thử" }),
    ).toHaveTextContent("SCANNING");
    fireEvent.click(screen.getByRole("button", { name: "Sửa thông tin" }));
    expect(
      screen.getByRole("dialog", { name: "Phiếu nháp kiểm thử" }),
    ).toHaveTextContent("SCANNING");
  });

  it("opens POSTED details and does not offer an edit action", () => {
    renderPage();
    fireEvent.click(row("POSTED").getByRole("button", { name: "Xem" }));
    expect(
      screen.getByRole("dialog", { name: "Nhận hàng kiểm thử" }),
    ).toHaveTextContent("POSTED");
    expect(
      screen.queryByRole("button", { name: "Sửa thông tin" }),
    ).not.toBeInTheDocument();
    // Số chứng từ + "Xem" + "▾" (menu chức năng khác).
    expect(row("POSTED").getAllByRole("button")).toHaveLength(3);
  });

  it("menu ▾ chỉ hiện việc làm được theo trạng thái và quyền", async () => {
    renderPage();
    fireEvent.click(
      row("DRAFT").getByRole("button", { name: /Chức năng khác/ }),
    );
    const menu = await screen.findByRole("menu", {
      name: "Chức năng phiếu nhập",
    });
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["Xem", "Tiếp tục quét hàng", "Sửa"]);
    fireEvent.click(within(menu).getByRole("menuitem", { name: "Sửa" }));
    expect(
      screen.getByRole("dialog", { name: "Phiếu nháp kiểm thử" }),
    ).toHaveTextContent("DRAFT");
  });

  it("retains view access without create/scan permissions and hides mutating actions", () => {
    useAuthStore.setState({ permissionCodes: [P.INBOUND_VIEW] });
    renderPage();

    expect(
      screen.queryByRole("button", { name: "Tạo phiếu nhập" }),
    ).not.toBeInTheDocument();
    fireEvent.click(row("DRAFT").getByRole("button", { name: "Xem" }));
    expect(
      screen.getByRole("dialog", { name: "Nhận hàng kiểm thử" }),
    ).toHaveTextContent("DRAFT");
    expect(
      screen.queryByRole("button", { name: "Sửa thông tin" }),
    ).not.toBeInTheDocument();
  });

  it.each([
    ["IN-02", "Phiếu nháp kiểm thử"],
    ["IN-03", "Nhận hàng kiểm thử"],
  ])(
    "consumes a %s deep link while keeping the target receipt open",
    async (screenId, dialogName) => {
      renderPage(`/inbound?screen=${screenId}&id=IN-DEEP`);
      expect(
        await screen.findByRole("dialog", { name: dialogName }),
      ).toHaveTextContent("IN-DEEP");
      expect(screen.getByLabelText("Địa chỉ hiện tại")).toHaveTextContent(
        "?screen=IN-01",
      );
      expect(screen.getByLabelText("Địa chỉ hiện tại")).not.toHaveTextContent(
        "id=",
      );
    },
  );

  it("preserves the create dialog on repeated Back while receipt attachments are uploading", () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Tạo phiếu nhập" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Tải chứng từ kiểm thử" }),
    );
    fireEvent(window, new PopStateEvent("popstate", { state: {} }));
    fireEvent(window, new PopStateEvent("popstate", { state: {} }));
    expect(
      screen.getByRole("dialog", { name: "Phiếu nháp kiểm thử" }),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Kết thúc tải kiểm thử" }),
    );
    fireEvent(window, new PopStateEvent("popstate", { state: {} }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("dismisses the opened overlay on browser Back", () => {
    renderPage();
    fireEvent.click(row("POSTED").getByRole("button", { name: "Xem" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent(window, new PopStateEvent("popstate", { state: {} }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("IN-01 · ghim và sắp xếp cột", () => {
  beforeEach(() => window.localStorage.clear());
  const headers = () =>
    screen
      .getAllByRole("columnheader")
      .map((th) => th.getAttribute("data-col"));

  it("mặc định ghim #, Ngày hạch toán, Số chứng từ; cột Chức năng có tiêu đề", () => {
    renderPage();
    const pinned = screen
      .getAllByRole("columnheader")
      .filter((th) => th.classList.contains("hn-col-pinned"))
      .map((th) => th.getAttribute("data-col"));
    expect(pinned).toEqual(["index", "postingDate", "code"]);
    expect(screen.getByRole("columnheader", { name: "Chức năng" })).toHaveClass(
      "hn-col-pinned-right",
    );
  });

  it("ghim thêm cột thì dời sang trái, sau các cột ghim đứng trước nó", async () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Số chứng từ" }));
    fireEvent.click(
      await screen.findByRole("menuitemradio", { name: "Bỏ ghim cột" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Nhà cung cấp" }));
    fireEvent.click(
      await screen.findByRole("menuitemradio", { name: "Ghim cột" }),
    );
    expect(headers().slice(0, 4)).toEqual([
      "index",
      "postingDate",
      "supplier",
      "code",
    ]);
    expect(
      JSON.parse(
        window.localStorage.getItem("hn.inbound.list.pinnedColumns") ?? "[]",
      ),
    ).toEqual(["index", "postingDate", "supplier"]);
  });

  it("bỏ ghim rồi ghim lại thì cột về đúng vị trí gốc", async () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Ngày hạch toán" }));
    fireEvent.click(
      await screen.findByRole("menuitemradio", { name: "Bỏ ghim cột" }),
    );
    expect(headers().slice(0, 3)).toEqual(["index", "code", "postingDate"]);
    fireEvent.click(screen.getByRole("button", { name: "Ngày hạch toán" }));
    fireEvent.click(
      await screen.findByRole("menuitemradio", { name: "Ghim cột" }),
    );
    expect(headers().slice(0, 3)).toEqual(["index", "postingDate", "code"]);
  });

  it("sắp xếp từ menu tiêu đề: Giảm dần rồi Không sắp xếp", async () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Số chứng từ" }));
    fireEvent.click(
      await screen.findByRole("menuitemradio", { name: "Giảm dần" }),
    );
    const th = screen.getByRole("columnheader", { name: /Số chứng từ/ });
    expect(th).toHaveAttribute("aria-sort", "descending");
    fireEvent.click(screen.getByRole("button", { name: "Số chứng từ" }));
    const active = await screen.findByRole("menuitemradio", {
      name: "Giảm dần",
    });
    expect(active).toHaveAttribute("aria-checked", "true");
    fireEvent.click(
      screen.getByRole("menuitemradio", { name: "Không sắp xếp" }),
    );
    expect(th).not.toHaveAttribute("aria-sort");
  });
});

describe("IN-01 · filters and live states", () => {
  it("debounces and trims keyword, then clears it with the SKU-style filter action", async () => {
    renderPage();
    const search = screen.getByRole("textbox", { name: "Tìm phiếu nhập" });
    fireEvent.change(search, { target: { value: "  NCC A  " } });
    expectLatestQuery({ search: undefined });
    await waitFor(() => expectLatestQuery({ search: "NCC A", page: 1 }));

    fireEvent.change(search, { target: { value: " PN-POSTED " } });
    await waitFor(() => expectLatestQuery({ search: "PN-POSTED", page: 1 }));
    fireEvent.click(screen.getByRole("button", { name: "Xóa lọc" }));
    expect(search).toHaveValue("");
    expectLatestQuery({
      search: undefined,
      status: undefined,
      pendingProductInfo: undefined,
      sortOrder: "desc",
      page: 1,
    });
  });

  it("resets pagination when changing filters and page size", async () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Go to page 2" }));
    expectLatestQuery({ page: 2 });
    const statusFilter = screen.getByLabelText("Lọc trạng thái phiếu nhập");
    // Quy tắc ô lọc: ô hiện "Trạng thái:" + giá trị; menu chỉ liệt kê giá trị.
    expect(statusFilter).toHaveTextContent("Trạng thái:Tất cả");
    fireEvent.mouseDown(statusFilter);
    fireEvent.click(await screen.findByRole("option", { name: "Nháp" }));
    expectLatestQuery({ status: "DRAFT", page: 1 });
    expect(statusFilter).toHaveTextContent("Trạng thái:Nháp");

    fireEvent.mouseDown(screen.getByLabelText("Số dòng mỗi trang"));
    fireEvent.click(await screen.findByRole("option", { name: "20 / trang" }));
    expectLatestQuery({ per_page: 20, page: 1 });
  });

  it("offers reset after an empty filtered result", async () => {
    queryOverrides = {
      data: { data: [], meta: { total: 0, current_page: 1 } },
    };
    renderPage();
    fireEvent.change(screen.getByRole("textbox", { name: "Tìm phiếu nhập" }), {
      target: { value: "không có" },
    });
    expect(
      screen.getByText("Không tìm thấy phiếu nhập phù hợp"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Đặt lại bộ lọc" }));
    expectLatestQuery({ search: undefined, page: 1 });
  });

  it("retries a failed request", () => {
    queryOverrides = {
      isError: true,
      error: new Error("Network unavailable"),
      data: undefined,
    };
    renderPage();
    expect(screen.getByRole("alert")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});

describe("Danh sách phiếu nhập · MISA", () => {
  const misaRows = [
    {
      ...receipt("DRAFT", "DRAFT"),
      misaDraft: true,
      priceVisible: true,
      misaState: "DRAFT" as const,
    },
    {
      ...receipt("POSTED", "POSTED"),
      priceVisible: true,
      misaState: "ERROR" as const,
    },
  ];

  it("kế toán thấy cột MISA, pop-up báo lỗi và lọc được phiếu lỗi", async () => {
    useAuthStore.setState({
      permissionCodes: [
        P.INBOUND_VIEW,
        P.INBOUND_CREATE,
        P.INBOUND_SCAN,
        "inbound.price.manage",
      ],
      isSuperAdmin: false,
    });
    misaSummary.data = { warehouseIds: ["WH-1"], errorCount: 2 };
    queryOverrides = { data: { data: misaRows, meta: { total: 2 } } };
    renderPage();
    expect(
      screen.getByRole("dialog", {
        name: "2 phiếu nhập cập nhật sang MISA bị lỗi, cần gửi lại",
      }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Xem phiếu lỗi" }));
    await waitFor(() =>
      expect(vi.mocked(useInboundDocuments)).toHaveBeenLastCalledWith(
        expect.objectContaining({ misaState: "ERROR", page: 1 }),
      ),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(row("POSTED").getByText("Lỗi – cần gửi lại")).toBeInTheDocument();
    expect(row("DRAFT").getByText("Nháp – chưa gửi MISA")).toBeInTheDocument();
  });

  it("pop-up lỗi MISA đóng rồi thì chỉ hiện lại khi có thêm phiếu lỗi", async () => {
    useAuthStore.setState({
      permissionCodes: [P.INBOUND_VIEW, "inbound.price.manage"],
      isSuperAdmin: false,
    });
    const open = (errorCount: number) => {
      cleanup();
      misaSummary.data = { warehouseIds: ["WH-1"], errorCount };
      renderPage();
    };
    const notice = () => screen.queryByText(/cập nhật sang MISA bị lỗi/);
    open(2);
    fireEvent.click(screen.getAllByRole("button", { name: "Đóng" })[0]);
    await waitFor(() => expect(notice()).toBeNull());
    open(2);
    expect(notice()).toBeNull();
    // Sửa còn 1 phiếu, sau đó lại phát sinh phiếu lỗi khác.
    open(1);
    expect(notice()).toBeNull();
    open(2);
    expect(notice()).toBeInTheDocument();
  });

  it("pop-up lỗi MISA không chen lên phiếu đang mở từ liên kết", async () => {
    useAuthStore.setState({
      permissionCodes: [P.INBOUND_VIEW, "inbound.price.manage"],
      isSuperAdmin: false,
    });
    misaSummary.data = { warehouseIds: ["WH-1"], errorCount: 1 };
    renderPage("/inbound?screen=IN-03&id=POSTED");
    expect(
      await screen.findByRole("dialog", { name: "Nhận hàng kiểm thử" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/cập nhật sang MISA bị lỗi/)).toBeNull();
  });

  it("nhân viên kho không thấy cột, bộ lọc và pop-up báo lỗi MISA", () => {
    misaSummary.data = { warehouseIds: ["WH-1"], errorCount: null };
    renderPage();
    expect(screen.queryByText("MISA")).toBeNull();
    expect(screen.queryByText("Trạng thái MISA")).toBeNull();
    expect(screen.queryByText(/cập nhật sang MISA bị lỗi/)).toBeNull();
  });
});
