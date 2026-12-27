import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useT } from "@/shared/i18n/useT";
import { formatQuantity } from "@/shared/utils/format-number";
import { formatPrice, splitSpec } from "./app-catalog";
import {
  CheckIcon,
  ClockIcon,
  NextIcon,
  PauseIcon,
  PictureIcon,
  PlayIcon,
} from "./app-icons";
import type { AppItem } from "./app-item";

export function AppImage({ src, eager }: { src?: string; eager?: boolean }) {
  const [failed, setFailed] = useState<string>();
  if (!src || failed === src)
    return (
      <span className="pva-image pva-image--empty">
        <PictureIcon />
      </span>
    );
  return (
    <span className="pva-image">
      <img
        src={src}
        alt=""
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        draggable={false}
        onError={() => setFailed(src)}
      />
    </span>
  );
}

export function AppPrice({ item }: { item: AppItem }) {
  const t = useT();
  if (item.price === undefined)
    return item.priceFailed ? (
      <strong className="pva-price is-muted">{t("pv.app.priceFailed")}</strong>
    ) : (
      <span className="pva-price pva-skeleton" aria-hidden="true" />
    );
  return (
    <strong className="pva-price">
      {item.price === null ? t("pv.app.askPrice") : formatPrice(item.price)}
    </strong>
  );
}

export function AppStock({ item, icon }: { item: AppItem; icon?: boolean }) {
  const t = useT();
  const text = !item.inStock
    ? t("pv.app.preorder")
    : item.quantity === undefined
      ? t("pv.app.inStock")
      : t("pv.app.stockLeft", {
          count: formatQuantity(item.quantity),
          unit: (item.unit ?? "").toLocaleLowerCase("vi"),
        }).trim();
  return (
    <span
      className={`pva-stock${item.inStock ? "" : " is-preorder"}`}
      data-testid="pv-stock-badge"
      data-stock-status={item.inStock ? "IN_STOCK" : "OUT_OF_STOCK"}
    >
      {icon ? item.inStock ? <CheckIcon /> : <ClockIcon /> : null}
      {text}
    </span>
  );
}

export function SpecValue({ value }: { value: string }) {
  const [number, unit] = splitSpec(value);
  return (
    <>
      {number}
      {unit ? <small> {unit}</small> : null}
    </>
  );
}

export function AppCard({
  item,
  onOpen,
}: {
  item: AppItem;
  onOpen: (id: string) => void;
}) {
  return (
    <button
      type="button"
      className="pva-card"
      data-testid="pv-product-card"
      data-sku-code={item.code}
      onClick={() => onOpen(item.id)}
    >
      <span className="pva-card__media">
        <AppImage src={item.image} />
      </span>
      <span className="pva-card__name">{item.name}</span>
      <span className="pva-card__code">{item.code}</span>
      <span className="pva-card__sale">
        <AppPrice item={item} />
        <AppStock item={item} />
      </span>
    </button>
  );
}

export function CardSkeletons({ count }: { count: number }) {
  return Array.from({ length: count }, (_, index) => (
    <span key={index} className="pva-card" aria-hidden="true">
      <span className="pva-card__media pva-skeleton" />
      <span className="pva-card__name pva-skeleton" />
      <span className="pva-card__code pva-skeleton" />
    </span>
  ));
}

export function SectionHeading({
  title,
  action,
  onAction,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <div className="pva-heading">
      <h2>{title}</h2>
      {action ? (
        <button type="button" className="pva-link" onClick={onAction}>
          {action}
          <NextIcon />
        </button>
      ) : null}
    </div>
  );
}

export function AppChips<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="pva-chips" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Dải trượt theo từng trang, dùng cuộn gốc của trình duyệt nên vuốt trên điện
 * thoại và cuộn ngang trên máy tính đều chạy. `interval` có giá trị thì tự chạy,
 * và luôn có nút dừng; máy đặt giảm chuyển động thì không tự chạy.
 */
export function AppCarousel({
  label,
  className,
  slides,
  interval,
  active,
  onActive,
}: {
  label: string;
  className: string;
  slides: { key: string; label: string; content: ReactNode }[];
  interval?: number;
  active: number;
  onActive: (index: number) => void;
}) {
  const t = useT();
  const rail = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(
    () =>
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
  );
  const running = Boolean(interval) && !paused && slides.length > 1;

  const show = useCallback((index: number) => {
    const node = rail.current;
    const slide = node?.children[index] as HTMLElement | undefined;
    if (node && slide)
      node.scrollTo?.({ left: slide.offsetLeft - node.offsetLeft });
  }, []);

  // Trang đang xem đổi từ bên ngoài (hàng ảnh nhỏ, tự chạy) thì cuộn tới đó.
  useEffect(() => show(active), [active, show]);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) onActive((active + 1) % slides.length);
    }, interval);
    return () => window.clearInterval(timer);
  }, [active, interval, onActive, running, slides.length]);

  const settle = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(settle.current), []);
  const onScroll = () => {
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      const node = rail.current;
      if (!node) return;
      const offsets = [...node.children].map((child) =>
        Math.abs(
          (child as HTMLElement).offsetLeft - node.offsetLeft - node.scrollLeft,
        ),
      );
      const nearest = offsets.indexOf(Math.min(...offsets));
      if (nearest >= 0 && nearest !== active) onActive(nearest);
    }, 120);
  };

  return (
    <div className={className} role="group" aria-label={label}>
      <div
        ref={rail}
        className="pva-carousel"
        onScroll={onScroll}
        onPointerDown={() => interval && setPaused(true)}
      >
        {slides.map((slide, index) => (
          <div
            key={slide.key}
            className="pva-carousel__slide"
            role="group"
            aria-label={slide.label}
            inert={index !== active}
          >
            {slide.content}
          </div>
        ))}
      </div>
      {interval && slides.length > 1 ? (
        <div className="pva-dots">
          {slides.map((slide, index) => (
            <button
              key={slide.key}
              type="button"
              aria-label={slide.label}
              aria-current={index === active}
              onClick={() => onActive(index)}
            />
          ))}
          <button
            type="button"
            className="pva-dots__pause"
            aria-label={t(paused ? "pv.app.play" : "pv.app.pause")}
            onClick={() => setPaused((current) => !current)}
          >
            {paused ? <PlayIcon /> : <PauseIcon />}
          </button>
        </div>
      ) : null}
    </div>
  );
}
