import { expect, test, type Locator } from "@playwright/test";

const CASE_NO = "TC12-TEST-WARRANTY-202610251234567890-LONG-CASE-CODE";
const SERIAL = "SERIAL-20261025-ABCDEFGHIJKLMNOPQRSTUVWXYZ-0123456789";

/** Phần chữ tràn khỏi mép phải của ô (px); 0 khi mọi dòng chữ nằm trong ô. */
const textOverflow = (cell: Locator) =>
  cell.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const edge = el.getBoundingClientRect().right;
    return Math.max(
      0,
      ...Array.from(range.getClientRects(), (rect) => rect.right - edge),
    );
  });

for (const width of [360, 1024, 1920]) {
  test(`long warranty identifiers stay within their cells at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1080 });
    await page.goto("/e2e/fixtures/warranty-report.html", {
      waitUntil: "domcontentloaded",
    });

    // Dạng cột: mã phiếu và serial dài không tràn khỏi thẻ phiếu.
    const card = page.getByRole("button").filter({ hasText: CASE_NO }).first();
    await expect(card).toBeVisible();
    await expect(card).toContainText(SERIAL);
    expect(await textOverflow(card)).toBeLessThanOrEqual(1);

    // Dạng bảng: chữ còn đủ và mỗi ô tự giữ nội dung của mình.
    await page.getByText("Dạng bảng", { exact: true }).click();
    const row = page.locator("tbody tr").filter({ hasText: CASE_NO });
    await expect(row).toBeVisible();
    await expect(row).toContainText(SERIAL);
    for (const cell of await row.locator("td").all())
      expect(
        await textOverflow(cell),
        await cell.innerText(),
      ).toBeLessThanOrEqual(1);
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(1);
    if (width === 1920)
      await page.screenshot({
        path: "test-results/warranty-table/fixed-desktop.png",
        fullPage: true,
      });
  });
}
