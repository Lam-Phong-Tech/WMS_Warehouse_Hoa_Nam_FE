import { describe, expect, it } from "vitest";
import { splitSpec, viewOf } from "./app-catalog";

describe("splitSpec", () => {
  it.each([
    ["20 V MAX", ["20", "V MAX"]],
    ["3.4/3.4/3.6/2.5kg", ["3.4/3.4/3.6/2.5", "kg"]],
    ["0-1500 rpm", ["0-1500", "rpm"]],
    ["Pin 20V", ["Pin 20V", ""]],
  ])("%s", (value, expected) => {
    expect(splitSpec(value)).toEqual(expected);
  });
});

describe("viewOf", () => {
  it("link lọc cũ không có view vẫn mở danh sách", () => {
    expect(viewOf(new URLSearchParams("keyword=khoan"))).toBe("products");
    expect(viewOf(new URLSearchParams(""))).toBe("home");
    expect(viewOf(new URLSearchParams("view=la"))).toBe("home");
  });
});
