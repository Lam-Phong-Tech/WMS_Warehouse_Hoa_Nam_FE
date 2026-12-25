import { expect, it } from "vitest";
import { applySku, newDraftLine } from "./inbound-draft-lines";

const sku = {
  skuId: "SKU-1",
  skuCode: "AC368",
  skuName: "Máy",
  unit: "Chiếc",
  skuType: "SERIAL",
  stockQty: 0,
  fixedUnitPrice: 120000,
  lastUnitPrice: 115000,
};

it("chọn mã hàng thì tự lấy giá mua cố định, trống thì giá mua gần nhất", () => {
  expect(applySku(newDraftLine(), sku)).toMatchObject({
    priceSource: "FIXED",
    unitPrice: "120000",
  });
  expect(
    applySku(newDraftLine(), { ...sku, fixedUnitPrice: null }),
  ).toMatchObject({ priceSource: "LAST", unitPrice: "115000" });
});

it("chỉ có đơn giá bán thì để người lập chọn, không tự lấy", () => {
  expect(
    applySku(newDraftLine(), {
      ...sku,
      fixedUnitPrice: null,
      lastUnitPrice: null,
      saleUnitPrice: 150000,
    }),
  ).toMatchObject({ priceSource: "", unitPrice: "", salePrice: 150000 });
});
