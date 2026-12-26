/**
 * RPT-04 mới: quyền từng nguồn, một nguồn lỗi không kéo sập màn, và nút xuất
 * gọi đúng đường của nguồn đang xem.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@/test/test-utils";
import { cleanupTestState } from "@/test/setup";

vi.mock("@/shared/api/http", () => ({
  http: {
    get: vi.fn(),
    getPage: vi.fn(),
    post: vi.fn(),
    downloadFile: vi.fn(),
  },
}));

import { API_ENDPOINTS } from "@/shared/api/endpoints";
import { http } from "@/shared/api/http";
import { useAuthStore } from "@/shared/store/auth.store";
import { businessToday } from "@/shared/utils/date-time";
import ImportsReport from "./ImportsReport";

const NOW = `${businessToday().format("YYYY-MM-DD")}T00:05:00+07:00`;
const NO_HISTORY = "Máy chủ chưa lưu lịch sử nguồn này";

const SKU_REPORTS = [
  {
    import_report_id: "sku-1",
    file_name: "sku_a.xlsx",
    mode: "COMMIT",
    status: "COMMITTED",
    created_at: NOW,
    total_rows: 10,
    valid_rows: 7,
    error_rows: 3,
    row_counts: { valid: 7, duplicate: 1, invalid: 2 },
  },
];
const request = (no: string) => ({
  id: no,
  import_no: no,
  source_file_name: `${no}.xlsx`,
  status: "CONSUMED",
  total_rows: 4,
  valid_rows: 4,
  error_rows: 0,
  uploaded_at: NOW,
});

function mount(
  permissionCodes: string[],
  options: { skuFails?: boolean } = {},
) {
  useAuthStore.setState({ isSuperAdmin: false, permissionCodes });
  vi.mocked(http.get).mockImplementation(async (url: string) =>
    url === API_ENDPOINTS.REPORTS_IMPORT_MATCH
      ? { batches: [request("toa-1"), request("toa-2")], rows: [] }
      : { connections: [] },
  );
  vi.mocked(http.getPage).mockImplementation(async (url: string) => {
    if (url === API_ENDPOINTS.SKU_IMPORT_REPORTS && options.skuFails)
      throw new Error("hỏng");
    const data = url === API_ENDPOINTS.SKU_IMPORT_REPORTS ? SKU_REPORTS : [];
    return {
      data,
      meta: {
        current_page: 1,
        last_page: 1,
        total: data.length,
        per_page: 200,
      },
    } as never;
  });
  renderWithProviders(<ImportsReport />);
}

const statusTable = () =>
  screen.findByRole("table", { name: /Tình trạng nguồn theo/ });
const row = (table: HTMLElement, name: string) =>
  within(table).getByRole("rowheader", { name }).closest("tr")!;
const calledSku = () =>
  vi
    .mocked(http.getPage)
    .mock.calls.some(([url]) => url === API_ENDPOINTS.SKU_IMPORT_REPORTS);

describe("Báo cáo nhập dữ liệu", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanupTestState);

  it("cộng hai nguồn có lịch sử, nguồn chưa có thì nói rõ chứ không ghi 0", async () => {
    mount(["report.view", "sku.manage"]);
    const table = await statusTable();
    for (const name of [
      "Dòng hàng phiếu nhập",
      "Serial nhập kho",
      "Serial xuất kho",
      "Danh mục App PV",
    ])
      expect(row(table, name)).toHaveTextContent(`${NO_HISTORY}––`);
    // 10 dòng SKU + hai toa mỗi toa 4 dòng.
    const cells = within(table).getAllByRole("row").at(-1)!;
    expect(cells).toHaveTextContent("18");
    expect(cells).toHaveTextContent("3 lần");
  });

  it("thiếu sku.manage thì không gọi API đó, hàng SKU ghi cần quyền", async () => {
    mount(["report.view"]);
    const table = await statusTable();
    expect(row(table, "Danh mục SKU")).toHaveTextContent(/Cần quyền/);
    expect(within(table).getAllByRole("row").at(-1)).toHaveTextContent("8");
    expect(calledSku()).toBe(false);
    expect(
      within(screen.getByRole("group", { name: "Nguồn dữ liệu" })).queryByRole(
        "button",
        { name: /Danh mục SKU/ },
      ),
    ).toBeNull();
  });

  it("một nguồn lỗi thì chỉ hàng đó báo lỗi, phần còn lại vẫn dùng được", async () => {
    mount(["report.view", "sku.manage"], { skuFails: true });
    const table = await statusTable();
    const failed = row(table, "Danh mục SKU");
    await waitFor(() =>
      expect(failed).toHaveTextContent(/Không tải được nguồn này/),
    );
    expect(
      within(failed).getByRole("button", { name: "Thử lại" }),
    ).toBeVisible();
    expect(row(table, "Toa yêu cầu xuất")).toHaveTextContent("8");
  });

  it("ô có một lần nhập mở chi tiết, ô nhiều lần thì lọc nhật ký", async () => {
    const user = userEvent.setup();
    Element.prototype.scrollIntoView = vi.fn();
    mount(["report.view", "sku.manage"]);
    const table = await statusTable();
    await user.click(
      within(row(table, "Toa yêu cầu xuất")).getByRole("button"),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    const log = screen.getByRole("table", { name: "Nhật ký nhập dữ liệu" });
    expect(within(log).getAllByRole("row")).toHaveLength(3);
    expect(within(log).queryByText("sku_a.xlsx")).toBeNull();

    await user.click(within(row(table, "Danh mục SKU")).getByRole("button"));
    expect(await screen.findByRole("dialog")).toHaveTextContent("sku_a.xlsx");
  });

  it("đang lọc theo SKU thì xuất tệp máy chủ của nguồn SKU", async () => {
    const user = userEvent.setup();
    mount(["report.view", "report.export", "sku.manage"]);
    await statusTable();
    await user.click(
      within(screen.getByRole("group", { name: "Nguồn dữ liệu" })).getByRole(
        "button",
        { name: /Danh mục SKU/ },
      ),
    );
    await user.click(screen.getByRole("button", { name: "Xuất báo cáo" }));
    await user.click(await screen.findByRole("button", { name: "Xuất Excel" }));
    await waitFor(() => expect(http.downloadFile).toHaveBeenCalledTimes(1));
    expect(
      JSON.stringify(vi.mocked(http.downloadFile).mock.calls[0]),
    ).toContain("import-reports");
  });
});
