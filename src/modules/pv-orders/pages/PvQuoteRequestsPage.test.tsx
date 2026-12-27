import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@/test/test-utils";
import type { PvQuoteRequest } from "@/modules/pv-orders/types/pv-orders.types";

const mocks = vi.hoisted(() => ({
  listPvQuoteRequests: vi.fn(),
  getPvQuoteRequest: vi.fn(),
  getPvQuoteSummary: vi.fn(),
  updatePvQuoteRequest: vi.fn(),
}));
const perms = vi.hoisted(() => ({ canProcessQuote: true }));

vi.mock(
  "@/modules/pv-orders/services/pv-orders.service",
  async (importOriginal) => ({
    ...(await importOriginal<object>()),
    ...mocks,
  }),
);
vi.mock(
  "@/modules/pv-orders/pages/pv-orders-utils",
  async (importOriginal) => ({
    ...(await importOriginal<object>()),
    usePvOrderPermissions: () => perms,
  }),
);

import { PvQuoteRequestsPage } from "@/modules/pv-orders/pages/PvQuoteRequestsPage";

const QUOTE: PvQuoteRequest = {
  id: "q1",
  code: "YC00012",
  status: "RECEIVED",
  full_name: "Lê Hoàng Long",
  phone: "0900000104",
  province_code: "HN",
  note: "Báo giá giúp mình cho xưởng 5 thợ",
  item_count: 2,
  items: [
    {
      line_no: 1,
      product_id: "p1",
      sku_code: "D034301",
      product_name: "Bộ đầu tuýp 94 chi tiết",
      quantity: 2,
    },
    {
      line_no: 2,
      product_id: "p2",
      sku_code: "D034302",
      product_name: "Cờ lê 45 răng",
      quantity: 3,
    },
  ],
  assignee_id: null,
  assignee_name: null,
  internal_note: null,
  converted_order_id: null,
  handled_at: null,
  pii_masked: false,
  version: 1,
  created_at: "2026-12-26T03:14:00Z",
} as PvQuoteRequest;

const openDrawer = async () => {
  renderWithProviders(<PvQuoteRequestsPage />);
  await userEvent.click(await screen.findByRole("button", { name: "YC00012" }));
  await screen.findByTestId("pvo-quote-items");
  return screen.getByRole("dialog", { name: /YC00012/ });
};

describe("PvQuoteRequestsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    perms.canProcessQuote = true;
    mocks.listPvQuoteRequests.mockResolvedValue({
      data: [QUOTE],
      meta: { current_page: 1, per_page: 10, total: 1, last_page: 1 },
    });
    mocks.getPvQuoteRequest.mockResolvedValue(QUOTE);
    mocks.getPvQuoteSummary.mockResolvedValue({
      by_status: { RECEIVED: 1, CONTACTED: 4, CONVERTED: 0, CLOSED: 0 },
      total: 5,
    });
    mocks.updatePvQuoteRequest.mockResolvedValue({
      ...QUOTE,
      status: "CONTACTED",
      version: 2,
    });
  });

  it("lists requests in the shared frame with status as its own column", async () => {
    renderWithProviders(<PvQuoteRequestsPage />);
    const table = await screen.findByTestId("pvo-quotes-table");
    expect(await within(table).findByText("YC00012")).toBeInTheDocument();
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((cell) => cell.textContent),
    ).toEqual([
      "#",
      "Mã yêu cầu",
      "Trạng thái",
      "Khách hàng",
      "Sản phẩm quan tâm",
      "Người xử lý",
      "Gửi lúc",
      "Chức năng",
    ]);
    expect(screen.queryByRole("tab")).toBeNull();
  });

  it("shows counts in the status filter and filters by it", async () => {
    renderWithProviders(<PvQuoteRequestsPage />);
    await screen.findByText("YC00012");
    await userEvent.click(screen.getByRole("combobox", { name: /Trạng thái/ }));
    await userEvent.click(
      await screen.findByRole("option", { name: /\(4\)$/ }),
    );
    await waitFor(() =>
      expect(mocks.listPvQuoteRequests).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: "CONTACTED", page: 1 }),
      ),
    );
  });

  it("searches only once the phone number is complete", async () => {
    renderWithProviders(<PvQuoteRequestsPage />);
    await screen.findByText("YC00012");
    const input = screen.getByRole("textbox", { name: /số điện thoại/ });
    await userEvent.type(input, "09000");
    expect(
      await screen.findByText("Nhập đủ số điện thoại để tìm."),
    ).toBeInTheDocument();
    expect(mocks.listPvQuoteRequests).toHaveBeenCalledTimes(1);
    await userEvent.type(input, "00104");
    await waitFor(() =>
      expect(mocks.listPvQuoteRequests).toHaveBeenLastCalledWith(
        expect.objectContaining({ q: "0900000104" }),
      ),
    );
  });

  it("saves the note being typed together with the status change", async () => {
    const dialog = await openDrawer();
    expect(within(dialog).getByText(QUOTE.note!)).toBeInTheDocument();
    await userEvent.type(
      within(dialog).getByRole("textbox"),
      "Đã gọi, hẹn báo giá",
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: /đã liên hệ/i }),
    );
    expect(mocks.updatePvQuoteRequest).toHaveBeenCalledTimes(1);
    expect(mocks.updatePvQuoteRequest).toHaveBeenCalledWith("q1", 1, {
      status: "CONTACTED",
      assign_to_me: true,
      internal_note: "Đã gọi, hẹn báo giá",
    });
  });

  it("keeps the typed note and reloads when someone else changed the request", async () => {
    mocks.updatePvQuoteRequest.mockRejectedValue(
      Object.assign(new Error("stale"), {
        isAxiosError: true,
        response: { status: 412, data: {} },
      }),
    );
    const dialog = await openDrawer();
    const box = within(dialog).getByRole("textbox");
    await userEvent.type(box, "Khách bận");
    await userEvent.click(
      within(dialog).getByRole("button", { name: /Lưu ghi chú/ }),
    );
    await waitFor(() =>
      expect(mocks.getPvQuoteRequest).toHaveBeenCalledTimes(2),
    );
    expect(box).toHaveValue("Khách bận");
  });

  it("is read-only without the processing permission", async () => {
    perms.canProcessQuote = false;
    const dialog = await openDrawer();
    expect(within(dialog).queryByRole("textbox")).toBeNull();
    expect(
      within(dialog).queryByRole("button", { name: /đã liên hệ/i }),
    ).toBeNull();
  });
});
