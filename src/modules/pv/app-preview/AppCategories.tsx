import { useEffect, useMemo, useRef, useState } from "react";
import { useT } from "@/shared/i18n/useT";
import { PvErrorState } from "@/modules/pv/components/PvErrorState";
import {
  useCategoryId,
  useStoreCategories,
  useStoreList,
} from "@/modules/pv/hooks/use-pv-storefront";
import type { PvStoreCategory } from "@/modules/pv/types/pv-storefront.types";
import { APP_DOMAINS, categoriesOf, categoryImage } from "./app-catalog";
import { ArrowIcon } from "./app-icons";
import { itemOfPv } from "./app-item";
import {
  AppCard,
  AppCarousel,
  AppChips,
  AppImage,
  CardSkeletons,
} from "./AppParts";
import { AppSearch } from "./AppSearch";

const PICK_COUNT = 8;
/** Lướt qua nhiều nhóm thì chỉ tải sản phẩm của nhóm dừng lại. */
const SETTLE_MS = 240;

function CategoryPicks({
  category,
  onOpen,
  onAll,
  onCover,
}: {
  category: PvStoreCategory;
  onOpen: (id: string) => void;
  onAll: () => void;
  onCover: (code: string, url: string) => void;
}) {
  const t = useT();
  const id = useCategoryId(category.code);
  const { products, prices } = useStoreList(
    useMemo(
      () => ({
        category_id: id.data ?? undefined,
        page: 1,
        per_page: PICK_COUNT,
      }),
      [id.data],
    ),
    Boolean(id.data),
  );
  const items = (products.data?.data ?? []).map((p) => itemOfPv(p, prices));
  const cover = items.find((item) => item.image)?.image;
  useEffect(() => {
    if (cover) onCover(category.code, cover);
  }, [category.code, cover, onCover]);

  const error = id.error ?? products.error;
  if (error)
    return (
      <PvErrorState
        error={error}
        onRetry={() => (id.isError ? id.refetch() : products.refetch())}
      />
    );
  const loading = id.isPending || (Boolean(id.data) && products.isPending);
  if (!loading && items.length === 0)
    return <p className="pva-note">{t("pv.app.categoryEmpty")}</p>;
  const total = products.data?.meta.total ?? category.product_count;
  return (
    <>
      <div className="pva-grid">
        {loading ? <CardSkeletons count={4} /> : null}
        {items.map((item) => (
          <AppCard key={item.id} item={item} onOpen={onOpen} />
        ))}
      </div>
      {total > items.length && !loading ? (
        <button type="button" className="pva-button" onClick={onAll}>
          {t("pv.app.viewCount", { count: total })}
        </button>
      ) : null}
    </>
  );
}

export function AppCategories({
  domain: requested,
  active: requestedCode,
  onChange,
  onOpen,
  onList,
}: {
  domain: string;
  active: string;
  onChange: (domain: string, code: string) => void;
  onOpen: (id: string) => void;
  onList: (filters: Record<string, string>) => void;
}) {
  const t = useT();
  const all = useStoreCategories();
  const [covers, setCovers] = useState<Record<string, string>>({});
  const domains = APP_DOMAINS.filter(({ code }) =>
    all.data?.some((category) => category.domain === code),
  );
  const domain =
    domains.find(({ code }) => code === requested)?.code ?? domains[0]?.code;
  const categories = categoriesOf(all.data ?? [], domain ?? "");
  const index = Math.max(
    0,
    categories.findIndex((category) => category.code === requestedCode),
  );
  const current = categories[index];

  const [settled, setSettled] = useState<string>();
  useEffect(() => {
    const timer = window.setTimeout(
      () => setSettled(current?.code),
      settled ? SETTLE_MS : 0,
    );
    return () => window.clearTimeout(timer);
  }, [current?.code, settled]);
  const picked = categories.find((category) => category.code === settled);

  const thumbs = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const rail = thumbs.current;
    const thumb = rail?.children[index] as HTMLElement | undefined;
    if (rail && thumb)
      rail.scrollTo?.({
        left:
          thumb.offsetLeft -
          rail.offsetLeft -
          (rail.clientWidth - thumb.offsetWidth) / 2,
        behavior: "smooth",
      });
  }, [index]);

  const [addCover] = useState(
    () => (code: string, url: string) =>
      setCovers((known) => (known[code] ? known : { ...known, [code]: url })),
  );
  const imageOf = (code: string) => categoryImage(code) ?? covers[code];

  return (
    <div className="pva-page">
      <h1>{t("pv.app.tabCategories")}</h1>
      <AppSearch onSearch={(keyword) => onList({ keyword })} />
      {all.isError ? (
        <PvErrorState error={all.error} onRetry={() => all.refetch()} />
      ) : all.isPending ? (
        <div className="pva-stage pva-skeleton" aria-hidden="true" />
      ) : !domain ? (
        <p className="pva-note" data-testid="pv-list-empty">
          {t("pv.catalog.emptyTitle")}
        </p>
      ) : (
        <>
          <AppChips
            label={t("pv.app.domainAria")}
            value={domain}
            onChange={(code) => onChange(code, "")}
            options={domains.map(({ code, label }) => ({
              value: code,
              label: t(label),
            }))}
          />
          <AppCarousel
            key={domain}
            className="pva-stages"
            label={t("pv.app.tabCategories")}
            active={index}
            onActive={(next) => onChange(domain, categories[next].code)}
            slides={categories.map((category) => ({
              key: category.code,
              label: category.name,
              content: (
                <button
                  type="button"
                  className="pva-stage"
                  onClick={() => onList({ category: category.code })}
                >
                  <strong>{category.name}</strong>
                  <small>
                    {t("pv.app.productCount", {
                      count: category.product_count,
                    })}
                  </small>
                  <span
                    className="pva-stage__machine"
                    data-photo={!categoryImage(category.code) || undefined}
                  >
                    <AppImage src={imageOf(category.code)} eager />
                  </span>
                  <span className="pva-stage__go">
                    <ArrowIcon />
                  </span>
                </button>
              ),
            }))}
          />
          <div
            ref={thumbs}
            className="pva-thumbs"
            role="group"
            aria-label={t("pv.app.categoryAria")}
          >
            {categories.map((category, position) => (
              <button
                key={category.code}
                type="button"
                aria-pressed={position === index}
                onClick={() => onChange(domain, category.code)}
              >
                <AppImage src={imageOf(category.code)} />
                {category.name}
              </button>
            ))}
          </div>
          {picked ? (
            <CategoryPicks
              key={picked.code}
              category={picked}
              onOpen={onOpen}
              onAll={() => onList({ category: picked.code })}
              onCover={addCover}
            />
          ) : null}
        </>
      )}
    </div>
  );
}
