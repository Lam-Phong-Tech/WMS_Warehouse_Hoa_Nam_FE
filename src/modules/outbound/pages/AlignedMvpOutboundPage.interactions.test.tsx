import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { useLocation } from "react-router-dom";
import { cleanupTestState } from "@/test/setup";
import { renderWithProviders } from "@/test/test-utils";
import type {
  OutboundDocumentRecord,
  OutboundStatus,
} from "@/modules/outbound/services/alignedOutboundService";

const mocks = vi.hoisted(() => ({
  can: vi.fn(() => true),
  fetchOutboundDocuments: vi.fn(),
  invalidateStockDerived: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/shared/components/permission", () => ({
  useHasPermission: () => mocks.can,
}));
vi.mock("@/modules/outbound/services/alignedOutboundService", () => ({
  fetchOutboundDocuments: mocks.fetchOutboundDocuments,
}));
vi.mock("@/shared/cache/invalidation", () => ({
  invalidateStockDerived: mocks.invalidateStockDerived,
}));
vi.mock("@/modules/outbound/components/OutboundIntakeModal", () => ({
  OutboundIntakeModal: ({
    onClose,
    onConsumed,
  }: {
    onClose: () => void;
    onConsumed: (documentIds: string[]) => void;
  }) => (
    <div role="dialog" aria-label="Tiếp nhận kiểm thử">
      <button type="button" onClick={onClose}>
        Đóng tiếp nhận
      </button>
      <button
        type="button"
        onClick={() => onConsumed(["OUT-NEW", "OUT-SECOND"])}
      >
        Xác nhận tiếp nhận kiểm thử
      </button>
    </div>
  ),
}));
vi.mock("@/modules/outbound/components/AlignedOutboundDetailModal", () => ({
  AlignedOutboundDetailModal: ({
    documentId,
    onClose,
    onChanged,
  }: {
    documentId: string;
    onClose: () => void;
    onChanged: () => void;
  }) => (
    <div role="dialog" aria-label="Chi tiết kiểm thử">
      <span>{documentId}</span>
      <button type="button" onClick={onClose}>
        Đóng chi tiết
      </button>
      <button type="button" onClick={onChanged}>
        Cập nhật phiếu kiểm thử
      </button>
    </div>
  ),
}));

import AlignedMvpOutboundPage from "./AlignedMvpOutboundPage";

type ListParams = {
  page?: number;
  per_page?: number;
  search?: string;
  status?: string;
  sortOrder?: "asc" | "desc";
};
const STATUSES: OutboundStatus[] = ["CANCELLED", "DRAFT", "SCANNING", "POSTED"];
const ROWS: OutboundDocumentRecord[] = Array.from(
  { length: 23 },
  (_, index) => {
    const number = index + 1;
    return {
      id: `OUT-${number}`,
      code: `PX-${String(number).padStart(3, "0")}`,
      date: "2026-09-20T09:00:00+07:00",
      warehouseId: "WH-1",
      outboundRequestId: `REQ-${number}`,
      requestNo: `YCX-${number}`,
      recipientName:
        number === 23
          ? "Đại lý trang sau"
          : number % 3 === 0
            ? "Đại lý A"
            : "Đại lý B",
      recipientAddress: "Hà Nội",
      note: number % 2 === 0 ? "giao gấp" : "giao thường",
      expected: 10,
      scanned: number % 4 === 3 ? 10 : 2,
      status: STATUSES[number % 4],
      version: 1,
      createdBy: "Nhân viên kho",
    };
  },
);
function listResult(params: ListParams) {
  const matching = ROWS.filter(
    (row) =>
      (!params.status || row.status === params.status) &&
      (!params.search || `${row.code} ${row.note}`.includes(params.search)),
  );
  const ordered = params.sortOrder === "asc" ? matching.toReversed() : matching;
  const page = params.page ?? 1;
  const size = params.per_page ?? 10;
  const offset = (page - 1) * size;
  return {
    data: ordered.slice(offset, offset + size),
    meta: {
      total: ordered.length,
      current_page: page,
      per_page: size,
      last_page: Math.max(1, Math.ceil(ordered.length / size)),
    },
    statusCounts: { DRAFT: 6, SCANNING: 6, POSTED: 6, CANCELLED: 5 },
  };
}
function LocationState() {
  return <output aria-label="Địa chỉ hiện tại">{useLocation().search}</output>;
}
function renderPage(entry = "/outbound?screen=OUT-01") {
  return renderWithProviders(
    <>
      <AlignedMvpOutboundPage />
      <LocationState />
    </>,
    [entry],
  );
}
async function settleInitialSearchTimer() {
  await act(async () => {
    await new Promise((resolve) => window.setTimeout(resolve, 270));
  });
}
function dataRows() {
  return within(screen.getByRole("table")).getAllByRole("row").slice(1);
}

beforeEach(() => {
  mocks.can.mockReset().mockReturnValue(true);
  mocks.fetchOutboundDocuments
    .mockReset()
    .mockImplementation((params: ListParams) =>
      Promise.resolve(listResult(params)),
    );
  mocks.invalidateStockDerived.mockClear();
  vi.spyOn(window.history, "back").mockImplementation(() => {});
  window.history.replaceState({}, "");
});
afterEach(() => {
  cleanup();
  cleanupTestState();
  vi.restoreAllMocks();
});

describe("OUT-01 · list controls and filtering", () => {
  it("sắp theo Ngày hỏi lại máy chủ, cột khác sắp trong trang", async () => {
    renderPage();
    await screen.findByText("PX-001");
    const sort = async (column: string, item: string) => {
      fireEvent.click(
        within(screen.getByRole("columnheader", { name: column })).getByRole(
          "button",
        ),
      );
      fireEvent.click(await screen.findByRole("menuitemradio", { name: item }));
    };
    await sort("Số phiếu xuất", "Giảm dần");
    expect(dataRows()[0]).toHaveTextContent("PX-010");
    expect(mocks.fetchOutboundDocuments).toHaveBeenCalledTimes(1);

    await sort("Ngày", "Tăng dần");
    await waitFor(() =>
      expect(mocks.fetchOutboundDocuments).toHaveBeenLastCalledWith(
        expect.objectContaining({ sortOrder: "asc", page: 1 }),
      ),
    );
  });

  it("debounces and trims the search before requesting matching documents", async () => {
    renderPage();
    await screen.findByText("PX-001");
    const count = mocks.fetchOutboundDocuments.mock.calls.length;

    fireEvent.change(screen.getByRole("textbox", { name: "Tìm phiếu xuất" }), {
      target: { value: "   giao gấp   " },
    });
    expect(mocks.fetchOutboundDocuments).toHaveBeenCalledTimes(count);
    await waitFor(() => {
      expect(mocks.fetchOutboundDocuments).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: "giao gấp", page: 1 }),
      );
    });
    await waitFor(() =>
      expect(screen.queryByText("PX-001")).not.toBeInTheDocument(),
    );
    expect(screen.getByText("PX-002")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Xóa từ khóa" }));
    await waitFor(() => {
      expect(mocks.fetchOutboundDocuments).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: undefined, page: 1 }),
      );
    });
    expect(screen.getByRole("textbox", { name: "Tìm phiếu xuất" })).toHaveValue(
      "",
    );
  });

  it("tab trạng thái có số phiếu và lọc ở máy chủ", async () => {
    renderPage();
    await screen.findByText("PX-001");
    expect(screen.getByRole("tab", { name: "Tất cả (23)" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    fireEvent.click(screen.getByRole("tab", { name: "Đang quét (6)" }));
    await waitFor(() => expect(dataRows()).toHaveLength(6));
    expect(mocks.fetchOutboundDocuments).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: "SCANNING", page: 1 }),
    );
  });

  it("changes server pages and resets to page one when the page size changes", async () => {
    renderPage();
    await screen.findByText("PX-001");
    await settleInitialSearchTimer();
    fireEvent.click(screen.getByRole("button", { name: "Go to page 2" }));
    await screen.findByText("PX-011");
    expect(screen.getByText("Hiển thị 11–20 trong 23")).toBeInTheDocument();
    expect(mocks.fetchOutboundDocuments).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 2, per_page: 10 }),
    );

    fireEvent.mouseDown(screen.getByLabelText("Số dòng mỗi trang"));
    fireEvent.click(await screen.findByRole("option", { name: "20 / trang" }));
    await screen.findByText("PX-001");
    expect(dataRows()).toHaveLength(20);
    expect(screen.getByText("Hiển thị 1–20 trong 23")).toBeInTheDocument();
    expect(mocks.fetchOutboundDocuments).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 1, per_page: 20 }),
    );
  });
});

describe("OUT-01 · preserved outbound overlays", () => {
  it("opens the detail drawer from anywhere on an outbound row", async () => {
    renderPage();
    await screen.findByText("PX-001");
    fireEvent.click(screen.getByText("PX-001"));
    expect(
      screen.getByRole("dialog", { name: "Chi tiết kiểm thử" }),
    ).toHaveTextContent("OUT-1");
  });

  it("consumes intake, opens the first resulting document and invalidates stock-derived data", async () => {
    renderPage();
    await screen.findByText("PX-001");
    fireEvent.click(
      screen.getByRole("button", { name: "Tiếp nhận yêu cầu xuất" }),
    );
    expect(
      screen.getByRole("dialog", { name: "Tiếp nhận kiểm thử" }),
    ).toBeInTheDocument();
    const requestsBefore = mocks.fetchOutboundDocuments.mock.calls.length;
    fireEvent.click(
      screen.getByRole("button", { name: "Xác nhận tiếp nhận kiểm thử" }),
    );

    expect(
      screen.queryByRole("dialog", { name: "Tiếp nhận kiểm thử" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("dialog", { name: "Chi tiết kiểm thử" }),
    ).toHaveTextContent("OUT-NEW");
    expect(
      screen.getByRole("dialog", { name: "Chi tiết kiểm thử" }),
    ).not.toHaveTextContent("OUT-SECOND");
    expect(mocks.invalidateStockDerived).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(mocks.fetchOutboundDocuments).toHaveBeenCalledTimes(
        requestsBefore + 1,
      );
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Cập nhật phiếu kiểm thử" }),
    );
    expect(mocks.invalidateStockDerived).toHaveBeenCalledTimes(2);
  });

  it.each(["OUT-03", "OUT-02", "LBL-01", "RFID-01"])(
    "opens and consumes the %s detail deep link while preserving other search parameters",
    async (detailScreen) => {
      renderPage(`/outbound?screen=${detailScreen}&id=OUT-DEEP&context=keep`);
      expect(
        await screen.findByRole("dialog", { name: "Chi tiết kiểm thử" }),
      ).toHaveTextContent("OUT-DEEP");
      expect(screen.getByLabelText("Địa chỉ hiện tại")).toHaveTextContent(
        "?screen=OUT-01&context=keep",
      );
      expect(screen.getByLabelText("Địa chỉ hiện tại")).not.toHaveTextContent(
        "id=",
      );
    },
  );

  it("opens the intake deep link and browser Back dismisses it on the list route", async () => {
    renderPage("/outbound?screen=OUT-REQ-01");
    expect(
      await screen.findByRole("dialog", { name: "Tiếp nhận kiểm thử" }),
    ).toBeInTheDocument();
    expect(window.history.state).toEqual(
      expect.objectContaining({ wmsOverlay: "OUT-01-overlay" }),
    );
    fireEvent.popState(window, { state: {} });
    expect(
      screen.queryByRole("dialog", { name: "Tiếp nhận kiểm thử" }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Địa chỉ hiện tại")).toHaveTextContent(
      "?screen=OUT-01",
    );
  });

  it("opens the selected row and consumes its overlay entry when closing", async () => {
    renderPage();
    const code = await screen.findByText("PX-001");
    fireEvent.click(
      within(code.closest("tr")!).getByRole("button", { name: "Quét hàng" }),
    );
    expect(
      screen.getByRole("dialog", { name: "Chi tiết kiểm thử" }),
    ).toHaveTextContent("OUT-1");
    fireEvent.click(screen.getByRole("button", { name: "Đóng chi tiết" }));
    expect(
      screen.queryByRole("dialog", { name: "Chi tiết kiểm thử" }),
    ).not.toBeInTheDocument();
    expect(window.history.back).toHaveBeenCalledTimes(1);
  });
});
