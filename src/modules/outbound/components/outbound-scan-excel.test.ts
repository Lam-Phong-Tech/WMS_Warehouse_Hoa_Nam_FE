import { expect, it } from "vitest";
import type { OutboundCodeCheck } from "@/modules/outbound/services/alignedOutboundService";
import { checkOutboundRows } from "./outbound-scan-excel";

const code = (over: Partial<OutboundCodeCheck>): OutboundCodeCheck => ({
  code: "",
  status: "OK",
  skuCode: "SKU-1",
  itemIds: [],
  cartonCode: "",
  docNo: "",
  ...over,
});
const rows = (
  list: Array<[sku: string, serial: string, carton: string]>,
): Parameters<typeof checkOutboundRows>[0] =>
  list.map(([ma_sku, serial, ma_thung], index) => ({
    row: index + 2,
    ma_sku,
    serial,
    ma_thung,
    ma_quet: "",
    rounded: false,
  })) as unknown as Parameters<typeof checkOutboundRows>[0];

it("báo lỗi từng dòng, nhận thùng nguyên và không nhận quá số trên phiếu", () => {
  const result = checkOutboundRows(
    rows([
      ["SKU-1", "S1", ""],
      ["", "S1", ""],
      ["SKU-2", "S2", ""],
      ["", "S9", ""],
      ["", "S3", ""],
      ["", "", "C5"],
      ["", "", "C2"],
      ["", "S4", ""],
      ["", "", ""],
    ]),
    {
      lines: [
        {
          id: "L1",
          documentId: "D",
          productId: "P1",
          skuCode: "SKU-1",
          expected: 4,
          scanned: 1,
          remaining: 3,
        },
      ],
      checked: {
        items: [
          code({ code: "S1", itemIds: ["i1"] }),
          code({ code: "S2", itemIds: ["i2"] }),
          code({ code: "S3", status: "OTHER_WAREHOUSE" }),
          code({ code: "S4", itemIds: ["i4"] }),
          code({ code: "S9", status: "NOT_FOUND" }),
        ],
        cartons: [
          code({ code: "C5", itemIds: ["a", "b", "c", "d", "e"] }),
          code({ code: "C2", itemIds: ["x", "y"] }),
        ],
      },
    },
    (vi) => vi,
  );
  expect(result.map((item) => item.error)).toEqual([
    undefined,
    "Trùng với dòng 2",
    "Mã này thuộc mã hàng SKU-1",
    "Không tìm thấy serial này",
    "Hàng đang ở kho khác",
    "Thùng còn 5 máy, phiếu chỉ cần thêm 2. Hãy xuất từng serial",
    undefined,
    "SKU-1 đã đủ, không nhận thêm: 4/4",
    "Thiếu serial hoặc mã thùng",
  ]);
  expect(result[6]!.itemIds).toEqual(["x", "y"]);
});
