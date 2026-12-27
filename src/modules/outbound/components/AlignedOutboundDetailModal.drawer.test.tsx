import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { cleanupTestState } from "@/test/setup";
import { renderWithProviders } from "@/test/test-utils";
import { translate } from "@/shared/i18n/useT";

const service = vi.hoisted(() => ({
  fetchOutboundDetail: vi.fn(),
  fetchPackingLabels: vi.fn(),
  fetchPrinterConfigs: vi.fn(),
  resendOutwardVoucher: vi.fn(),
  cancelOutwardVoucher: vi.fn(),
  getOutwardVoucher: vi.fn(),
}));

const can = vi.fn((_code: string) => true);
vi.mock(
  "@/modules/outbound/services/alignedOutboundService",
  async (importOriginal) => ({
    ...(await importOriginal<
      typeof import("@/modules/outbound/services/alignedOutboundService")
    >()),
    fetchOutboundDetail: service.fetchOutboundDetail,
    fetchPackingLabels: service.fetchPackingLabels,
    fetchPrinterConfigs: service.fetchPrinterConfigs,
  }),
);

vi.mock(
  "@/modules/outbound/services/outward-voucher.service",
  async (importOriginal) => ({
    ...(await importOriginal<
      typeof import("@/modules/outbound/services/outward-voucher.service")
    >()),
    resendOutwardVoucher: service.resendOutwardVoucher,
    cancelOutwardVoucher: service.cancelOutwardVoucher,
    getOutwardVoucher: service.getOutwardVoucher,
  }),
);
vi.mock("@/shared/components/permission", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/components/permission")>()),
  useHasPermission: () => can,
}));

import { AlignedOutboundDetailModal } from "./AlignedOutboundDetailModal";

beforeEach(() => {
  can.mockReset().mockReturnValue(true);
  service.getOutwardVoucher.mockReset().mockResolvedValue(VOUCHER);
  service.fetchOutboundDetail.mockReset();
  service.fetchPackingLabels.mockReset().mockResolvedValue([]);
  service.fetchPrinterConfigs.mockReset().mockResolvedValue([]);
});

afterEach(() => cleanupTestState());

const VOUCHER = {
  id: "V-1",
  issue_no: "XK00001",
  type: "SALE",
  status: "CONFIRMED",
  doc_date: "2026-12-27",
  posting_date: "2026-12-27",
  posting_time: "08:00:00",
  warehouse: { id: "WH-1", code: "KHO-HN", name: "Kho HN" },
  source_invoice: null,
  customer: {
    source: "MISA",
    ref: "kh-1",
    code: "KH00001",
    name: "Cửa hàng Minh Phát",
    address: "12 Láng Hạ",
    phone: null,
  },
  form: { issue_reason: "Xuất kho bán hàng" },
  line_notes: [{ position: 1, text: "Giao trước 10 giờ" }],
  lines: [
    {
      line_no: 1,
      sku_id: "SKU-1",
      sku_code: "DCD800P2",
      sku_name: "Máy khoan",
      unit: "Chiếc",
      warehouse_id: "WH-1",
      warehouse_code: "KHO-HN",
      qty: 4,
      issued_qty: 3,
      is_promotion: true,
      cost_account: "632",
      stock_account: "1561",
    },
  ],
  misa: { status: "SENT", error: null, refno: null },
  events: [
    {
      message: "Đã gửi đề nghị sang MISA",
      actor_name: "Kế toán",
      occurred_at: "2026-12-27T08:00:00+07:00",
    },
  ],
  version: 4,
};

/** Mở phiếu xuất gửi MISA; mặc định chờ quét, MISA đã nhận. */
function show(document = {}, misa = {}, operationHistory: unknown[] = []) {
  service.fetchOutboundDetail.mockResolvedValue({
    document: {
      id: "OUT-1",
      code: "XK00001",
      date: "2026-12-27",
      warehouseId: "WH-1",
      warehouseLabel: "KHO-HN - Kho HN",
      outboundRequestId: "REQ-1",
      requestNo: "XK00001",
      recipientName: "Anh Hùng",
      recipientAddress: "",
      expected: 4,
      scanned: 0,
      status: "DRAFT",
      version: 1,
      createdBy: "Kế toán",
      outwardVoucher: {
        id: "V-1",
        type: "SALE",
        version: 4,
        misa: { status: "SENT", error: null, refno: null, ...misa },
        actions: ["edit", "cancel", "resend", "print"],
      },
      ...document,
    },
    lines: [],
    itemMatches: [
      {
        id: "M-1",
        lineId: "L-1",
        skuId: "SKU-1",
        serialNumber: "SN-GO-1",
        quantity: 1,
        status: "REMOVED",
      },
    ],
    movements: [],
    statusHistory: [],
    operationHistory,
  });
  renderWithProviders(
    <AlignedOutboundDetailModal documentId="OUT-1" onClose={vi.fn()} />,
  );
}
/** Giá trị của một ô chỉ xem trong tab Tổng quan. */
const field = (label: string) =>
  screen.getByText(label, { selector: "dt" }).nextElementSibling?.textContent;

describe("OUT-01 document detail drawer", () => {
  it("opens the loading state from the right and closes from the header", () => {
    service.fetchOutboundDetail.mockReturnValue(new Promise(() => {}));
    const onClose = vi.fn();

    renderWithProviders(
      <AlignedOutboundDetailModal documentId="OUT-1" onClose={onClose} />,
    );

    const dialog = screen.getByRole("dialog", { name: "Phiếu xuất kho" });
    expect(dialog.closest(".MuiDrawer-root")).not.toBeNull();
    expect(dialog.closest(".MuiDrawer-root")).toHaveClass(
      "MuiDrawer-anchorRight",
    );
    expect(screen.getByRole("status")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Đóng" }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("keeps the detail content in the right drawer after data loads", async () => {
    service.fetchOutboundDetail.mockResolvedValue({
      document: {
        id: "OUT-1",
        code: "PX-001",
        outboundRequestId: "REQ-1",
        requestNo: "MA-OUT-001",
        date: "2026-11-03T08:15:00",
        warehouseId: "WH-1",
        recipientName: "Đại lý A",
        recipientAddress: "",
        note: "Giao buổi sáng",
        expected: 0,
        scanned: 0,
        status: "POSTED",
        version: 1,
        createdBy: "USER-1",
      },
      lines: [],
      itemMatches: [],
      movements: [],
      statusHistory: [],
      operationHistory: [],
    });

    renderWithProviders(
      <AlignedOutboundDetailModal documentId="OUT-1" onClose={vi.fn()} />,
    );

    const dialog = await screen.findByRole("dialog", {
      name: "Chi tiết phiếu xuất kho · PX-001",
    });
    expect(dialog.closest(".MuiDrawer-root")).toHaveClass(
      "MuiDrawer-anchorRight",
    );
    // Không gửi MISA thì tab đầu chỉ là "Tổng quan"; phiếu đã xuất mở ngay tab này.
    expect(screen.getByRole("tab", { name: "Tổng quan" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(
      screen.getByText("Toa hoặc yêu cầu xuất, không gửi MISA"),
    ).toBeInTheDocument();
    expect(field("Mã toa yêu cầu")).toBe("MA-OUT-001");
    expect(field("Ngày chứng từ")).toBe("03/11/2026");
    expect(screen.getByText("Giao buổi sáng")).toBeInTheDocument();
  });

  it("phiếu không có yêu cầu xuất thì nói rõ vì sao chưa xác nhận được", async () => {
    service.fetchOutboundDetail.mockResolvedValue({
      document: {
        id: "OUT-1",
        code: "PX-001",
        date: "2026-11-03",
        warehouseId: "WH-1",
        outboundRequestId: null,
        requestNo: null,
        recipientName: "Đại lý A",
        recipientAddress: "",
        expected: 0,
        scanned: 0,
        status: "SCANNING",
        version: 1,
        createdBy: "USER-1",
      },
      lines: [],
      itemMatches: [],
      movements: [],
      statusHistory: [],
      operationHistory: [],
    });
    renderWithProviders(
      <AlignedOutboundDetailModal documentId="OUT-1" onClose={vi.fn()} />,
    );

    expect(
      await screen.findByText(
        translate("vi", "outbound.detail.blockMissingRequest"),
      ),
    ).toBeInTheDocument();
  });

  it("phiếu gửi MISA: tab Tổng quan (MISA) có dữ liệu gửi, không có giá", async () => {
    show({ status: "POSTED", scanned: 3 }, { status: "CREATED" });
    const overview = await screen.findByRole("tabpanel", {
      name: "Tổng quan (MISA)",
    });
    expect(
      await within(overview).findByText(/MISA đã sinh chứng từ lúc/),
    ).toBeInTheDocument();
    expect(field("Khách hàng")).toBe("KH00001 · Cửa hàng Minh Phát");
    expect(field("Địa chỉ")).toBe("12 Láng Hạ");
    expect(field("Lý do xuất")).toBe("Xuất kho bán hàng");
    const row = within(overview).getByText("DCD800P2").closest("tr")!;
    expect(row).toHaveTextContent("1DCD800P2Máy khoanCóKHO-HN6321561Chiếc43");
    expect(within(overview).getByText("Giao trước 10 giờ")).toBeInTheDocument();
    expect(within(overview).queryByText(/đơn giá|thành tiền/i)).toBeNull();
    expect(
      within(overview).getByText("Đã gửi đề nghị sang MISA"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Đã khóa – chứng từ đã hạch toán trên MISA."),
    ).toBeInTheDocument();
  });

  it("lỗi MISA: tab Quét hàng báo và mở sang Tổng quan để gửi lại, sửa, hủy", async () => {
    service.resendOutwardVoucher.mockResolvedValue({ issue_no: "XK00001" });
    show({}, { status: "ERROR", error: "Mã hàng chưa có trên MISA" });
    expect(
      await screen.findByRole("tab", { name: "Quét hàng" }),
    ).toHaveAttribute("aria-selected", "true");
    for (const name of ["Sửa thông tin", "Hủy phiếu xuất"])
      expect(screen.getByRole("button", { name })).toBeEnabled();
    fireEvent.click(
      screen.getByRole("button", { name: "Xem phần Kế toán (MISA)" }),
    );
    expect(
      within(
        await screen.findByRole("tabpanel", { name: "Tổng quan (MISA)" }),
      ).getByText("Mã hàng chưa có trên MISA"),
    ).toBeInTheDocument();
    // Nút Sửa chuyển lên cạnh phần Kế toán (MISA), không lặp ở chân phiếu.
    expect(screen.getByRole("button", { name: "Sửa" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Sửa thông tin" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Gửi lại MISA" }));
    await waitFor(() =>
      expect(service.resendOutwardVoucher).toHaveBeenCalledWith("V-1"),
    );
  });

  it("chỉ hiện việc người dùng có quyền làm, hủy phiếu phải có lý do", async () => {
    can.mockImplementation((code) => code === "outbound.cancel");
    service.cancelOutwardVoucher.mockResolvedValue({ issue_no: "XK00001" });
    show();
    fireEvent.click(
      await screen.findByRole("button", { name: "Hủy phiếu xuất" }),
    );
    expect(screen.queryByRole("button", { name: "Sửa thông tin" })).toBeNull();
    const dialog = within(
      screen.getByRole("dialog", { name: "Hủy phiếu xuất XK00001?" }),
    );
    const confirm = dialog.getByRole("button", { name: "Hủy phiếu xuất" });
    expect(confirm).toBeDisabled();
    fireEvent.change(dialog.getByLabelText(/Lý do hủy/), {
      target: { value: "Khách đổi ý" },
    });
    fireEvent.click(confirm);
    await waitFor(() =>
      expect(service.cancelOutwardVoucher).toHaveBeenCalledWith(
        "V-1",
        4,
        "Khách đổi ý",
      ),
    );
  });

  it("tab Lịch sử ghi ai quét, ai gỡ và mở ra được từng mã", async () => {
    const at = (minute: number) => `2026-12-27T08:0${minute}:00+07:00`;
    show({}, {}, [
      {
        id: "created-1",
        action: "CREATE",
        actorName: "Kế toán",
        note: "",
        occurredAt: at(0),
      },
      {
        id: "scan-M-1",
        action: "SCAN",
        actorName: "An quét",
        note: "DCD800P2 · SL 1",
        occurredAt: at(1),
      },
      {
        id: "remove-M-1",
        action: "REMOVE",
        actorName: "Bình gỡ",
        note: "DCD800P2 · SL 1",
        occurredAt: at(2),
      },
    ]);
    fireEvent.click(await screen.findByRole("tab", { name: "Lịch sử (3)" }));
    const history = screen.getByRole("tabpanel", { name: "Lịch sử thao tác" });
    expect(within(history).getByText("Tạo phiếu xuất")).toBeInTheDocument();
    expect(within(history).getByText("Bình gỡ")).toBeInTheDocument();
    fireEvent.click(
      within(history).getByRole("button", { name: "Xem từng lượt quét" }),
    );
    expect(
      within(history).getByRole("table", { name: "Xem từng lượt quét" }),
    ).toHaveTextContent("SN-GO-1");
  });

  it("nút In phiếu xuất mở hộp chọn mẫu, xem trước đúng phiếu đang mở", async () => {
    show();
    fireEvent.click(
      await screen.findByRole("button", { name: "In phiếu xuất" }),
    );
    expect(
      await screen.findByRole("dialog", { name: "Chọn mẫu in phiếu xuất" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("radio", { name: /^Mẫu \d/ })).toHaveLength(3);
    expect(screen.getByRole("region", { name: "Xem trước" })).toHaveTextContent(
      "Số: XK00001",
    );
  });
});
