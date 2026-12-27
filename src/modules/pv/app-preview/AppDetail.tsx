import { useMemo, useState } from "react";
import { useT } from "@/shared/i18n/useT";
import { PvErrorState } from "@/modules/pv/components/PvErrorState";
import type { PublicApiError } from "@/shared/api/public-http";
import { usePvProduct } from "@/modules/pv/hooks/use-pv";
import {
  useStorePrices,
  useStoreProduct,
  useStoreRelated,
} from "@/modules/pv/hooks/use-pv-storefront";
import { AppContact } from "./AppSupport";
import { itemOfPv, itemOfStore } from "./app-item";
import {
  AppCard,
  AppImage,
  AppPrice,
  AppStock,
  SectionHeading,
  SpecValue,
} from "./AppParts";

/** Chi tiết sản phẩm: tồn từ `/pv/products/{id}`, giá và thông số từ `/public/products`. */
export function AppDetail({
  id,
  onOpen,
  onClose,
}: {
  id: string;
  onOpen: (id: string) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [photo, setPhoto] = useState(0);
  const query = usePvProduct(id);
  const prices = useStorePrices(useMemo(() => [id], [id]));
  const store = prices.byId.get(id);
  const detail = useStoreProduct(store?.slug);
  const related = useStoreRelated(store?.slug);

  if (query.isError) {
    const notFound = (query.error as PublicApiError).isNotFound;
    return (
      <div className="pva-page" data-testid="pv-app-detail">
        {notFound ? (
          <div className="pva-empty" data-testid="pv-detail-missing">
            <h2>{t("pv.app.missingTitle")}</h2>
            <p>{t("pv.app.missingDesc")}</p>
            <button type="button" className="pva-button" onClick={onClose}>
              {t("pv.app.viewAll")}
            </button>
          </div>
        ) : (
          <PvErrorState error={query.error} onRetry={() => query.refetch()} />
        )}
      </div>
    );
  }

  const product = query.data?.data;
  if (!product)
    return (
      <div className="pva-detail" aria-busy="true" data-testid="pv-app-detail">
        <div className="pva-detail__stage" />
        <div className="pva-detail__summary">
          <span className="pva-card__name pva-skeleton" />
          <span className="pva-card__code pva-skeleton" />
        </div>
      </div>
    );

  const item = itemOfPv(product, prices);
  const unit = product.unit?.toLocaleLowerCase("vi");
  // API trả ảnh chính trước hay sau tuỳ thứ tự lưu; ảnh chính luôn đứng đầu ở đây.
  const images = [...product.images].sort(
    (a, b) => Number(b.is_primary) - Number(a.is_primary),
  );
  const specs = (detail.data?.specifications ?? []).filter((s) => s.value);
  const features = store?.features ?? [];
  const facts = [
    [t("pv.app.factCode"), product.sku_code],
    [t("pv.app.factBrand"), product.brand_name],
    [t("pv.app.factCategory"), product.category_name],
    [t("pv.app.factPower"), product.power_source_name],
  ].filter((fact): fact is [string, string] => Boolean(fact[1]));

  return (
    <article data-testid="pv-app-detail">
      <div className="pva-detail">
        <section
          className="pva-detail__stage"
          aria-label={t("pv.app.photosAria")}
        >
          <AppImage src={images[photo]?.url ?? images[0]?.url} eager />
          {images.length > 1 ? (
            <div className="pva-detail__thumbs">
              {images.map((image, index) => (
                <button
                  key={image.url}
                  type="button"
                  aria-label={t("pv.app.photoAria", { index: index + 1 })}
                  aria-pressed={index === photo}
                  onClick={() => setPhoto(index)}
                >
                  <AppImage src={image.url} />
                </button>
              ))}
            </div>
          ) : null}
        </section>
        <div className="pva-detail__summary">
          <p className="pva-detail__top">
            {product.sku_code}
            <AppStock item={item} icon />
          </p>
          <h1>{product.display_name}</h1>
          <p className="pva-detail__price">
            <AppPrice item={item} />
            {item.price && unit ? <span>/{unit}</span> : null}
          </p>
          {specs.length ? (
            <dl className="pva-detail__specs">
              {specs.slice(0, 3).map((spec) => (
                <div key={spec.code}>
                  <dt>{spec.label}</dt>
                  <dd>
                    <SpecValue value={spec.value ?? ""} />
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
          {product.description ? (
            <p className="pva-detail__lead">{product.description}</p>
          ) : null}
          {features.length ? (
            <section className="pva-block">
              <h2>{t("pv.app.benefits")}</h2>
              <ul>
                {features.map((feature) => (
                  <li key={feature.code}>{feature.name}</li>
                ))}
              </ul>
            </section>
          ) : null}
          <AppContact />
        </div>
      </div>

      <div className="pva-page pva-detail__more">
        <section className="pva-block">
          <h2>{t("pv.app.info")}</h2>
          <dl className="pva-facts">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
        {specs.length ? (
          <section className="pva-block">
            <h2>{t("pv.app.specs")}</h2>
            <dl className="pva-facts">
              {specs.map((spec) => (
                <div key={spec.code}>
                  <dt>{spec.label}</dt>
                  <dd>{spec.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null}
      </div>

      {related.data?.length ? (
        <div className="pva-page">
          <section>
            <SectionHeading title={t("pv.app.related")} />
            <div className="pva-rail pva-rail--cards">
              {related.data.map((other) => (
                <AppCard
                  key={other.id}
                  item={itemOfStore(other)}
                  onOpen={onOpen}
                />
              ))}
            </div>
          </section>
        </div>
      ) : null}
    </article>
  );
}
