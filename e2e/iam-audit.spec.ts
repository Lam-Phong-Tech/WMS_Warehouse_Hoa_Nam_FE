import { test, expect, type Page, type Locator } from "@playwright/test";
import XLSX from "xlsx";

const cases = [
  { width: 1440, theme: "light" },
  { width: 1024, theme: "light" },
  { width: 768, theme: "light" },
  { width: 390, theme: "light" },
  { width: 320, theme: "light" },
  { width: 390, theme: "dark" },
] as const;
const screenshotRoot = "test-results/iam-audit";

const SKU_PERMISSION = "Quản lý SKU, sản phẩm";

async function openRole(page: Page, name: string) {
  const root = page.locator(".hn-iam-roles");
  await root.getByRole("button", { name: `Sửa ${name}`, exact: true }).click();
  await expect(
    root.getByRole("heading", { level: 1, name, exact: true }),
  ).toBeVisible();
  return root;
}

const writes = (page: Page) =>
  page.evaluate(() =>
    window.__iamRequests.filter((request) => request.method !== "GET"),
  );

test("roles create, edit metadata and failed loading can retry", async ({
  page,
}) => {
  await openFixture(page, "roles", 390, "light");
  const root = page.locator(".hn-iam-roles");
  const submit = root.getByRole("button", { name: "Tạo vai trò", exact: true });
  await submit.click();
  await submit.click();
  await expect(root.getByText("Nhập tên vai trò")).toBeVisible();
  const name = root.getByRole("textbox", { name: /Tên vai trò/ });
  await expect(name).toBeFocused();
  await name.fill("Vai trò kiểm tra");
  await expect(root.getByRole("textbox", { name: /Mã vai trò/ })).toHaveValue(
    "VAI_TRO_KIEM_TRA",
  );
  await noPageOverflow(page);
  await page.screenshot({
    path: `${screenshotRoot}/role-create-390-light.png`,
    fullPage: false,
  });
  await submit.click();
  await expect(
    root.getByRole("tab", { name: "Nhân viên (0)" }),
  ).toHaveAttribute("aria-selected", "true");
  expect(await writes(page)).toMatchObject([
    {
      method: "POST",
      url: "/roles",
      payload: {
        role_code: "VAI_TRO_KIEM_TRA",
        role_name: "Vai trò kiểm tra",
        scope_type: "FUNCTION",
        status: "ACTIVE",
      },
    },
  ]);
  await root.getByRole("tab", { name: "Thông tin vai trò" }).click();
  await name.fill("Vai trò kiểm tra đã cập nhật");
  await root
    .getByRole("button", { name: "Lưu thông tin", exact: true })
    .click();
  await expect(
    root.getByRole("heading", { name: "Vai trò kiểm tra đã cập nhật" }),
  ).toBeVisible();
  expect((await writes(page)).at(-1)).toMatchObject({
    method: "PATCH",
    url: "/roles/role-new",
  });
  await page.goto("/e2e/fixtures/iam-audit.html?view=roles&loadError=1");
  await expect(root).toBeVisible({ timeout: 90000 });
  await expect(
    page.getByText("Không tải được danh sách vai trò", { exact: true }),
  ).toBeVisible();
  await page.evaluate(() => {
    window.__iamFailRoles = false;
  });
  await page
    .getByRole("button", { name: /Thử lại|Tải lại/ })
    .last()
    .click();
  await openRole(page, "Quản lý kho");
});

test("users filters, paging and explicit status confirmation", async ({
  page,
}) => {
  await openFixture(page, "users", 1440, "light");
  const root = page.locator(".hn-iam-screen");
  await root.locator(".hn-inbound-pagination").getByRole("combobox").click();
  await page.getByRole("option", { name: "20 / trang", exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          window.__iamRequests
            .filter((request) => request.url === "/users")
            .at(-1)?.params,
      ),
    )
    .toMatchObject({ per_page: 20, page: 1 });
  await root.getByRole("combobox", { name: "Lọc theo trạng thái" }).click();
  await page.getByRole("option", { name: "Đã khóa", exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          window.__iamRequests
            .filter((request) => request.url === "/users")
            .at(-1)?.params,
      ),
    )
    .toMatchObject({ status: "LOCKED" });
  await root.getByRole("button", { name: "Xóa lọc", exact: true }).click();
  await root.getByRole("combobox", { name: "Lọc theo vai trò" }).click();
  await page
    .getByRole("option", { name: "Theo dõi báo cáo", exact: true })
    .click();
  await expect(root.locator("tbody tr")).toHaveCount(1);
  await root.getByRole("button", { name: "Xóa lọc", exact: true }).click();
  await root
    .getByRole("textbox", { name: "Tìm nhân viên" })
    .fill("khong-tim-thay");
  await expect(
    root.getByText("Không có nhân viên phù hợp bộ lọc.", { exact: true }),
  ).toBeVisible();
  await root.getByRole("button", { name: "Xóa lọc", exact: true }).click();
  await root.locator("tbody tr").first().click();
  await page
    .getByRole("dialog", { name: /^Chi tiết nhân viên/ })
    .getByRole("button", { name: "Sửa", exact: true })
    .click();
  const edit = page.getByRole("dialog", { name: /^Sửa nhân viên/ });
  await edit.locator("#iam-status").click();
  await page.getByRole("option", { name: "Tạm ngưng", exact: true }).click();
  await edit.getByRole("combobox", { name: "Vai trò chính" }).click();
  await page
    .getByRole("option", { name: "Nhân viên kho", exact: true })
    .click();
  await edit
    .locator("#iam-reason")
    .fill("Điều chuyển vai trò và tạm ngừng tài khoản theo quyết định");
  await edit
    .getByRole("button", { name: "Lưu nhân viên", exact: true })
    .click();
  const confirm = page.getByRole("dialog", {
    name: "Ngừng hoạt động tài khoản?",
    exact: true,
  });
  await expect(confirm).toBeVisible();
  expect(
    await page.evaluate(() =>
      window.__iamRequests.filter((request) => request.method !== "GET"),
    ),
  ).toEqual([]);
  await page.screenshot({
    path: `${screenshotRoot}/user-deactivate-1440-light.png`,
    fullPage: false,
  });
  const deactivate = confirm.getByRole("button", {
    name: /Ngừng hoạt động|khóa tài khoản|Xác nhận thay đổi/,
  });
  await expect(deactivate).toHaveAttribute("data-action-tone", "danger");
  await deactivate.click();
  await expect(edit).not.toBeVisible();
  const assignment = await page.evaluate(() =>
    window.__iamRequests.find(
      (request) =>
        request.url === "/users/user-1/roles" && request.method === "POST",
    ),
  );
  expect(assignment).toMatchObject({
    payload: {
      roles: [
        {
          role_id: "role-staff",
          scope_ref: "warehouse-main",
          effective_from: "2026-01-01",
          effective_to: null,
        },
        {
          role_id: "role-report",
          scope_ref: "warehouse-main",
          effective_from: "2026-01-01",
          effective_to: null,
        },
      ],
    },
  });
});

async function openFixture(
  page: Page,
  view: string,
  width: number,
  theme: string,
) {
  await page.setViewportSize({ width, height: 1000 });
  await page.addInitScript(
    (mode) => localStorage.setItem("hoa-nam-theme", mode),
    theme,
  );
  await page.goto(`/e2e/fixtures/iam-audit.html?view=${view}`);
  await expect(
    page.locator(
      view === "audit"
        ? ".hn-audit-settings"
        : view === "roles"
          ? ".hn-iam-roles"
          : ".hn-iam-screen",
    ),
  ).toBeVisible({ timeout: 90000 });
}

async function noPageOverflow(page: Page) {
  expect(
    await page.evaluate(() => ({
      width: innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
    })),
  ).toEqual(expect.objectContaining({ width: page.viewportSize()!.width }));
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
}

async function dialogGeometry(page: Page, dialog: Locator) {
  await expect(dialog).toBeVisible();
  const viewport = page.viewportSize()!;
  const bounds = (await dialog.boundingBox())!;
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.y).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height);
  expect(
    await dialog
      .locator(".MuiDialogContent-root")
      .evaluate((node) => node.scrollWidth - node.clientWidth),
  ).toBeLessThanOrEqual(1);
}

async function drawerGeometry(page: Page, drawer: Locator) {
  await expect(drawer).toBeVisible();
  await expect
    .poll(async () => {
      const bounds = await drawer.boundingBox();
      return bounds ? Math.round(bounds.x + bounds.width) : null;
    })
    .toBe(page.viewportSize()!.width);
  const box = await drawer.boundingBox();
  expect(box).not.toBeNull();
  expect(Math.round(box!.x + box!.width)).toBe(page.viewportSize()!.width);
  expect(
    await drawer.evaluate((node) => node.scrollWidth <= node.clientWidth + 1),
  ).toBe(true);
  const overflowing = await drawer.evaluate((node) =>
    Array.from(node.querySelectorAll<HTMLElement>("section, dl, dd, form"))
      .filter(
        (element) =>
          element.getBoundingClientRect().width > 0 &&
          element.scrollWidth > element.clientWidth + 2,
      )
      .map((element) => ({
        tag: element.tagName,
        className: element.className,
        width: element.clientWidth,
        scroll: element.scrollWidth,
      })),
  );
  expect(overflowing).toEqual([]);
  await noPageOverflow(page);
}

async function closeDrawer(page: Page, drawer: Locator) {
  await drawer
    .getByRole("button", { name: "Đóng", exact: true })
    .first()
    .click();
  await expect(drawer).not.toBeVisible();
  await noPageOverflow(page);
}

for (const { width, theme } of [
  ...cases,
  { width: 1440, theme: "dark" } as const,
]) {
  test(`audit ${width} ${theme}: responsive list, result semantics and right detail`, async ({
    page,
  }) => {
    await openFixture(page, "audit", width, theme);
    const root = page.locator(".hn-audit-settings");
    await expect(
      root.getByRole("heading", { name: "Nhật ký hệ thống", exact: true }),
    ).toBeVisible();
    const view = root
      .getByRole("button", { name: "Xem chi tiết nhật ký", exact: true })
      .first();
    await expect(view).toBeVisible();
    await noPageOverflow(page);
    await expect(
      root.locator('[data-audit-result="SUCCESS"]').first(),
    ).toBeVisible();
    await expect(
      root.locator('[data-audit-result="FAILED"]').first(),
    ).toHaveAttribute("data-settings-tone", "error");
    await expect(
      root.locator('[data-audit-result="UNKNOWN"]').first(),
    ).toHaveAttribute("data-settings-tone", "neutral");
    if (width >= 768) {
      await expect(root.locator("thead th")).toHaveText([
        "",
        "#",
        "Thời gian",
        "Hành động",
        "Người thực hiện",
        "Đối tượng",
        "Phân hệ",
        "Chức năng",
      ]);
      const layout = await root
        .locator(".hn-inbound-table-region")
        .evaluate((region) => {
          const main = region.closest("main")!;
          const last = region.querySelector("thead th:last-child")!;
          return {
            // The list fits one screen; only the table body scrolls.
            pageFits: main.scrollHeight - main.clientHeight <= 24,
            actionsPinned:
              Math.abs(
                last.getBoundingClientRect().right -
                  region.getBoundingClientRect().right,
              ) <= 20,
            resultsFit: Array.from(
              region.querySelectorAll(".hn-audit-row-result"),
            ).every((label) => label.scrollWidth <= label.clientWidth + 1),
          };
        });
      expect(layout.pageFits).toBe(true);
      expect(layout.actionsPinned).toBe(true);
      expect(layout.resultsFit).toBe(true);
      const style = await root
        .locator("thead th")
        .nth(2)
        .evaluate((node) => ({
          fontSize: getComputedStyle(node).fontSize,
          lineHeight: getComputedStyle(node).lineHeight,
          weight: getComputedStyle(node).fontWeight,
        }));
      expect(style).toEqual({
        fontSize: "16px",
        lineHeight: "24px",
        weight: "800",
      });
    }
    const footer = root.locator(".hn-inbound-pagination");
    await expect(
      footer.getByRole("combobox", { name: "Số dòng mỗi trang" }),
    ).toBeVisible();
    await page.screenshot({
      path: `${screenshotRoot}/audit-list-${width}-${theme}.png`,
      fullPage: false,
    });
    await view.click();
    const drawer = page.getByRole("dialog", {
      name: /^Chi tiết nhật ký hệ thống/,
    });
    await drawerGeometry(page, drawer);
    await expect(
      drawer.getByText("WAREHOUSE_COORDINATOR_LONG_REFERENCE_20261104", {
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      drawer.getByText(
        "Nội dung kiểm tra sau thay đổi — không được mất dữ liệu",
        { exact: false },
      ),
    ).toBeVisible();
    await page.screenshot({
      path: `${screenshotRoot}/audit-detail-${width}-${theme}.png`,
      fullPage: false,
    });
    await closeDrawer(page, drawer);
    await expect(view).toBeFocused();
  });
}

test("users create and profile edit preserve real assignment and If-Match contracts", async ({
  page,
}) => {
  await openFixture(page, "users", 1440, "light");
  const root = page.locator(".hn-iam-screen");
  await root
    .getByRole("button", { name: "Thêm nhân viên", exact: true })
    .click();
  const create = page.getByRole("dialog", { name: /^Thêm nhân viên/ });
  await create
    .locator("#iam-display-name")
    .fill("Nhân viên kiểm tra trình duyệt");
  await create.locator("#iam-email").fill("browser.fixture@example.com");
  await create.locator("#iam-phone").fill("0901234567");
  await create.getByRole("combobox", { name: "Vai trò chính" }).click();
  await page
    .getByRole("option", { name: "Nhân viên kho", exact: true })
    .click();
  await create
    .getByRole("combobox", { name: "Phạm vi dữ liệu", exact: true })
    .click();
  await page
    .getByRole("option", { name: "Kho tổng Hoa Nam", exact: true })
    .click();
  await create.locator("#iam-password").fill("BrowserFixture!2026");
  await create
    .locator("#iam-reason")
    .fill("Tạo tài khoản kiểm tra trình duyệt cục bộ");
  await create
    .getByRole("button", { name: "Lưu nhân viên", exact: true })
    .click();
  await expect(create).not.toBeVisible();
  const createWrites = await page.evaluate(() =>
    window.__iamRequests.filter((request) => request.method === "POST"),
  );
  expect(createWrites).toHaveLength(2);
  expect(createWrites[0]).toMatchObject({
    url: "/users",
    payload: {
      display_name: "Nhân viên kiểm tra trình duyệt",
      email: "browser.fixture@example.com",
      password: "BrowserFixture!2026",
      status: "ACTIVE",
    },
  });
  expect(createWrites[1]).toMatchObject({
    url: "/users/user-new/roles",
    payload: {
      roles: [
        {
          role_id: "role-staff",
          scope_ref: "warehouse-main",
          effective_from: null,
          effective_to: null,
        },
      ],
      reason: "Tạo tài khoản kiểm tra trình duyệt cục bộ",
    },
  });
  await page.evaluate(() => {
    window.__iamRequests = [];
  });
  await root.locator("tbody tr").first().click();
  const detail = page.getByRole("dialog", { name: /^Chi tiết nhân viên/ });
  await detail.getByRole("button", { name: "Sửa", exact: true }).click();
  const edit = page.getByRole("dialog", { name: /^Sửa nhân viên/ });
  await edit.locator("#iam-phone").fill("0912345678");
  await edit
    .locator("#iam-reason")
    .fill("Cập nhật số điện thoại, giữ nguyên quyền và phạm vi");
  await edit
    .getByRole("button", { name: "Lưu nhân viên", exact: true })
    .click();
  await expect(edit).not.toBeVisible();
  const editWrites = await page.evaluate(() =>
    window.__iamRequests.filter((request) => request.method !== "GET"),
  );
  expect(editWrites).toHaveLength(1);
  expect(editWrites[0]).toMatchObject({
    method: "PATCH",
    url: "/users/user-1",
    headers: { "If-Match": "1" },
    payload: { phone: "0912345678", version: 1 },
  });
});

for (const { width, theme } of cases) {
  test(`roles ${width} ${theme}: table, role page and review dialog`, async ({
    page,
  }) => {
    await openFixture(page, "roles", width, theme);
    const list = page.locator(".hn-iam-role-list");
    await expect(
      list.getByRole("heading", { name: "Vai trò & quyền", exact: true }),
    ).toBeVisible();
    const edit = list.getByRole("button", {
      name: "Sửa Quản lý kho",
      exact: true,
    });
    // Cột Chức năng luôn nằm trong khung, không phải kéo ngang mới thấy.
    const card = (await list.locator(".hn-inbound-list-card").boundingBox())!;
    const action = (await edit.boundingBox())!;
    expect(action.x + action.width).toBeLessThanOrEqual(card.x + card.width);
    await noPageOverflow(page);
    await page.screenshot({
      path: `${screenshotRoot}/roles-list-${width}-${theme}.png`,
      fullPage: false,
    });

    const root = await openRole(page, "Quản lý kho");
    const permission = root.getByRole("checkbox", {
      name: SKU_PERMISSION,
      exact: true,
    });
    await permission.check();
    await expect(root.getByText("1 thay đổi chưa lưu")).toBeVisible();
    // Quyền đã bỏ và mã quyền không hiện trên màn hình.
    await expect(root.getByText("Legacy", { exact: false })).toHaveCount(0);
    await expect(root.getByText("sku.manage")).toHaveCount(0);
    await noPageOverflow(page);
    await page.screenshot({
      path: `${screenshotRoot}/roles-permissions-${width}-${theme}.png`,
      fullPage: false,
    });

    await root.getByRole("tab", { name: /^Nhân viên/ }).click();
    const discard = page.getByRole("dialog", {
      name: "Bỏ thay đổi chưa lưu?",
      exact: true,
    });
    await discard.getByRole("button", { name: "Ở lại", exact: true }).click();
    await expect(discard).not.toBeVisible();
    await expect(permission).toBeChecked();

    await root
      .getByRole("button", { name: "Xem lại & lưu", exact: true })
      .click();
    const review = page.getByRole("dialog", { name: "Xem lại thay đổi quyền" });
    await expect(
      review.getByText(SKU_PERMISSION, { exact: true }),
    ).toBeVisible();
    await dialogGeometry(page, review);
    await page.screenshot({
      path: `${screenshotRoot}/roles-review-${width}-${theme}.png`,
      fullPage: false,
    });
    await review.getByRole("button", { name: "Quay lại", exact: true }).click();
    await expect(review).not.toBeVisible();
    await expect(permission).toBeChecked();
    expect(await writes(page)).toEqual([]);
  });
}

test("roles sync reason, payload and conflict reconciliation preserve draft", async ({
  page,
}) => {
  await openFixture(page, "roles", 1440, "light");
  const root = await openRole(page, "Quản lý kho");
  const review = page.getByRole("dialog", { name: "Xem lại thay đổi quyền" });
  const reason = review.getByRole("textbox", { name: /Lý do/ });
  const save = review.getByRole("button", { name: "Lưu quyền", exact: true });
  const openReview = () =>
    root.getByRole("button", { name: "Xem lại & lưu", exact: true }).click();

  await root
    .getByRole("checkbox", { name: SKU_PERMISSION, exact: true })
    .check();
  await openReview();
  await save.click();
  await expect(reason).toBeFocused();
  expect(await writes(page)).toEqual([]);
  await reason.fill("  Cấp quyền quản lý SKU theo phân công  ");
  await save.click();
  await expect(review).not.toBeVisible();
  const [write] = await writes(page);
  expect(write).toMatchObject({
    method: "POST",
    url: "/roles/role-manager/permissions",
    payload: { reason: "Cấp quyền quản lý SKU theo phân công" },
  });
  const ids = (write.payload as { permission_ids: string[] }).permission_ids;
  expect(ids).toContain("permission-15");
  expect(ids).toEqual([...ids].sort());
  expect(write.headers).toBeUndefined();

  const conflictPermission = root.getByRole("checkbox", {
    name: "Xuất dữ liệu báo cáo",
    exact: true,
  });
  await conflictPermission.check();
  await openReview();
  await reason.fill("Kiểm tra xung đột và giữ bản chỉnh sửa");
  await page.evaluate(() => {
    window.__iamConflictNext = true;
  });
  await save.click();
  await expect(
    review.getByText("Vai trò đã được cập nhật ở phiên khác", { exact: true }),
  ).toBeVisible();
  await expect(reason).toHaveValue("Kiểm tra xung đột và giữ bản chỉnh sửa");
  await review
    .getByRole("button", { name: "Tải bản mới để đối chiếu", exact: true })
    .click();
  await expect(review.getByText("Bản mới nhất: chưa có")).toBeVisible();
  await dialogGeometry(page, review);
  await page.screenshot({
    path: `${screenshotRoot}/roles-conflict-1440-light.png`,
    fullPage: false,
  });
  await review
    .getByRole("button", { name: "Dùng dữ liệu mới nhất", exact: true })
    .click();
  await expect(review).not.toBeVisible();
  await expect(conflictPermission).not.toBeChecked();

  await root.getByRole("tab", { name: "Lịch sử thay đổi" }).click();
  await expect(
    root
      .getByText(
        "Điều chỉnh quyền nhập, xuất và đối soát tồn kho theo phân công vận hành",
      )
      .first(),
  ).toBeVisible();
  await noPageOverflow(page);
  await page.screenshot({
    path: `${screenshotRoot}/roles-history-1440-light.png`,
    fullPage: false,
  });
});

test("roles members can be added and removed without losing assignments", async ({
  page,
}) => {
  await openFixture(page, "roles", 768, "light");
  const root = await openRole(page, "Nhân viên kho");
  const kept = { scope_ref: "warehouse-main", effective_from: "2026-01-01" };
  await root.getByRole("tab", { name: /^Nhân viên/ }).click();
  await root.getByRole("button", { name: "Thêm nhân viên" }).click();
  const add = page.getByRole("dialog", { name: /^Thêm nhân viên/ });
  await add.getByRole("checkbox", { name: "Nhân viên Hoa Nam 03" }).check();
  await add.getByRole("textbox", { name: /Lý do/ }).fill("Kiêm nhiệm kho");
  await dialogGeometry(page, add);
  await add.getByRole("button", { name: "Thêm 1 nhân viên" }).click();
  await expect(add).not.toBeVisible();
  await root
    .getByRole("button", { name: "Gỡ Nhân viên Hoa Nam 02", exact: true })
    .click();
  const removal = page.getByRole("dialog", { name: /^Gỡ khỏi vai trò/ });
  await removal.getByRole("combobox").click();
  await page.getByRole("option", { name: "Quản lý kho", exact: true }).click();
  await removal.getByRole("textbox", { name: /Lý do/ }).fill("Chuyển nhiệm vụ");
  await removal.getByRole("button", { name: "Gỡ khỏi vai trò" }).click();
  await expect(removal).not.toBeVisible();
  expect(await writes(page)).toMatchObject([
    {
      url: "/users/user-3/roles",
      payload: {
        roles: [
          { role_id: "role-manager", ...kept },
          { role_id: "role-staff", scope_ref: "warehouse-main" },
        ],
        reason: "Kiêm nhiệm kho",
      },
    },
    {
      url: "/users/user-2/roles",
      payload: {
        roles: [{ role_id: "role-manager", ...kept }],
        reason: "Chuyển nhiệm vụ",
      },
    },
  ]);
});

test("audit filters, server pagination, empty state and local selected export", async ({
  page,
}) => {
  await openFixture(page, "audit", 1440, "light");
  const root = page.locator(".hn-audit-settings");
  await expect(
    root.getByRole("button", { name: "Xem chi tiết nhật ký" }).first(),
  ).toBeVisible();
  await root.getByRole("combobox", { name: "Số dòng mỗi trang" }).click();
  await page.getByRole("option", { name: "20 / trang", exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          window.__iamRequests
            .filter((request) => request.url === "/audit-logs")
            .at(-1)?.params,
      ),
    )
    .toMatchObject({ per_page: "20", page: "1" });
  await root.getByRole("combobox", { name: "Lọc phân hệ" }).click();
  await page
    .getByRole("option", { name: "Hệ thống & danh mục", exact: true })
    .click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          window.__iamRequests
            .filter((request) => request.url === "/audit-logs")
            .at(-1)?.params,
      ),
    )
    .toMatchObject({ module: "SYSTEM" });
  await root
    .getByRole("textbox", { name: "Tìm theo người thực hiện hoặc hành động" })
    .fill("khong-co-ket-qua");
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          window.__iamRequests
            .filter((request) => request.url === "/audit-logs")
            .at(-1)?.params,
      ),
    )
    .toMatchObject({ q: "khong-co-ket-qua", page: "1" });
  await expect(
    root.getByText("Không có nhật ký nào theo bộ lọc hiện tại"),
  ).toBeVisible();
  await root
    .getByRole("button", { name: /Đặt lại|Xóa bộ lọc|Xóa lọc/ })
    .click();
  await expect(
    root.getByRole("button", { name: "Xem chi tiết nhật ký" }).first(),
  ).toBeVisible();
  const exportButton = root.getByRole("button", { name: /Xuất Excel/ });
  await expect(exportButton).toBeDisabled();
  await root
    .getByRole("checkbox", { name: /Chọn nhật ký/ })
    .first()
    .check();
  await expect(exportButton).toBeEnabled();
  const downloadPromise = page.waitForEvent("download");
  await exportButton.click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(
    /nhat-ky-he-thong-trang-1.*\.xlsx$/,
  );
  const workbook = XLSX.readFile((await download.path())!);
  expect(
    XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], {
      header: 1,
    }),
  ).toHaveLength(5); // 3 report title rows + header + the selected log.
  expect(
    await page.evaluate(() =>
      window.__iamRequests.filter((request) => request.method !== "GET"),
    ),
  ).toEqual([]);
});

for (const { width, theme } of cases) {
  test(`users ${width} ${theme}: list, grouped detail, additive permissions and two-column editor`, async ({
    page,
  }) => {
    await openFixture(page, "users", width, theme);
    const root = page.locator(".hn-iam-screen");
    const arrow = root.locator("tbody tr").first();
    await expect(arrow).toBeVisible();
    await expect(
      root.getByRole("heading", { name: "Danh sách nhân viên", exact: true }),
    ).toBeVisible();
    await expect(
      root.getByRole("combobox", { name: "Lọc theo vai trò" }),
    ).toBeVisible();
    await expect(
      root.getByRole("combobox", { name: "Lọc theo phòng ban" }),
    ).toBeVisible();
    await expect(
      root.getByRole("combobox", { name: "Lọc theo trạng thái" }),
    ).toBeVisible();
    await noPageOverflow(page);
    if (width >= 768)
      await expect(root.locator("thead th").last()).toHaveText("Chức năng");
    await page.screenshot({
      path: `${screenshotRoot}/users-list-${width}-${theme}.png`,
      fullPage: false,
    });
    await arrow.click();
    const detail = page.getByRole("dialog", { name: /^Chi tiết nhân viên/ });
    await drawerGeometry(page, detail);
    await expect(
      detail.getByRole("heading", {
        name: "Nguyễn Minh Anh — Điều phối vận hành kho và kiểm soát dữ liệu Hoa Nam",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      detail.getByText("minh.anh.dieu.phoi.van.hanh.kho@example.com", {
        exact: true,
      }),
    ).toBeVisible();
    await expect(detail.locator(".hn-iam-detail-table tbody tr")).toHaveCount(
      2,
    );
    await page.screenshot({
      path: `${screenshotRoot}/user-detail-${width}-${theme}.png`,
      fullPage: false,
    });
    await detail.getByRole("tab", { name: /^Quyền hiệu lực \(\d+\)$/ }).click();
    const directPermission = detail
      .locator("section[data-direct] li")
      .filter({ hasText: "Xuất dữ liệu báo cáo" });
    await expect(
      detail.getByText("report.export", { exact: true }),
    ).toHaveCount(0);
    await expect(directPermission).toBeVisible();
    await detail.getByRole("textbox", { name: "Tìm quyền" }).fill("Xuất dữ");
    await expect(
      detail
        .locator("section:not([data-direct]) li")
        .filter({ hasText: "Xuất dữ liệu báo cáo" }),
    ).toContainText("Theo dõi báo cáo");
    await drawerGeometry(page, detail);
    await page.screenshot({
      path: `${screenshotRoot}/user-effective-${width}-${theme}.png`,
      fullPage: false,
    });
    await detail.getByRole("button", { name: "Sửa", exact: true }).click();
    const editor = page.getByRole("dialog", { name: /^Sửa nhân viên/ });
    await dialogGeometry(page, editor);
    const [account, access] = await Promise.all(
      ["Thông tin tài khoản", "Vai trò và phạm vi"].map((name) =>
        editor.getByRole("region", { name, exact: true }).boundingBox(),
      ),
    );
    // Hai cột cạnh nhau khi đủ rộng, xếp dọc trên điện thoại.
    if (width > 760)
      expect(access!.x).toBeGreaterThanOrEqual(account!.x + account!.width);
    else expect(access!.y).toBeGreaterThanOrEqual(account!.y + account!.height);
    for (const id of [
      "display-name",
      "email",
      "password",
      "role-id",
      "reason",
    ]) {
      const field = editor.locator(`#iam-${id}`);
      await field.scrollIntoViewIfNeeded();
      await expect(field).toBeVisible();
    }
    const cancelBounds = await editor
      .getByRole("button", { name: "Hủy", exact: true })
      .boundingBox();
    const saveBounds = await editor
      .getByRole("button", { name: "Lưu nhân viên", exact: true })
      .boundingBox();
    expect(
      saveBounds!.x - cancelBounds!.x - cancelBounds!.width,
    ).toBeGreaterThanOrEqual(8);
    await page.screenshot({
      path: `${screenshotRoot}/user-edit-${width}-${theme}.png`,
      fullPage: false,
    });
    await closeDrawer(page, editor);
    expect(
      await page.evaluate(() =>
        window.__iamRequests.filter((request) => request.method !== "GET"),
      ),
    ).toEqual([]);
  });
}

for (const width of [1440, 390]) {
  test(`audit account preferences Vietnamese labels at ${width}px`, async ({
    page,
  }) => {
    await openFixture(page, "audit", width, "light");
    await page.goto(`${page.url()}&profilePreferences=1`);
    await expect(
      page.getByText("Cập nhật tùy chọn tài khoản", { exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Xem chi tiết nhật ký", exact: true })
      .first()
      .click();
    const drawer = page.getByRole("dialog", {
      name: /^Chi tiết nhật ký hệ thống/,
    });
    await drawerGeometry(page, drawer);
    await expect(
      drawer.getByRole("heading", {
        name: /đã cập nhật tùy chọn tài khoản$/,
      }),
    ).toBeVisible();
    await expect(
      drawer.getByText("Các trường thay đổi", { exact: true }),
    ).toBeVisible();
    await expect(
      drawer.getByText("Chế độ giao diện", { exact: false }),
    ).toBeVisible();
    await expect(
      drawer.getByText("Màu chủ đạo", { exact: false }),
    ).toBeVisible();
    await expect(drawer).not.toContainText("Update Profile Preferences");
    await expect(drawer).not.toContainText("Changed Fields");
    await expect(drawer.getByText("theme", { exact: true })).toHaveCount(0);
    await expect(drawer.getByText("accent", { exact: true })).toHaveCount(0);
    await page.screenshot({
      path: `${screenshotRoot}/audit-preferences-vi-${width}.png`,
      fullPage: false,
    });
  });
}
