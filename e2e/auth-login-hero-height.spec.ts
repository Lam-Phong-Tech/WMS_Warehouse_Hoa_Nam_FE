import { expect, test } from "@playwright/test";

test("login background covers the whole page when a session notice is shown", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1920, height: 900 });
  await page.addInitScript(() => {
    sessionStorage.setItem("hn-wms.session-replaced", JSON.stringify({
      device_label: "Android",
      signed_in_at: "2026-11-02T08:25:00Z",
      ip_hint: "14.246.0.xxx",
    }));
  });

  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("alert")).toContainText("Tài khoản vừa được đăng nhập trên thiết bị khác", { timeout: 90_000 });

  const shell = page.locator('main[data-auth-baseline="login"]');
  const background = shell.locator(":scope > div").first();
  const form = shell.locator(":scope > div").nth(1);
  const backgroundBounds = await background.boundingBox();
  const formBounds = await form.boundingBox();

  expect(backgroundBounds).not.toBeNull();
  expect(formBounds).not.toBeNull();
  expect(formBounds!.height).toBeGreaterThanOrEqual(900);
  expect(Math.abs(backgroundBounds!.height - formBounds!.height)).toBeLessThan(2);
});

for (const [name, width, height] of [
  ["desktop 1920", 1920, 945],
  ["laptop 1440", 1440, 660],
  ["laptop 1366", 1366, 625],
  ["laptop 1280", 1280, 585],
  ["tablet landscape 1180", 1180, 746],
  ["tablet landscape 1024", 1024, 694],
  ["tablet portrait 768", 768, 950],
  ["tablet portrait 820", 820, 1106],
  ["phone 390", 390, 760],
] as const) {
  test(`login fits one screen without scrolling on ${name}`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width, height });
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await expect(page.locator("#login-title")).toBeVisible({ timeout: 90_000 });
    const overflow = await page.evaluate(() => [
      document.documentElement.scrollHeight - window.innerHeight,
      document.documentElement.scrollWidth - window.innerWidth,
    ]);
    expect(overflow[0]).toBeLessThanOrEqual(0);
    expect(overflow[1]).toBeLessThanOrEqual(0);
  });
}
