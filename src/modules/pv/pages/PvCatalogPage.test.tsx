import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { useLocation } from "react-router-dom";
import { renderWithProviders } from "@/test/test-utils";
import type { PvProduct } from "@/modules/pv/types/pv.types";
import type { PvStoreProduct } from "@/modules/pv/types/pv-storefront.types";

const pv = vi.hoisted(() => ({
  getPvProducts: vi.fn(),
  getPvProduct: vi.fn(),
  getPvIndustries: vi.fn(),
  getPvRecommendations: vi.fn(),
}));
const store = vi.hoisted(() => ({
  getStoreConfig: vi.fn(),
  getStoreCategories: vi.fn(),
  getStoreProducts: vi.fn(),
  getStoreProductsByIds: vi.fn(),
  getStoreProduct: vi.fn(),
  getStoreRelated: vi.fn(),
}));
const getPvProductsMock = pv.getPvProducts;

vi.mock("@/modules/pv/services/pv-public.service", () => pv);
vi.mock("@/modules/pv/services/pv-storefront.service", () => store);

import PvCatalogPage from "@/modules/pv/pages/PvCatalogPage";

function productFixture(overrides: Partial<PvProduct> = {}): PvProduct {
  return {
    sku_id: "11111111-1111-4111-8111-111111111111",
    sku_code: "SKU-PV-001",
    sku_name: "Máy khoan cầm tay",
    display_name: "Máy khoan cầm tay HN",
    description: null,
    unit: "cái",
    brand_id: null,
    brand_name: "Hoa Nam",
    category_id: null,
    category_name: null,
    power_source_id: null,
    power_source_name: "Điện 220V",
    model_name: null,
    available_qty: 12,
    stock_status: "IN_STOCK",
    stock_label: "Còn hàng",
    last_inventory_sync_at: null,
    max_staleness_seconds: 60,
    images: [],
    industries: [],
    tags: [],
    ...overrides,
  };
}

function storeFixture(overrides: Partial<PvStoreProduct> = {}): PvStoreProduct {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    slug: "sku-pv-001",
    name: "Máy khoan cầm tay HN",
    short_description: null,
    description: null,
    primary_code: "SKU-PV-001",
    unit: "Cái",
    domain: "POWER_TOOLS",
    brand: null,
    category: { code: "PT_CONCRETE", name: "Máy khoan búa" },
    power_source: null,
    features: [{ code: "led", name: "Đèn LED" }],
    images: [],
    is_featured: true,
    availability: "IN_STOCK",
    price: 1290000,
    ...overrides,
  };
}

const LIST = ["/pv?view=products"];

function Location() {
  const { pathname, search } = useLocation();
  return <output data-testid="location">{pathname + search}</output>;
}

beforeEach(() => {
  vi.resetAllMocks();
  pv.getPvProducts.mockResolvedValue({ data: [], meta: { total: 0 } });
  pv.getPvIndustries.mockResolvedValue({ data: [], meta: {} });
  pv.getPvRecommendations.mockResolvedValue({ data: [], meta: {} });
  store.getStoreConfig.mockResolvedValue({});
  store.getStoreCategories.mockResolvedValue([]);
  store.getStoreProducts.mockResolvedValue([]);
  store.getStoreProductsByIds.mockResolvedValue([]);
  store.getStoreRelated.mockResolvedValue([]);
  store.getStoreProduct.mockResolvedValue(storeFixture());
});

/**
 * WWHN-252 · SCR-PV-01 — Annex D yêu cầu mỗi màn có trạng thái Loading / Empty /
 * Error rõ ràng. Test khoá đúng ba trạng thái đó bằng hook `data-ui-state` của
 * WWHN-268, để bằng chứng QA2 không phải dò theo chuỗi tiếng Việt hiển thị.
 */
describe("WWHN-252 · PvCatalogPage (SCR-PV-01)", () => {
  it("hiện trạng thái loading trước khi có dữ liệu", async () => {
    getPvProductsMock.mockReturnValue(new Promise(() => {}));

    renderWithProviders(<PvCatalogPage />, LIST);

    expect(await screen.findByTestId("pv-list-loading")).toBeInTheDocument();
  });

  it("hiện sản phẩm kèm tồn khả dụng và nhãn còn hàng", async () => {
    getPvProductsMock.mockResolvedValue({
      data: [productFixture()],
      meta: { total: 1, last_page: 1, current_page: 1 },
    });

    renderWithProviders(<PvCatalogPage />, LIST);

    expect(await screen.findByTestId("pv-product-grid")).toBeInTheDocument();
    expect(screen.getByText("Máy khoan cầm tay HN")).toBeInTheDocument();
    expect(screen.getByTestId("pv-stock-badge")).toHaveAttribute(
      "data-stock-status",
      "IN_STOCK",
    );
    expect(screen.getByText(/12/)).toBeInTheDocument();
  });

  /** DEC-CATALOG-001 / REQ-SRS-036: publish độc lập tồn kho. */
  it("vẫn hiện sản phẩm tồn 0 với nhãn Đặt trước", async () => {
    getPvProductsMock.mockResolvedValue({
      data: [
        productFixture({
          available_qty: 0,
          stock_status: "OUT_OF_STOCK",
          stock_label: "Chưa có hàng",
        }),
      ],
      meta: { total: 1, last_page: 1, current_page: 1 },
    });

    renderWithProviders(<PvCatalogPage />, LIST);

    const badge = await screen.findByTestId("pv-stock-badge");
    expect(badge).toHaveAttribute("data-stock-status", "OUT_OF_STOCK");
    expect(badge).toHaveTextContent("Đặt trước");
  });

  it("hiện trạng thái rỗng khi chưa có sản phẩm công bố", async () => {
    getPvProductsMock.mockResolvedValue({ data: [], meta: { total: 0 } });

    renderWithProviders(<PvCatalogPage />, LIST);

    expect(await screen.findByTestId("pv-list-empty")).toBeInTheDocument();
  });

  it("hiện trạng thái rỗng kèm hành động xoá lọc khi đang lọc", async () => {
    getPvProductsMock.mockResolvedValue({ data: [], meta: { total: 0 } });

    renderWithProviders(<PvCatalogPage />, ["/pv?keyword=khong-ton-tai"]);

    expect(await screen.findByTestId("pv-list-empty")).toBeInTheDocument();
    expect(screen.getByTestId("pv-clear-filters")).toBeInTheDocument();
  });

  it("hiện lỗi kèm request_id khi BE trả 500", async () => {
    getPvProductsMock.mockRejectedValue(
      Object.assign(new Error("Lỗi hệ thống"), {
        status: 500,
        requestId: "req-500",
      }),
    );

    renderWithProviders(<PvCatalogPage />, LIST);

    expect(await screen.findByTestId("pv-error-generic")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByText(/req-500/)).toBeInTheDocument(),
    );
  });

  /** WWHN-289: 429 phải là thông điệp riêng, không mời bấm Thử lại liên tục. */
  it("hiện thông điệp riêng khi bị rate limit 429", async () => {
    getPvProductsMock.mockRejectedValue(
      Object.assign(new Error("rate limited"), {
        status: 429,
        isRateLimited: true,
        retryAfterSeconds: 30,
      }),
    );

    renderWithProviders(<PvCatalogPage />, LIST);

    expect(
      await screen.findByTestId("pv-error-rate-limited"),
    ).toBeInTheDocument();
    expect(screen.getByText(/30 giây/)).toBeInTheDocument();
  });

  it("hiện trạng thái mất kết nối khi request không tới được BE", async () => {
    getPvProductsMock.mockRejectedValue(
      Object.assign(new Error("offline"), { isOffline: true }),
    );

    renderWithProviders(<PvCatalogPage />, LIST);

    expect(await screen.findByTestId("pv-error-offline")).toBeInTheDocument();
  });

  /** NFR-SRS-016: data_as_of phải hiển thị và chuyển degraded khi quá ngưỡng. */
  it("gắn nhãn độ tươi dữ liệu theo data_as_of của BE", async () => {
    getPvProductsMock.mockResolvedValue({
      data: [productFixture()],
      meta: {
        total: 1,
        last_page: 1,
        current_page: 1,
        data_as_of: new Date().toISOString(),
        received_at: Date.now(),
        max_staleness_seconds: 60,
        inventory_freshness: "LIVE",
      },
    });

    renderWithProviders(<PvCatalogPage />, LIST);

    const badge = await screen.findByTestId("pv-freshness");
    expect(badge).toHaveAttribute("data-pv-freshness", "live");
  });

  it("báo degraded khi response cũ hơn ngưỡng staleness", async () => {
    getPvProductsMock.mockResolvedValue({
      data: [productFixture()],
      meta: {
        total: 1,
        last_page: 1,
        current_page: 1,
        // Response bi mot tang cache giu lai 5 phut truoc khi toi client.
        data_as_of: new Date(Date.now() - 5 * 60_000).toISOString(),
        received_at: Date.now(),
        max_staleness_seconds: 60,
      },
    });

    renderWithProviders(<PvCatalogPage />, LIST);

    await waitFor(() =>
      expect(screen.getByTestId("pv-freshness")).toHaveAttribute(
        "data-pv-freshness",
        "degraded",
      ),
    );
  });

  it("đọc bộ lọc từ URL để link chia sẻ tái hiện đúng trạng thái", async () => {
    getPvProductsMock.mockResolvedValue({
      data: [],
      meta: { total: 0 },
    });

    renderWithProviders(<PvCatalogPage />, [
      "/pv?keyword=khoan&industry_id=22222222-2222-4222-8222-222222222222&in_stock=1&page=2",
    ]);

    await waitFor(() => expect(getPvProductsMock).toHaveBeenCalled());
    expect(getPvProductsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        keyword: "khoan",
        industry_id: "22222222-2222-4222-8222-222222222222",
        in_stock: true,
        page: 2,
      }),
    );
  });
});

describe("App PV xem trước", () => {
  const ID = productFixture().sku_id;
  const listOf = (...items: PvProduct[]) => ({
    data: items,
    meta: { total: items.length, last_page: 1, current_page: 1 },
  });

  it("mở /pv là trang chủ của app, không có chỗ đặt hàng", async () => {
    store.getStoreCategories.mockResolvedValue([
      {
        code: "PT_CONCRETE",
        name: "Máy khoan búa",
        domain: "POWER_TOOLS",
        product_count: 3,
      },
    ]);
    store.getStoreProducts.mockResolvedValue([storeFixture()]);
    pv.getPvProducts.mockResolvedValue(listOf(productFixture()));

    renderWithProviders(<PvCatalogPage />, ["/pv"]);

    expect(await screen.findByText("Hôm nay bạn làm gì?")).toBeInTheDocument();
    // Một thẻ ở "nổi bật", một thẻ ở lưới "tất cả sản phẩm".
    await waitFor(() =>
      expect(screen.getAllByTestId("pv-product-card")).toHaveLength(2),
    );
    expect(screen.queryByText(/giỏ|mua ngay/i)).not.toBeInTheDocument();
  });

  it("ghép giá App PV vào danh sách; mã chưa có giá ghi Liên hệ báo giá", async () => {
    const other = "33333333-3333-4333-8333-333333333333";
    pv.getPvProducts.mockResolvedValue(
      listOf(productFixture(), productFixture({ sku_id: other })),
    );
    store.getStoreProductsByIds.mockResolvedValue([storeFixture()]);

    renderWithProviders(<PvCatalogPage />, LIST);

    expect(await screen.findByText("1.290.000 ₫")).toBeInTheDocument();
    expect(screen.getByText("Liên hệ báo giá")).toBeInTheDocument();
    expect(store.getStoreProductsByIds).toHaveBeenCalledWith([ID, other]);
  });

  it("lỗi giá không làm mất danh sách", async () => {
    pv.getPvProducts.mockResolvedValue(listOf(productFixture()));
    store.getStoreProductsByIds.mockRejectedValue(
      Object.assign(new Error("x"), { status: 400 }),
    );

    renderWithProviders(<PvCatalogPage />, LIST);

    expect(await screen.findByText("Chưa tải được giá")).toBeInTheDocument();
    expect(screen.getByText("Máy khoan cầm tay HN")).toBeInTheDocument();
  });

  it("lọc theo mã nhóm hàng bằng UUID của nhóm đó", async () => {
    store.getStoreProducts.mockResolvedValue([storeFixture()]);
    pv.getPvProduct.mockResolvedValue({
      data: productFixture({ category_id: "cat-uuid" }),
      meta: {},
    });

    renderWithProviders(<PvCatalogPage />, [
      "/pv?view=products&category=PT_CONCRETE",
    ]);

    await waitFor(() =>
      expect(pv.getPvProducts).toHaveBeenCalledWith(
        expect.objectContaining({ category_id: "cat-uuid" }),
      ),
    );
    // Không được hỏi cả kho trong lúc chưa biết UUID.
    expect(pv.getPvProducts).toHaveBeenCalledTimes(1);
  });

  it("nhóm không còn sản phẩm thì báo rỗng, không hiện cả kho", async () => {
    renderWithProviders(<PvCatalogPage />, [
      "/pv?view=products&category=PT_SAW",
    ]);

    expect(await screen.findByTestId("pv-list-empty")).toBeInTheDocument();
    expect(pv.getPvProducts).not.toHaveBeenCalled();
  });

  it("chạm thẻ mở chi tiết, nút quay lại trả về đúng bộ lọc", async () => {
    pv.getPvProducts.mockResolvedValue(listOf(productFixture()));
    pv.getPvProduct.mockResolvedValue({ data: productFixture(), meta: {} });
    store.getStoreProductsByIds.mockResolvedValue([storeFixture()]);
    store.getStoreProduct.mockResolvedValue(
      storeFixture({
        specifications: [
          { code: "voltage", label: "Điện áp", value: "20 V" },
          { code: "power", label: "Công suất", value: null },
        ],
      }),
    );

    renderWithProviders(
      <>
        <PvCatalogPage />
        <Location />
      </>,
      ["/pv?view=products&in_stock=1"],
    );
    fireEvent.click(await screen.findByTestId("pv-product-card"));

    expect(await screen.findByText("Đèn LED")).toBeInTheDocument();
    const detail = screen.getByTestId("pv-app-detail");
    expect(await within(detail).findByText("20 V")).toBeInTheDocument();
    expect(within(detail).queryByText("Công suất")).not.toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveTextContent(
      `/pv?view=products&in_stock=1&product=${ID}`,
    );

    fireEvent.click(screen.getByRole("button", { name: "Quay lại" }));
    expect(await screen.findByTestId("pv-app-products")).toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveTextContent(
      "/pv?view=products&in_stock=1",
    );
  });

  it("sản phẩm đã ẩn thì báo không tìm thấy", async () => {
    pv.getPvProduct.mockRejectedValue(
      Object.assign(new Error("404"), { status: 404, isNotFound: true }),
    );

    renderWithProviders(<PvCatalogPage />, [`/pv?product=${ID}`]);

    expect(await screen.findByTestId("pv-detail-missing")).toBeInTheDocument();
  });

  it("trang hỗ trợ chỉ mở liên kết https từ cấu hình", async () => {
    store.getStoreConfig.mockResolvedValue({
      contact: { hotline: "098 000 0000", zalo_oa_url: "javascript:alert(1)" },
    });

    renderWithProviders(<PvCatalogPage />, ["/pv?view=support"]);

    expect(
      await screen.findByRole("link", { name: /098 000 0000/ }),
    ).toHaveAttribute("href", "tel:0980000000");
    expect(screen.queryByText("Chat Zalo")).not.toBeInTheDocument();
  });
});
