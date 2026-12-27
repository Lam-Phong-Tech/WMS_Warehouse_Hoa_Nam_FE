import { useMemo, useState } from "react";
import { useT } from "@/shared/i18n/useT";
import { PvErrorState } from "@/modules/pv/components/PvErrorState";
import {
  useStoreCategories,
  useStoreFeatured,
  useStoreList,
  useStoreSpecs,
} from "@/modules/pv/hooks/use-pv-storefront";
import { APP_JOBS } from "./app-catalog";
import { ArrowIcon } from "./app-icons";
import { itemOfPv, itemOfStore } from "./app-item";
import {
  AppCard,
  AppCarousel,
  AppChips,
  AppImage,
  AppPrice,
  CardSkeletons,
  SectionHeading,
  SpecValue,
} from "./AppParts";
import { AppLogo } from "./AppLogo";
import { AppSearch } from "./AppSearch";

const HERO_COUNT = 4;
const FEATURED_COUNT = 12;
const GRID_COUNT = 12;

export function AppHome({
  onOpen,
  onList,
  onCategories,
}: {
  onOpen: (id: string) => void;
  onList: (filters?: Record<string, string>) => void;
  onCategories: () => void;
}) {
  const t = useT();
  const [stock, setStock] = useState<"all" | "in">("all");
  const [slide, setSlide] = useState(0);
  const categories = useStoreCategories();
  const featured = useStoreFeatured(FEATURED_COUNT);
  const { products, prices } = useStoreList(
    useMemo(
      () => ({ in_stock: stock === "in", page: 1, per_page: GRID_COUNT }),
      [stock],
    ),
  );

  const featuredItems = featured.data ?? [];
  // Banner ưu tiên hàng đang có sẵn; hết sạch thì vẫn giới thiệu hàng nổi bật.
  const inStock = featuredItems.filter((p) => p.availability === "IN_STOCK");
  const heroes = (inStock.length ? inStock : featuredItems).slice(
    0,
    HERO_COUNT,
  );
  const specs = useStoreSpecs(heroes);
  const jobs = APP_JOBS.filter((job) =>
    categories.data?.some(
      (item) => item.code === job.category && item.product_count > 0,
    ),
  );
  const grid = products.data?.data ?? [];

  const headlineOf = (code: string | undefined, index: number) => {
    const job = APP_JOBS.find((item) => item.category === code);
    // Hai máy cùng nhóm thì máy sau ghi tên, không lặp lại một câu.
    const repeated = heroes
      .slice(0, index)
      .some((other) => other.category?.code === code);
    return job && !repeated ? job.headline.map((line) => t(line)) : null;
  };

  return (
    <>
      <section className="pva-hero" aria-label={t("pv.app.featured")}>
        {heroes.length ? (
          <AppCarousel
            className="pva-hero__carousel"
            label={t("pv.app.featured")}
            interval={4800}
            active={Math.min(slide, heroes.length - 1)}
            onActive={setSlide}
            slides={heroes.map((product, index) => {
              const item = itemOfStore(product);
              const lines = headlineOf(product.category?.code, index);
              const Tag = index === 0 ? "h1" : "h2";
              const facts = (specs[index]?.data?.specifications ?? [])
                .filter((spec) => spec.value)
                .slice(0, 2);
              return {
                key: product.id,
                label: product.name,
                content: (
                  <article className="pva-slide">
                    <Tag>
                      {lines ? (
                        <>
                          {lines[0]}
                          <br />
                          {lines[1]}
                        </>
                      ) : (
                        product.name
                      )}
                    </Tag>
                    <div className="pva-slide__media">
                      <AppImage src={item.image} eager={index === 0} />
                    </div>
                    <div className="pva-slide__copy">
                      <dl>
                        {facts.map((spec) => (
                          <div key={spec.code}>
                            <dt>{spec.label}</dt>
                            <dd>
                              <SpecValue value={spec.value ?? ""} />
                            </dd>
                          </div>
                        ))}
                      </dl>
                      <span className="pva-slide__code">{item.code}</span>
                      <AppPrice item={item} />
                      <button
                        type="button"
                        className="pva-slide__cta"
                        aria-label={t("pv.app.viewProductAria", {
                          name: product.name,
                        })}
                        onClick={() => onOpen(product.id)}
                      >
                        {t("pv.app.viewProduct")}
                        <ArrowIcon />
                      </button>
                    </div>
                  </article>
                ),
              };
            })}
          />
        ) : (
          <div className="pva-slide" aria-busy={featured.isPending}>
            <h1>
              {t("pv.app.headDefault1")}
              <br />
              {t("pv.app.headDefault2")}
            </h1>
          </div>
        )}
      </section>

      <div className="pva-sheet">
        <AppSearch onSearch={(keyword) => onList({ keyword })} />

        {jobs.length ? (
          <section>
            <SectionHeading
              title={t("pv.app.jobsTitle")}
              action={t("pv.app.all")}
              onAction={onCategories}
            />
            <div className="pva-rail">
              {jobs.map((job) => (
                <button
                  key={job.category}
                  type="button"
                  className="pva-job"
                  onClick={() => onList({ category: job.category })}
                >
                  {t(job.label)}
                  <img src={job.image} alt="" loading="lazy" />
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {featured.isPending || featuredItems.length ? (
          <section>
            <SectionHeading title={t("pv.app.featured")} />
            <div className="pva-rail pva-rail--cards">
              {featured.isPending ? <CardSkeletons count={4} /> : null}
              {featuredItems.map((product) => (
                <AppCard
                  key={product.id}
                  item={itemOfStore(product)}
                  onOpen={onOpen}
                />
              ))}
            </div>
          </section>
        ) : null}

        <section>
          <SectionHeading title={t("pv.app.allProducts")} />
          <AppChips
            label={t("pv.catalog.filterAria")}
            value={stock}
            onChange={setStock}
            options={[
              { value: "all", label: t("pv.app.all") },
              { value: "in", label: t("pv.app.inStock") },
            ]}
          />
          {products.isError ? (
            <PvErrorState
              error={products.error}
              onRetry={() => products.refetch()}
            />
          ) : !products.isPending && grid.length === 0 ? (
            <p className="pva-note" data-testid="pv-list-empty">
              {t(
                stock === "in"
                  ? "pv.catalog.emptyFilteredTitle"
                  : "pv.catalog.emptyTitle",
              )}
            </p>
          ) : (
            <div className="pva-grid" data-testid="pv-product-grid">
              {products.isPending ? <CardSkeletons count={4} /> : null}
              {grid.map((product) => (
                <AppCard
                  key={product.sku_id}
                  item={itemOfPv(product, prices)}
                  onOpen={onOpen}
                />
              ))}
            </div>
          )}
          <button
            type="button"
            className="pva-button"
            onClick={() => onList(stock === "in" ? { in_stock: "1" } : {})}
          >
            {t("pv.app.viewAll")}
          </button>
        </section>

        <footer className="pva-foot">
          <AppLogo />
          <p>{t("pv.app.tagline")}</p>
        </footer>
      </div>
    </>
  );
}
