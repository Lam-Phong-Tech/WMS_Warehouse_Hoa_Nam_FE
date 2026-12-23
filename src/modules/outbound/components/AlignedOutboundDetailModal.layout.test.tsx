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
  ["POSTED", "Đã xuất kho", "success"],
  ["SCANNING", "Đang quét xuất hàng", "info"],
  ["DRAFT", "Nháp", "secondary"],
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

it("opens the outbound detail as a right panel with grouped label actions", async () => {
  renderWithProviders(
    <AlignedOutboundDetailModal documentId="OUT-1" onClose={vi.fn()} />,
  );

  expect(await screen.findByText("PL-PX-20261103-001")).toBeInTheDocument();
  const drawer = document.querySelector(".hn-outbound-detail-drawer");
  expect(drawer).not.toBeNull();
  expect(drawer).toHaveClass("MuiDrawer-anchorRight");
  // Nhóm tab phụ + nút đóng phải nằm trong header, cùng hàng với tiêu đề,
  // không rơi vào thân drawer (khoanh đỏ 2026-11-10).
  const header = drawer?.querySelector(".ui-drawer-header");
  expect(header).not.toBeNull();
  expect(
    within(header as HTMLElement).getByRole("button", {
      name: translate("vi", "shared.attachments.title"),
    }),
  ).toBeInTheDocument();
  expect(
    within(header as HTMLElement).getByRole("button", { name: "Đóng" }),
  ).toBeInTheDocument();
  expect(
    drawer?.querySelector(".hn-outbound-detail__label-actions"),
  ).not.toBeNull();
  expect(screen.getByText("MA-OUT-20261103-001")).toBeInTheDocument();
  expect(
    await screen.findByRole("tab", { name: /Xem và in nhãn/ }),
  ).toHaveAttribute("aria-selected", "true");
  expect(screen.queryByTestId("attachments-panel")).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("tab", { name: /Quét và đối chiếu hàng/ }));
  expect(await screen.findByText("SKU-001")).toBeInTheDocument();
  expect(screen.queryByText("PL-PX-20261103-001")).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Chứng từ đính kèm" }));
  expect(await screen.findByTestId("attachments-panel")).toBeInTheDocument();
});

it("aligns every line-row cell vertically with the product chips", async () => {
  renderWithProviders(
    <AlignedOutboundDetailModal documentId="OUT-1" onClose={vi.fn()} />,
  );

  await screen.findByText("PL-PX-20261103-001");
  fireEvent.click(
    await screen.findByRole("tab", { name: /Quét và đối chiếu hàng/ }),
  );
  const skuCell = (await screen.findByText("SKU-001")).closest("td");
  expect(skuCell).not.toBeNull();
  expect(getComputedStyle(skuCell as Element).verticalAlign).toBe("middle");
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

it("quét mã thùng thì hỏi lại rồi đưa cả thùng vào phiếu, mã khác quét như cũ", async () => {
  const detail = await services.fetchOutboundDetail();
  services.fetchOutboundDetail.mockResolvedValue({
    ...detail,
    document: { ...detail.document, status: "SCANNING", scanned: 0 },
    lines: [{ ...detail.lines[0], scanned: 0, remaining: 1 }],
  });
  services.fetchPackingLabels.mockResolvedValue([]);
  services.findOutboundCarton.mockImplementation(async (_id, code) =>
    code === "CTN-1"
      ? { code, skuCode: "SKU-001", skuName: "Máy khoan", itemCount: 6 }
      : null,
  );
  services.scanOutboundCarton.mockResolvedValue({ version: 2 });
  services.scanOutboundItem.mockResolvedValue({ version: 3 });
  renderWithProviders(
    <AlignedOutboundDetailModal documentId="OUT-1" onClose={vi.fn()} />,
  );
  const scan = async (code: string) => {
    const input = await screen.findByPlaceholderText(
      "Quét mã sản phẩm hoặc mã thùng",
    );
    await waitFor(() => expect(input).toBeEnabled());
    fireEvent.change(input, { target: { value: code } });
    fireEvent.keyDown(input, { key: "Enter" });
  };

  await scan("CTN-1");
  fireEvent.click(await screen.findByRole("button", { name: "Đưa cả 6 máy" }));
  await waitFor(() =>
    expect(services.scanOutboundCarton).toHaveBeenCalledWith({
      documentId: "OUT-1",
      code: "CTN-1",
      scanSource: "MANUAL",
      ifMatch: 1,
    }),
  );
  expect(services.scanOutboundItem).not.toHaveBeenCalled();

  await scan("SN-1");
  await waitFor(() =>
    expect(services.scanOutboundItem).toHaveBeenCalledWith(
      expect.objectContaining({ codeValue: "SN-1", ifMatch: 2 }),
    ),
  );
  expect(services.scanOutboundCarton).toHaveBeenCalledTimes(1);
});
