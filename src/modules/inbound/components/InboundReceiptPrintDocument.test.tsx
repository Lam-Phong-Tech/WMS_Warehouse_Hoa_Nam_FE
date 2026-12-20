import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithProviders } from "@/test/test-utils";
import type { InboundDetail } from "@/modules/inbound/types";
import { InboundReceiptPrintDocument } from "./InboundReceiptPrintDocument";

function printDetail(priceVisible: boolean): InboundDetail {
  return {
    document: {
      id: "IN-1",
      code: "NK00012",
      source: "Nhà cung cấp TQ",
      date: "2026-12-18",
      warehouseId: "WH-1",
      expected: 80,
      scanned: 80,
      posted: 80,
      remaining: 0,
      status: "POSTED",
      createdBy: "thukho",
      version: 4,
      priceVisible,
      postingDate: "2026-12-18",
      pendingProductInfo: false,
      pendingProductInfoCount: 0,
    },
    supplier: {
      id: "sup-1",
      code: "NCC-01",
      name: "Kubota Việt Nam",
      displayName: "Kubota Việt Nam",
      status: "ACTIVE",
      version: 1,
    },
    lines: [
      {
        id: "L-1",
        documentId: "IN-1",
        productId: "SKU-1",
        sku: "KP 90A6",
        skuName: "Khoan búa KP 90A6",
        productType: "PRODUCT",
        scanTarget: "-",
        expected: 60,
        scanned: 60,
        posted: 60,
        remaining: 0,
        validation: "VALID",
        productUnit: "Chiếc",
        infoComplete: true,
        missingInfo: [],
        selected: false,
        note: "Hàng mới 100%",
        unitPrice: 1000,
        priceSource: "FIXED",
        debitAccount: "1561",
        creditAccount: "3311",
      },
      {
        id: "L-2",
        documentId: "IN-1",
        productId: "SKU-2",
        sku: "KP 90A1",
        skuName: "Khoan búa KP 90A1",
        productType: "PRODUCT",
        scanTarget: "-",
        expected: 20,
        scanned: 20,
        posted: 20,
        remaining: 0,
        validation: "VALID",
        productUnit: "Chiếc",
        infoComplete: true,
        missingInfo: [],
        selected: false,
        unitPrice: 2500,
        priceSource: "FIXED",
        debitAccount: "1561",
        creditAccount: "3311",
      },
    ],
    misa: {
      state: "CREATED",
      availableActions: [],
      header: {
        supplierName: "Kubota Việt Nam",
        warehouseName: "Kho máy - Hoa Nam",
      },
      lines: [
        {
          lineId: "L-1",
          sku: "KP 90A6",
          skuName: "Khoan búa KP 90A6",
          lotNo: "L0000251906",
          qty: 60,
          unitPrice: 1000,
          amount: 60000,
        },
      ],
      events: [],
    },
    operationHistory: [],
    statusHistory: [],
  };
}

describe("InboundReceiptPrintDocument", () => {
  it("in đủ thông tin đầu phiếu và các dòng hàng, kèm giá và tài khoản khi có quyền giá", () => {
    renderWithProviders(
      <InboundReceiptPrintDocument
        detail={printDetail(true)}
        warehouseName="Kho tổng Hoa Nam"
      />,
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "Phiếu nhập kho" }),
    ).toBeInTheDocument();
    expect(screen.getByText("NK00012")).toBeInTheDocument();
    expect(screen.getByText("18-12-2026")).toBeInTheDocument();
    expect(screen.getByText("Kho tổng Hoa Nam")).toBeInTheDocument();
    expect(screen.getByText("NCC-01 · Kubota Việt Nam")).toBeInTheDocument();

    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("row")).toHaveLength(3);
    expect(
      within(table).getByRole("columnheader", { name: "Đơn giá" }),
    ).toBeInTheDocument();
    expect(
      within(table).getByRole("columnheader", { name: "Thành tiền" }),
    ).toBeInTheDocument();
    expect(
      within(table).getByRole("columnheader", { name: "TK Nợ" }),
    ).toBeInTheDocument();
    expect(
      within(table).getByRole("columnheader", { name: "TK Có" }),
    ).toBeInTheDocument();

    expect(within(table).getByText("KP 90A6")).toBeInTheDocument();
    expect(within(table).getByText("L0000251906")).toBeInTheDocument();
    expect(within(table).getByText("Hàng mới 100%")).toBeInTheDocument();
    expect(within(table).getByText("KP 90A1")).toBeInTheDocument();
    expect(within(table).getAllByText("Chưa có").length).toBeGreaterThan(0);
    expect(within(table).getAllByText("1.000 đ")).toHaveLength(1);
    expect(within(table).getAllByText("2.500 đ")).toHaveLength(1);
    expect(within(table).getAllByText("60.000 đ")).toHaveLength(1);
    expect(within(table).getAllByText("50.000 đ")).toHaveLength(1);
    expect(within(table).getAllByText("1561")).toHaveLength(2);
    expect(within(table).getAllByText("3311")).toHaveLength(2);

    expect(screen.getByText("Tổng tiền hàng")).toBeInTheDocument();
    expect(screen.getAllByText("110.000 đ")).toHaveLength(1);
  });

  it("ẩn cột giá và tài khoản khi không có quyền giá dù dữ liệu dòng vẫn có", () => {
    renderWithProviders(
      <InboundReceiptPrintDocument
        detail={printDetail(false)}
        warehouseName="Kho tổng Hoa Nam"
      />,
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "Phiếu nhập kho" }),
    ).toBeInTheDocument();
    const table = screen.getByRole("table");
    for (const header of ["Đơn giá", "Thành tiền", "TK Nợ", "TK Có"]) {
      expect(
        within(table).queryByRole("columnheader", { name: header }),
      ).toBeNull();
    }
    for (const text of [
      "1.000 đ",
      "2.500 đ",
      "60.000 đ",
      "50.000 đ",
      "1561",
      "3311",
      "Tổng tiền hàng",
      "110.000 đ",
    ]) {
      expect(screen.queryByText(text)).toBeNull();
    }

    expect(within(table).getByText("KP 90A6")).toBeInTheDocument();
    expect(within(table).getByText("L0000251906")).toBeInTheDocument();
    expect(within(table).getByText("Khoan búa KP 90A1")).toBeInTheDocument();
    expect(within(table).getByText("Hàng mới 100%")).toBeInTheDocument();
  });
});
