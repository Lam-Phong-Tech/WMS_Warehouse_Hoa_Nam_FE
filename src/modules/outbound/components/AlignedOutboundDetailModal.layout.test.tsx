import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { cleanupTestState } from "@/test/setup";
import { renderWithProviders } from "@/test/test-utils";
import { translate } from "@/shared/i18n/useT";

const services = vi.hoisted(() => ({
  fetchOutboundDetail: vi.fn(),
  fetchPackingLabels: vi.fn(),
  fetchPrinterConfigs: vi.fn(),
  fetchAvailableQtyBySku: vi.fn(),
  findOutboundCarton: vi.fn(),
  scanOutboundCarton: vi.fn(),
  scanOutboundItem: vi.fn(),
  postOutboundIssue: vi.fn(),
  checkOutboundScanImport: vi.fn(),
}));

vi.mock("@/modules/outbound/services/alignedOutboundService", () => services);
vi.mock("@/shared/components/permission", () => ({
  useHasPermission: () => () => true,
}));
vi.mock("@/shared/components/DocumentAttachmentsPanel", () => ({
  DocumentAttachmentsPanel: () => (
    <div data-testid="attachments-panel">Chứng từ đính kèm</div>
  ),
}));
vi.mock("@/shared/components/forms/CameraScanModal", () => ({
  CameraScanModal: () => null,
}));
vi.mock("@/modules/outbound/components/PackingLabelPreviewDialog", () => ({
  PackingLabelPreviewDialog: () => null,
}));
vi.mock("./OutboundEditInfoModal", () => ({
  OutboundEditInfoModal: () => <div data-testid="edit-info-modal" />,
}));

import { AlignedOutboundDetailModal } from "./AlignedOutboundDetailModal";

beforeEach(() => {
  services.fetchOutboundDetail.mockResolvedValue({
    document: {
      id: "OUT-1",
      code: "PX-20261103-001",
      date: "2026-11-03",
      warehouseId: "WH-1",
      outboundRequestId: "REQ-1",
      recipientName: "Dự án tưới tiêu Krông Pắc",
      recipientAddress: "",
      expected: 1,
      scanned: 1,
      status: "POSTED",
      version: 1,
      createdBy: "USER-1",
    },
    lines: [
      {
        id: "LINE-1",
        documentId: "OUT-1",
        productId: "SKU-1",
        skuCode: "SKU-001",
        expected: 1,
        scanned: 1,
        remaining: 0,
      },
    ],
    itemMatches: [],
    movements: [],
    statusHistory: [],
    operationHistory: [],
  });
  services.fetchPackingLabels.mockResolvedValue([
    {
      id: "LABEL-1",
      version: 1,
      documentId: "OUT-1",
      labelCode: "PL-PX-20261103-001",
      sourceRequestNo: "MA-OUT-20261103-001",
      recipientName: "Dự án tưới tiêu Krông Pắc",
      itemCount: 1,
      skuCount: 1,
      status: "READY_TO_PRINT",
    },
  ]);
  services.fetchPrinterConfigs.mockResolvedValue([
    {
      id: "PRINTER-1",
      code: "P-01",
      name: "Máy in kho",
      status: "ACTIVE",
    },
  ]);
  services.fetchAvailableQtyBySku.mockResolvedValue({ "SKU-1": 1 });
});

afterEach(() => cleanupTestState());

it.each([
  ["CANCELLED", "Đã hủy", "error"],
  ["POSTED", "Đã xuất", "success"],
  ["SCANNING", "Đang quét", "info"],
  ["DRAFT", "Chờ quét", "secondary"],
])("uses the semantic status color for %s", async (status, label, color) => {
  const detail = await services.fetchOutboundDetail();
  services.fetchOutboundDetail.mockResolvedValue({
    ...detail,
    document: { ...detail.document, status },
  });
  renderWithProviders(
    <AlignedOutboundDetailModal documentId="OUT-1" onClose={vi.fn()} />,
  );

  const badge = (await screen.findByText(label)).closest(".MuiChip-root");
  expect(badge).toHaveStyle({
    backgroundColor: `var(--wms-${color}-soft)`,
    color: `var(--wms-${color === "secondary" ? "secondary-dark" : `${color}-text`})`,
  });
});

it("tab Hàng hóa có đối chiếu và nhãn, tab Tổng quan có chứng từ đính kèm, không có giá", async () => {
  renderWithProviders(
    <AlignedOutboundDetailModal documentId="OUT-1" onClose={vi.fn()} />,
  );

  expect(await screen.findByTestId("attachments-panel")).toBeVisible();
  fireEvent.click(screen.getByRole("tab", { name: "Hàng hóa" }));
  expect(await screen.findByText("PL-PX-20261103-001")).toBeVisible();
  const drawer = document.querySelector(".hn-outbound-issue");
  expect(drawer).toHaveClass("MuiDrawer-anchorRight");
  expect(screen.getByText("MA-OUT-20261103-001")).toBeInTheDocument();
  const goods = screen.getByRole("tabpanel", { name: "Hàng hóa" });
  expect(within(goods).getByText("SKU-001")).toBeVisible();
  expect(within(goods).getByText("Đủ")).toBeVisible();
  expect(drawer?.textContent).not.toMatch(/đơn giá|thành tiền/i);
  // Phiếu không sinh từ chứng từ bán hàng thì không có gì để mở.
  expect(
    screen.queryByRole("button", { name: "Xem chứng từ bán hàng" }),
  ).toBeNull();
});

it("offers the header edit action for a DRAFT and opens the edit form", async () => {
  const detail = await services.fetchOutboundDetail();
  services.fetchOutboundDetail.mockResolvedValue({
    ...detail,
    document: { ...detail.document, status: "DRAFT" },
  });
  renderWithProviders(
    <AlignedOutboundDetailModal documentId="OUT-1" onClose={vi.fn()} />,
  );

  const edit = await screen.findByRole("button", {
    name: translate("vi", "outbound.edit.action"),
  });
  fireEvent.click(edit);
  expect(await screen.findByTestId("edit-info-modal")).toBeInTheDocument();
});

it("does not offer the header edit action after the document leaves DRAFT", async () => {
  renderWithProviders(
    <AlignedOutboundDetailModal documentId="OUT-1" onClose={vi.fn()} />,
  );
  await screen.findByText("PL-PX-20261103-001");
  expect(
    screen.queryByRole("button", {
      name: translate("vi", "outbound.edit.action"),
    }),
  ).toBeNull();
});

const scanning = async (document = {}) => {
  const detail = await services.fetchOutboundDetail();
  services.fetchOutboundDetail.mockResolvedValue({
    ...detail,
    document: {
      ...detail.document,
      status: "SCANNING",
      expected: 6,
      scanned: 5,
      ...document,
    },
    lines: [{ ...detail.lines[0], expected: 6, scanned: 5, remaining: 1 }],
    itemMatches: [
      {
        id: "M-1",
        documentId: "OUT-1",
        lineId: "LINE-1",
        serialNumber: "SN-0",
        status: "MATCHED",
      },
    ],
  });
  services.fetchPackingLabels.mockResolvedValue([]);
  renderWithProviders(
    <AlignedOutboundDetailModal documentId="OUT-1" onClose={vi.fn()} />,
  );
};
const scan = async (code: string) => {
  const input = await screen.findByPlaceholderText("Quét serial hoặc mã thùng");
  await waitFor(() => expect(input).toBeEnabled());
  fireEvent.change(input, { target: { value: code } });
  fireEvent.keyDown(input, { key: "Enter" });
};

it("quét mã thùng ghi nhận cả thùng, mã đã quét thì báo ngay, mã khác quét như cũ", async () => {
  services.findOutboundCarton.mockImplementation(async (_id, code) =>
    code === "CTN-1"
      ? { code, skuCode: "SKU-001", skuName: "Máy khoan", itemCount: 6 }
      : null,
  );
  services.scanOutboundCarton.mockResolvedValue({ version: 2 });
  services.scanOutboundItem.mockResolvedValue({ version: 3 });
  await scanning();

  await scan("CTN-1");
  await waitFor(() =>
    expect(services.scanOutboundCarton).toHaveBeenCalledWith({
      documentId: "OUT-1",
      code: "CTN-1",
      scanSource: "MANUAL",
      ifMatch: 1,
    }),
  );
  expect(
    await screen.findByText("CTN-1: nhận cả thùng 6 × SKU-001."),
  ).toBeInTheDocument();
  expect(services.scanOutboundItem).not.toHaveBeenCalled();

  await scan("sn-0");
  expect(
    await screen.findByText("SN-0: mã này đã quét vào phiếu rồi."),
  ).toBeInTheDocument();
  expect(services.scanOutboundItem).not.toHaveBeenCalled();

  await scan("SN-1");
  await waitFor(() =>
    expect(services.scanOutboundItem).toHaveBeenCalledWith(
      expect.objectContaining({ codeValue: "SN-1" }),
    ),
  );
  expect(services.scanOutboundCarton).toHaveBeenCalledTimes(1);
});

it("phiếu không sinh từ bán hàng phải quét đủ mới xác nhận được", async () => {
  await scanning();
  const confirm = await screen.findByRole("button", {
    name: "Xác nhận xuất kho",
  });
  expect(confirm).toBeDisabled();
  expect(
    screen.getByText(/phải quét đủ mới xác nhận được. Còn thiếu 1/),
  ).toBeInTheDocument();
});

it("phiếu bán hàng xuất thiếu bắt buộc ghi lý do, không sửa hay hủy ở màn kho", async () => {
  services.postOutboundIssue.mockResolvedValue({ version: 2 });
  await scanning({ salesInvoice: { id: "INV-1", invoiceNo: "BH00001" } });
  fireEvent.click(await screen.findByRole("tab", { name: "Tổng quan" }));
  expect(
    await screen.findByRole("button", { name: "Xem chứng từ bán hàng" }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", {
      name: translate("vi", "outbound.detail.cancelTrigger"),
    }),
  ).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Xác nhận xuất kho" }));
  const submit = await screen.findByRole("button", {
    name: "Xác nhận xuất thiếu",
  });
  fireEvent.click(submit);
  expect(await screen.findByText("Nhập lý do xuất thiếu.")).toBeInTheDocument();
  expect(services.postOutboundIssue).not.toHaveBeenCalled();

  fireEvent.change(screen.getByLabelText(/Lý do xuất thiếu/), {
    target: { value: " Một máy lỗi " },
  });
  fireEvent.click(submit);
  await waitFor(() =>
    expect(services.postOutboundIssue).toHaveBeenCalledWith(
      expect.objectContaining({
        documentId: "OUT-1",
        ifMatch: 1,
        shortageReason: "Một máy lỗi",
      }),
    ),
  );
});
