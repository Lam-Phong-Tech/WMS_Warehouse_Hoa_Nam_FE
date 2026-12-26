import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(
  join(process.cwd(), "src/modules/master-data/pages/defect-list.css"),
  "utf8",
);

describe("DEF-01 table text colors", () => {
  it("số thứ tự và mô tả dùng màu chữ chung của khung bảng IN-01", () => {
    expect(css).not.toMatch(/hn-inbound-index/);
    expect(css).not.toMatch(/hn-defect-col-description[^{]*\{[^}]*color:/);
    expect(css).not.toMatch(/\btd\b/);
  });
});
