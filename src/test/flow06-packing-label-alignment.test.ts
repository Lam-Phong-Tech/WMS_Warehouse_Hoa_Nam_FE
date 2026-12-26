import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function read(path: string): string {
  return readFileSync(join(process.cwd(), path), "utf8");
}

/**
 * Câu chữ nghiệp vụ đã chuyển sang catalog i18n, nên guard kiểm hai vế: component
 * trỏ đúng KHOÁ, và catalog giữ đúng CÂU tiếng Việt. Chỉ kiểm một vế thì đổi khoá
 * hoặc đổi câu đều lọt.
 */
function readMessages(): string {
  return read("src/shared/i18n/messages.ts");
}

describe("Flow 06 Packing Label alignment", () => {
  it("uses the aligned outbound page and one-label-per-lot semantics", () => {
    expect(read("src/modules/outbound/pages/OutboundPage.tsx")).toContain(
      "AlignedMvpOutboundPage",
    );
    const page = read("src/modules/outbound/pages/AlignedMvpOutboundPage.tsx");
    expect(page).not.toContain("Nhãn từng Item");

    // Ghi chú nghiệp vụ "Post là điều kiện duy nhất trừ tồn" hiển thị đúng ngữ
    // cảnh trong modal chi tiết, không phải banner chung trên trang danh sách.
    const modal = read(
      "src/modules/outbound/components/AlignedOutboundDetailModal.tsx",
    );
    expect(modal).toContain("Tồn kho chỉ bị trừ khi xác nhận xuất.");
    expect(modal).toContain("Đã xuất kho và trừ tồn:");
  });

  /**
   * Màn chi tiết phiếu xuất không còn thao tác gán RFID thủ công. Guard theo chiều
   * PHỦ ĐỊNH để UI cũ không lặng lẽ quay lại.
   */
  it("no longer offers manual RFID assignment in the outbound detail modal", () => {
    const modal = read(
      "src/modules/outbound/components/AlignedOutboundDetailModal.tsx",
    );
    expect(modal).not.toContain("assignRfidToItem");
    expect(modal).not.toContain("rfidTarget");
    expect(modal).not.toContain("outbound.detail.rfidDialogTitle");

    // Khoá i18n của UI đã gỡ cũng phải biến mất khỏi catalog, không để lại rác.
    const messages = readMessages();
    expect(messages).not.toContain("rfidDialogTitle");
    expect(messages).not.toContain("RFID (tùy chọn)");
  });

  it("does not include RFID or label state in the FE post readiness gate", () => {
    const modal = read(
      "src/modules/outbound/components/AlignedOutboundDetailModal.tsx",
    );
    // GĐ1: gate Post là quét đủ, không phải nhãn/RFID.
    // Riêng phiếu sinh từ bán hàng được xuất thiếu khi có lý do.
    expect(modal).toContain("(missing === 0 || fromSales)");
    expect(modal).toContain("phải quét đủ mới xác nhận được");
    expect(modal).not.toContain("labelApplied");
    expect(modal).not.toContain("allRfidMapped");
    expect(modal).not.toContain("ITEM_RFID_REQUIRED");
    // Print fail không rollback stock; FE reset preparedLabel để lần in lại
    // dùng version mới của server (BE bump version kể cả PRINT_FAILED).
    const label = read("src/modules/outbound/components/useOutboundLabel.tsx");
    const onErrorBlock = label.slice(label.indexOf("printMutation"));
    expect(onErrorBlock).toContain("setPreparedLabel(null)");
    expect(onErrorBlock).toContain("outbound.detail.printErrorSuffix");
    expect(readMessages()).toContain(
      "Phiếu xuất kho vẫn giữ trạng thái đã ghi nhận.",
    );
  });

  it("creates the packing label at document level with customer phone", () => {
    const service = read(
      "src/modules/outbound/services/alignedOutboundService.ts",
    );
    expect(service).toContain("outbound_document_id");
    expect(service).toContain("customer_phone");
    expect(service).toContain("LABEL_SNAPSHOT_APPLY");
    expect(service).toContain("Boolean(row.applied_at)");
  });

  it("drives the §6 label lifecycle through the Annex C endpoints", () => {
    const endpoints = read("src/shared/api/endpoints.ts");
    expect(endpoints).toContain(
      '"/outbound-documents/:id/packing-labels/:labelId/preview"',
    );
    expect(endpoints).toContain(
      '"/outbound-documents/:id/packing-labels/:labelId/ready"',
    );
    expect(endpoints).toContain(
      '"/outbound-documents/:id/packing-labels/:labelId/print"',
    );
    expect(endpoints).toContain(
      '"/outbound-documents/:id/packing-labels/:labelId/reprint"',
    );
    // Annex C: scan = /scans, confirm import = /confirm, RFID = PUT .../rfid.
    expect(endpoints).toContain(
      'OUTBOUND_SCAN: "/outbound-documents/:id/scans"',
    );
    expect(endpoints).toContain(
      'OUTBOUND_REQUEST_IMPORT_CONFIRM: "/outbound-request-imports/:id/confirm"',
    );
    expect(endpoints).toContain(
      'OUTBOUND_ITEM_RFID: "/outbound-documents/:id/items/:itemId/rfid"',
    );

    const service = read(
      "src/modules/outbound/services/alignedOutboundService.ts",
    );
    expect(service).toContain("previewPackingLabel");
    expect(service).toContain("readyPackingLabel");

    const modal = read("src/modules/outbound/components/useOutboundLabel.tsx");
    // §6: lifecycle DRAFT/PENDING_PRINT → PREVIEWED → READY_TO_PRINT → PRINTED.
    // Hai vế theo quy ước đầu file: component trỏ KHOÁ, catalog giữ CÂU.
    expect(modal).toContain(
      'READY_TO_PRINT: "outbound.detail.labelStatusReadyToPrint"',
    );
    expect(modal).toContain(
      'PRINT_FAILED: "outbound.detail.labelStatusPrintFailed"',
    );
    expect(readMessages()).toContain('labelStatusReadyToPrint: "Sẵn sàng in"');
    expect(readMessages()).toContain('labelStatusPrintFailed: "In thất bại"');
    // Không gửi lệnh in khi nhãn chưa Ready: prepareLabel chạy Preview → Ready
    // trước, print/reprint chỉ nhận label ở READY_TO_PRINT/PRINT_FAILED/PRINTED.
    expect(modal).toContain("previewPackingLabel({");
    expect(modal).toContain("readyPackingLabel({");
    expect(modal).toContain(
      '["READY_TO_PRINT", "PRINT_FAILED", "PRINTED"].includes(label.status)',
    );
  });

  it("chỉ lập phiếu xuất qua phiếu xuất kho gửi MISA, không tạo thẳng chứng từ kho", () => {
    const shipping = read("src/modules/shipping/services/shippingService.ts");
    expect(shipping).not.toContain(
      "export async function createOutboundDocument",
    );
    expect(shipping).not.toContain(
      "export async function updateOutboundDocument",
    );

    // Phiếu xuất chỉ lập qua API riêng outward-vouchers, không POST /outbound-documents.
    const outward = read(
      "src/modules/outbound/services/outward-voucher.service.ts",
    );
    expect(outward).toContain("API_ENDPOINTS.OUTWARD_VOUCHERS,");
    expect(outward).not.toContain("API_ENDPOINTS.OUTBOUND_DOCUMENTS");
  });
});
