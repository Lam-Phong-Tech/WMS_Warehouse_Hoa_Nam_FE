import { describe, expect, it } from "vitest";
import { formatPriceText, parsePriceText } from "./inbound-price-text";

describe("đơn giá có dấu chấm hàng nghìn", () => {
  it.each([
    ["", ""],
    ["999", "999"],
    ["100000", "100.000"],
    ["1250000.5", "1.250.000,5"],
    ["12.", "12,"],
  ])("hiển thị %s thành %s", (raw, shown) => {
    expect(formatPriceText(raw)).toBe(shown);
    expect(parsePriceText(shown)).toBe(raw);
  });

  it("bỏ chữ lạ, số 0 thừa và quá 4 số lẻ", () => {
    expect(parsePriceText("abc")).toBe("");
    expect(parsePriceText("0120.000 đ")).toBe("120000");
    expect(parsePriceText("1,234567")).toBe("1.2345");
  });
});
