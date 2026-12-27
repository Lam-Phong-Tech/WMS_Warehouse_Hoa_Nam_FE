import { useMemo } from "react";
import { useT } from "@/shared/i18n/useT";
import { PvErrorState } from "@/modules/pv/components/PvErrorState";
import { PvFreshnessIndicator } from "@/modules/pv/components/PvFreshness";
import {
  usePvIndustries,
  usePvRecommendations,
} from "@/modules/pv/hooks/use-pv";
import {
  useCategoryId,
  useStoreCategories,
  useStoreList,
  useStorePrices,
} from "@/modules/pv/hooks/use-pv-storefront";
import { itemOfPv } from "./app-item";
import { AppCard, AppChips, CardSkeletons, SectionHeading } from "./AppParts";
import { AppSearch } from "./AppSearch";

const PER_PAGE = 12;

/**
 * SCR-PV-01 — danh sách có tìm kiếm, lọc và phân trang (REQ-SRS-017/018/019).
 * Toàn bộ bộ lọc nằm trên URL để link chia sẻ mở lại đúng trạng thái.
 */
export function AppProducts({
  params,
  onPatch,
  onOpen,
}: {
  params: URLSearchParams;
  onPatch: (next: Record<string, string | null>) => void;
  onOpen: (id: string) => void;
}) {
  const t = useT();
  const keyword = params.get("keyword") ?? "";
  const industryId = params.get("industry_id") ?? "";
  const tagId = params.get("tag_id") ?? "";
  const inStock = params.get("in_stock") === "1";
  const categoryCode = params.get("category") ?? "";
  // `page` trên URL sửa tay được: "0", "-3", "abc" đều phải về số nguyên ≥ 1.
  const pageRaw = Number(params.get("page") ?? "1");
  const page =
    Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;

  const resolved = useCategoryId(categoryCode);
  const categoryId = categoryCode
    ? (resolved.data ?? "")
    : (params.get("category_id") ?? "");
  const { products, prices } = useStoreList(
    useMemo(
      () => ({
        keyword: keyword || undefined,
        industry_id: industryId || undefined,
        category_id: categoryId || undefined,
        tag_id: tagId || undefined,
        in_stock: inStock || undefined,
        page,
        per_page: PER_PAGE,
      }),
      [keyword, industryId, categoryId, tagId, inStock, page],
    ),
    !categoryCode || Boolean(resolved.data),
  );

  const categories = useStoreCategories();
  const industries = usePvIndustries();
  const recommendations = usePvRecommendations(industryId || undefined);
  const recommended = recommendations.data?.data ?? [];
  const recommendedPrices = useStorePrices(
    useMemo(
      () => (recommendations.data?.data ?? []).map((item) => item.sku_id),
      [recommendations.data],
    ),
  );

  const items = products.data?.data ?? [];
  const meta = products.data?.meta;
  const total = meta?.total ?? 0;
  const lastPage = meta?.last_page ?? 1;
  const emptyCategory = categoryCode !== "" && resolved.data === null;
  const error = (categoryCode && resolved.error) || products.error;
  const filtered = Boolean(
    keyword ||
    industryId ||
    tagId ||
    inStock ||
    categoryCode ||
    params.get("category_id"),
  );
  const categoryName = categories.data?.find(
    (category) => category.code === categoryCode,
  )?.name;

  return (
    <div className="pva-page" data-testid="pv-app-products">
      <h1>{categoryName ?? t("pv.app.allProducts")}</h1>
      <AppSearch
        value={keyword}
        autoFocus={params.get("focus") === "1"}
        onSearch={(value) => onPatch({ keyword: value || null, focus: null })}
      />
      <div className="pva-filters">
        <AppChips
          label={t("pv.catalog.filterAria")}
          value={inStock ? "in" : "all"}
          onChange={(value) =>
            onPatch({ in_stock: value === "in" ? "1" : null })
          }
          options={[
            { value: "all", label: t("pv.app.all") },
            { value: "in", label: t("pv.app.inStock") },
          ]}
        />
        {industries.data?.data.length ? (
          <AppChips
            label={t("pv.catalog.industryFilter")}
            value={industryId}
            onChange={(value) =>
              onPatch({ industry_id: value === industryId ? null : value })
            }
            options={industries.data.data.map((industry) => ({
              value: industry.industry_id,
              label: industry.industry_name,
            }))}
          />
        ) : null}
      </div>

      {recommended.length ? (
        <section data-testid="pv-recommendations">
          <SectionHeading title={t("pv.catalog.recommendationsTitle")} />
          <div className="pva-rail pva-rail--cards">
            {recommended.map((product) => (
              <AppCard
                key={product.sku_id}
                item={itemOfPv(product, recommendedPrices)}
                onOpen={onOpen}
              />
            ))}
          </div>
        </section>
      ) : null}

      {error ? (
        <PvErrorState
          error={error}
          onRetry={() =>
            resolved.isError ? resolved.refetch() : products.refetch()
          }
        />
      ) : !emptyCategory && products.isPending ? (
        <div
          className="pva-grid"
          data-testid="pv-list-loading"
          role="status"
          aria-label={t("pv.catalog.loading")}
        >
          <CardSkeletons count={8} />
        </div>
      ) : items.length === 0 ? (
        <div className="pva-empty" data-testid="pv-list-empty">
          <h2>
            {t(
              filtered
                ? "pv.catalog.emptyFilteredTitle"
                : "pv.catalog.emptyTitle",
            )}
          </h2>
          <p>
            {t(
              filtered
                ? "pv.catalog.emptyFilteredDesc"
                : "pv.catalog.emptyDesc",
            )}
          </p>
          {filtered ? (
            <button
              type="button"
              className="pva-button"
              data-testid="pv-clear-filters"
              onClick={() =>
                onPatch({
                  keyword: null,
                  industry_id: null,
                  category_id: null,
                  category: null,
                  tag_id: null,
                  in_stock: null,
                })
              }
            >
              {t("pv.catalog.clearFilters")}
            </button>
          ) : null}
        </div>
      ) : (
        <>
          <div className="pva-count">
            <span>{t("pv.app.productCount", { count: total })}</span>
            <PvFreshnessIndicator meta={meta} />
          </div>
          <div className="pva-grid" data-testid="pv-product-grid">
            {items.map((product) => (
              <AppCard
                key={product.sku_id}
                item={itemOfPv(product, prices)}
                onOpen={onOpen}
              />
            ))}
          </div>
          {lastPage > 1 ? (
            <nav
              className="pva-pages"
              aria-label={t("pv.catalog.paginationAria")}
            >
              <button
                type="button"
                className="pva-button"
                disabled={page <= 1}
                data-testid="pv-prev-page"
                onClick={() => onPatch({ page: String(page - 1) })}
              >
                {t("pv.catalog.prevPage")}
              </button>
              <span>{t("pv.app.pageInfo", { page, lastPage })}</span>
              <button
                type="button"
                className="pva-button"
                disabled={page >= lastPage}
                data-testid="pv-next-page"
                onClick={() => onPatch({ page: String(page + 1) })}
              >
                {t("pv.catalog.nextPage")}
              </button>
            </nav>
          ) : null}
        </>
      )}
    </div>
  );
}
