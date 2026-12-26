import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { cleanupTestState } from "@/test/setup";
import { renderWithProviders } from "@/test/test-utils";
import { translate } from "@/shared/i18n/useT";

const service = vi.hoisted(() => ({
  fetchOutboundDetail: vi.fn(),
  fetchPackingLabels: vi.fn(),
  fetchPrinterConfigs: vi.fn(),
  resendOutwardVoucher: vi.fn(),
}));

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
  }),
);
vi.mock("@/shared/components/permission", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/components/permission")>()),
  useHasPermission: () => () => true,
}));

import { AlignedOutboundDetailModal } from "./AlignedOutboundDetailModal";

beforeEach(() => {
  service.fetchOutboundDetail.mockReset();
  service.fetchPackingLabels.mockReset().mockResolvedValue([]);
  service.fetchPrinterConfigs.mockReset().mockResolvedValue([]);
});

afterEach(() => cleanupTestState());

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
    });

    renderWithProviders(
      <AlignedOutboundDetailModal documentId="OUT-1" onClose={vi.fn()} />,
    );

    const dialog = await screen.findByRole("dialog", {
      name: "Phiếu xuất kho PX-001",
    });
    expect(dialog.closest(".MuiDrawer-root")).toHaveClass(
      "MuiDrawer-anchorRight",
    );
    expect(
      screen.getByText("Toa hoặc yêu cầu xuất, không gửi MISA · MA-OUT-001"),
    ).toBeInTheDocument();
    expect(screen.getByText("03-11-2026")).toBeInTheDocument();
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

  it("phiếu xuất gửi MISA: nêu lỗi MISA, gửi lại được, sửa và hủy qua chứng từ", async () => {
    service.resendOutwardVoucher.mockResolvedValue({ issue_no: "XK00001" });
    service.fetchOutboundDetail.mockResolvedValue({
      document: {
        id: "OUT-1",
        code: "XK00001",
        date: "2026-12-27",
        warehouseId: "WH-1",
        outboundRequestId: "REQ-1",
        requestNo: "XK00001",
        recipientName: "Anh Hùng",
        recipientAddress: "",
        expected: 0,
        scanned: 0,
        status: "DRAFT",
        version: 1,
        createdBy: "USER-1",
        outwardVoucher: {
          id: "V-1",
          type: "SALE",
          version: 4,
          misa: {
            status: "ERROR",
            error: "Mã hàng chưa có trên MISA",
            refno: null,
          },
          actions: ["edit", "cancel", "resend", "print"],
        },
      },
      lines: [],
      itemMatches: [],
      movements: [],
      statusHistory: [],
    });
    renderWithProviders(
      <AlignedOutboundDetailModal documentId="OUT-1" onClose={vi.fn()} />,
    );

    expect(
      await screen.findByText("Mã hàng chưa có trên MISA"),
    ).toBeInTheDocument();
    expect(screen.getByText("Phiếu xuất bán hàng")).toBeInTheDocument();
    for (const name of ["Sửa thông tin", "Hủy phiếu xuất"])
      expect(screen.getByRole("button", { name })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Gửi lại MISA" }));
    await waitFor(() =>
      expect(service.resendOutwardVoucher).toHaveBeenCalledWith("V-1"),
    );
  });
});
