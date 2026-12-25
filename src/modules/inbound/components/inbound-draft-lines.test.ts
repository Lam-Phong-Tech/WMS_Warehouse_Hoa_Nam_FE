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

it("chọn mã hàng thì tự lấy đơn giá bán", () => {
  expect(
    applySku(newDraftLine(), { ...sku, saleUnitPrice: 150000 }),
  ).toMatchObject({ priceSource: "SALE", unitPrice: "150000" });
});

it("SKU chưa có giá bán thì để người lập chọn nguồn, không tự lấy giá mua", () => {
  expect(applySku(newDraftLine(), sku)).toMatchObject({
    priceSource: "",
    unitPrice: "",
    fixedPrice: 120000,
    lastPrice: 115000,
  });
});
