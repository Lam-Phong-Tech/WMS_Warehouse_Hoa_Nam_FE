import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import OutboundReport from "./OutboundReport";

const source = vi.hoisted(() => ({
  flowError: null as unknown,
  reversalError: null as unknown,
  matchError: null as unknown,
  refetchMatch: vi.fn(),
}));

vi.mock("@/modules/reports/inventory-flow/inventory-flow-api", () => ({
  useInventoryFlowSnapshot: () => ({
    snapshot: { rows: [], ledger: [], documents: [], daily: [] },
    loading: false,
    fetching: false,
    error: source.flowError ?? source.reversalError,
    coreError: source.flowError,
    refetch: vi.fn(),
  }),
}));
vi.mock("@/modules/reports/operations/report-data", async (original) => ({
  ...(await original<object>()),
  useImportMatch: () => ({
    data: undefined,
    isLoading: false,
    isFetching: false,
    error: source.matchError,
    refetch: source.refetchMatch,
  }),
}));
vi.mock("./outbound-report-api", () => ({
  useOutboundRecords: () => ({ requestNos: new Map(), recipients: new Map() }),
}));
vi.mock("../DocumentHistoryExport", () => ({
  DocumentHistoryExport: () => null,
}));
vi.mock("@/modules/outbound/components/AlignedOutboundDetailModal", () => ({
  AlignedOutboundDetailModal: ({ documentId }: { documentId: string }) => (
    <div role="dialog">{documentId}</div>
  ),
}));

const show = (path = "/reports/outbound-flow") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <OutboundReport />
    </MemoryRouter>,
  );

describe("màn Báo cáo xuất kho", () => {
  beforeEach(() => {
    source.flowError = null;
    source.reversalError = null;
    source.matchError = null;
    source.refetchMatch.mockClear();
  });

  it("đối chiếu toa lỗi thì chỉ hai khối đó báo, phần còn lại vẫn xem được", () => {
    source.matchError = new Error("500");
    show();
    expect(screen.getAllByRole("alert")).toHaveLength(2);
    expect(screen.getByText("Phiếu xuất trong kỳ")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Thử lại" })[0]);
    expect(source.refetchMatch).toHaveBeenCalledOnce();
  });

  it("nguồn chính lỗi thì không hiện số 0 thay cho số liệu", () => {
    source.flowError = new Error("500");
    show();
    expect(screen.queryByText("Phiếu xuất trong kỳ")).toBeNull();
    expect(screen.getByRole("button", { name: "Thử lại" })).toBeInTheDocument();
  });

  it("chỉ thiếu danh sách phiếu đảo thì vẫn hiện số và nói rõ phần thiếu", () => {
    source.reversalError = new Error("403");
    show();
    expect(screen.getByText("Phiếu xuất trong kỳ")).toBeInTheDocument();
    expect(
      screen.getByText(/Chưa tải được danh sách phiếu đảo/),
    ).toBeInTheDocument();
  });

  it("mở thẳng phiếu theo đường dẫn", () => {
    show("/reports/outbound-flow?document=abc");
    expect(screen.getByRole("dialog")).toHaveTextContent("abc");
  });
});
