import { expect, test, type Page } from "@playwright/test";

async function openFixture(page: Page, width: number) {
  await page.setViewportSize({ width, height: 1000 });
  await page.goto("/e2e/fixtures/outbound-audit.html", {
    waitUntil: "domcontentloaded",
  });
  await expect(page.getByText("PX-AUDIT-0001", { exact: true })).toBeVisible();
}

async function showToast(page: Page) {
  await page.getByRole("button", { name: "Hiện thông báo thử" }).click();
  const toast = page
    .locator('[data-sonner-toast][data-type="success"]')
    .first();
  await expect(toast).toHaveAttribute("data-mounted", "true");
  await expect(toast).toContainText("Đã cập nhật phiếu");
  await expect(toast).toHaveCSS("opacity", "1");
  return toast;
}

for (const { width, sidebar, mode } of [
  { width: 1920, sidebar: 300, mode: "light" },
  { width: 1536, sidebar: 300, mode: "light" },
  { width: 1440, sidebar: 300, mode: "light" },
  { width: 1280, sidebar: 300, mode: "light" },
  { width: 1440, sidebar: 300, mode: "dark" },
  { width: 1024, sidebar: 300, mode: "light" },
  { width: 768, sidebar: 0, mode: "light" },
  { width: 390, sidebar: 0, mode: "light" },
  { width: 320, sidebar: 0, mode: "light" },
]) {
  test(`outbound filter row ${mode} ${width}px sidebar${sidebar}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.addInitScript(
      (theme) => localStorage.setItem("hoa-nam-theme", theme),
      mode,
    );
    await page.goto(`/e2e/fixtures/outbound-audit.html?sidebar=${sidebar}`);
    await expect(
      page.getByText("PX-AUDIT-0001", { exact: true }),
    ).toBeVisible();
    const screen = page.locator(".hn-outbound-list");
    const filters = screen.locator(".hn-outbound-filters");
    async function checkLayout() {
      const controls = filters.locator(".MuiOutlinedInput-root");
      await expect(controls).toHaveCount(4);
      const boxes = await controls.evaluateAll((nodes) =>
        nodes.map((node) => {
          const box = node.getBoundingClientRect();
          return { x: box.x, y: box.y, width: box.width, height: box.height };
        }),
      );
      const contentWidth = (await screen.boundingBox())!.width;
      for (const box of boxes)
        expect(Math.abs(box.height - 48)).toBeLessThanOrEqual(1);
      if (contentWidth > 900) {
        expect(
          Math.max(...boxes.map((box) => box.y)) -
            Math.min(...boxes.map((box) => box.y)),
        ).toBeLessThanOrEqual(1);
        expect(boxes[0].width).toBeGreaterThan(boxes[1].width);
      } else {
        expect(boxes[1].y).toBeGreaterThan(boxes[0].y);
      }
      for (let index = 1; index < boxes.length; index++) {
        const before = boxes[index - 1],
          current = boxes[index];
        expect(
          Math.min(before.x + before.width, current.x + current.width) -
            Math.max(before.x, current.x) >
            1 &&
            Math.min(before.y + before.height, current.y + current.height) -
              Math.max(before.y, current.y) >
              1,
        ).toBe(false);
      }
      const table = (await screen
        .locator(".hn-outbound-table-region")
        .boundingBox())!;
      const row = (await filters.boundingBox())!;
      expect(Math.abs(row.x - table.x)).toBeLessThanOrEqual(1);
      expect(
        Math.abs(row.x + row.width - table.x - table.width),
      ).toBeLessThanOrEqual(1);
      const metrics = await filters
        .locator(".MuiSelect-select")
        .evaluateAll((nodes) =>
          nodes.map((node) => ({
            clientWidth: node.clientWidth,
            scrollWidth: node.scrollWidth,
            clientHeight: node.clientHeight,
            scrollHeight: node.scrollHeight,
          })),
        );
      for (const value of metrics) {
        expect(value.scrollWidth).toBeLessThanOrEqual(value.clientWidth + 1);
        expect(value.scrollHeight).toBeLessThanOrEqual(value.clientHeight + 1);
      }
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      ).toBe(true);
    }
    await checkLayout();
    await page.screenshot({
      path: `test-results/outbound-audit/filters-${mode}-${width}-sidebar${sidebar}.png`,
      fullPage: true,
    });
    if (sidebar > 0) {
      await page
        .getByRole("button", { name: "Thu gọn thanh bên", exact: true })
        .click();
      await checkLayout();
      await page
        .getByRole("button", { name: "Mở rộng thanh bên", exact: true })
        .click();
      await checkLayout();
    }
  });
}

for (const width of [1440, 390]) {
  test(`outbound overview placement, toggle and aligned filters at ${width}px`, async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await openFixture(page, width);
    const toggle = page.locator(".hn-outbound-overview-toggle");
    const intake = page.getByRole("button", {
      name: "Tiếp nhận yêu cầu xuất",
      exact: true,
    });
    const toggleBox = await toggle.boundingBox();
    const intakeBox = await intake.boundingBox();
    expect(toggleBox).not.toBeNull();
    expect(intakeBox).not.toBeNull();
    expect(toggleBox!.x + toggleBox!.width).toBeLessThanOrEqual(
      intakeBox!.x + 1,
    );
    expect(Math.abs(toggleBox!.y - intakeBox!.y)).toBeLessThanOrEqual(1);
    expect(Math.round(toggleBox!.height)).toBe(40);
    expect(Math.round(intakeBox!.height)).toBe(40);
    await expect(intake).toHaveCSS("color", "rgb(255, 255, 255)");
    await expect(toggle.locator(".fi-rr-chart-histogram")).toBeVisible();
    await expect(toggle.locator(".fi-rr-angle-small-down")).toHaveCount(0);
    const overview = page.locator("#hn-outbound-overview");
    await expect(overview).toBeVisible();
    await toggle.click();
    await expect(overview).not.toBeVisible();
    await toggle.click();
    await expect(overview).toBeVisible();
    const filters = await page.locator(".hn-outbound-filters").boundingBox();
    const table = await page.locator(".hn-outbound-table-region").boundingBox();
    expect(Math.abs(filters!.x - table!.x)).toBeLessThanOrEqual(1);
    expect(
      Math.abs(filters!.x + filters!.width - table!.x - table!.width),
    ).toBeLessThanOrEqual(1);
    const search = await page
      .locator(".hn-outbound-search-field")
      .boundingBox();
    const sort = await page.locator(".hn-outbound-sort").boundingBox();
    expect(Math.abs(search!.x - table!.x)).toBeLessThanOrEqual(1);
    expect(
      Math.abs(sort!.x + sort!.width - table!.x - table!.width),
    ).toBeLessThanOrEqual(1);
    const controls = page.locator(
      ".hn-outbound-filters .MuiOutlinedInput-root",
    );
    await expect(controls).toHaveCount(4);
    for (const control of await controls.all()) {
      const dimensions = await control.evaluate((node) => {
        const outer = node.getBoundingClientRect();
        const input = node
          .querySelector(".MuiInputBase-input")
          ?.getBoundingClientRect();
        return {
          height: outer.height,
          top: outer.top,
          bottom: outer.bottom,
          inputTop: input?.top,
          inputBottom: input?.bottom,
        };
      });
      expect(Math.round(dimensions.height)).toBe(48);
      expect(dimensions.inputTop).toBeDefined();
      expect(dimensions.inputTop!).toBeGreaterThanOrEqual(dimensions.top - 1);
      expect(dimensions.inputBottom!).toBeLessThanOrEqual(
        dimensions.bottom + 1,
      );
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `test-results/outbound-audit/overview-${width}.png`,
      fullPage: true,
    });
    await showToast(page);
    await page.screenshot({
      path: `test-results/outbound-audit/overview-toast-${width}.png`,
      fullPage: true,
    });
    expect(pageErrors).toEqual([]);
  });
}

for (const width of [500, 620]) {
  test(`toast keeps reference width and mobile offset at ${width}px`, async ({
    page,
  }) => {
    await openFixture(page, width);
    const toast = await showToast(page);
    const region = page.locator(".app-toaster");
    await expect
      .poll(async () => Math.round((await region.boundingBox())!.width))
      .toBe(390);
    expect(await region.evaluate((node) => getComputedStyle(node).top)).toBe(
      "74px",
    );
    await expect(toast.locator("[data-description]")).toHaveCSS(
      "font-size",
      "12px",
    );
    await page.screenshot({
      path: `test-results/outbound-audit/toast-${width}.png`,
      fullPage: true,
    });
  });
}

test("filter dropdown menus render at the same width as their controls", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1000 });
  await page.goto("/e2e/fixtures/outbound-audit.html?sidebar=300");
  await expect(page.getByText("PX-AUDIT-0001", { exact: true })).toBeVisible();
  const formControls = page.locator(
    ".hn-outbound-filters .MuiOutlinedInput-root:has(.MuiSelect-select)",
  );
  const selects = page.locator(".hn-outbound-filters .MuiSelect-select");
  for (let index = 0; index < 2; index += 1) {
    const controlWidth =
      (await formControls.nth(index).boundingBox())?.width ?? 0;
    await selects.nth(index).click();
    const paper = page.locator(".hn-outbound-menu.MuiPaper-root").last();
    await expect(paper).toBeVisible();
    const menuWidth = (await paper.boundingBox())?.width ?? 0;
    expect(Math.abs(menuWidth - controlWidth)).toBeLessThanOrEqual(2);
    await page.keyboard.press("Escape");
    await expect(paper).toBeHidden();
  }
});

test("reduced motion removes sliding but keeps the countdown ring", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openFixture(page, 620);
  const toast = await showToast(page);
  const read = () =>
    toast.evaluate((node) => {
      const ring = getComputedStyle(
        node.querySelector("[data-icon]")!,
        "::before",
      );
      return {
        transition: getComputedStyle(node).transitionDuration,
        animation: ring.animationName,
        duration: parseFloat(ring.animationDuration),
        left: parseFloat(ring.getPropertyValue("--hn-toast-left")),
      };
    });
  const first = await read();
  expect(
    first.transition.split(",").every((duration) => parseFloat(duration) === 0),
  ).toBe(true);
  expect(first.animation).toBe("hn-toast-countdown");
  expect(first.duration).toBeGreaterThanOrEqual(3);
  expect(first.left).toBeGreaterThan(0);
  await page.waitForTimeout(250);
  expect((await read()).left).toBeLessThan(first.left);
});
