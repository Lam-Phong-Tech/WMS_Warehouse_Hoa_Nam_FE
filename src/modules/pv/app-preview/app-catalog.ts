import type { MessageKey } from "@/shared/i18n/messages";
import type { PvStoreCategory } from "@/modules/pv/types/pv-storefront.types";

const machine = (code: string) => `/pv-app/machines/${code}.webp`;

interface AppJob {
  category: string;
  label: MessageKey;
  headline: readonly [MessageKey, MessageKey];
  image: string;
}

/**
 * "Hôm nay bạn làm gì?" và câu mở đầu của banner, theo mã nhóm hàng — cùng bảng
 * với Zalo mini app. Nhóm không có trong dữ liệu thật thì ô tương ứng không hiện.
 */
export const APP_JOBS: readonly AppJob[] = [
  {
    category: "PT_CONCRETE",
    label: "pv.app.jobConcrete",
    headline: ["pv.app.headConcrete1", "pv.app.headConcrete2"],
    image: machine("DCZC02-26"),
  },
  {
    category: "PT_IMPACT",
    label: "pv.app.jobImpact",
    headline: ["pv.app.headImpact1", "pv.app.headImpact2"],
    image: machine("DCPB968"),
  },
  {
    category: "PT_DRILL_DRIVER",
    label: "pv.app.jobDrill",
    headline: ["pv.app.headDrill1", "pv.app.headDrill2"],
    image: machine("DCPL2045"),
  },
  {
    category: "PT_SAW",
    label: "pv.app.jobSaw",
    headline: ["pv.app.headSaw1", "pv.app.headSaw2"],
    image: machine("DCMY125"),
  },
  {
    category: "PT_GRINDING",
    label: "pv.app.jobGrind",
    headline: ["pv.app.headGrind1", "pv.app.headGrind2"],
    image: machine("DCSM03-100"),
  },
  {
    category: "PT_MEASURE_LIGHT",
    label: "pv.app.jobMeasure",
    headline: ["pv.app.headMeasure1", "pv.app.headMeasure2"],
    image: machine("DDF07-100"),
  },
  {
    category: "PT_GARDEN",
    label: "pv.app.jobGarden",
    headline: ["pv.app.headGarden1", "pv.app.headGarden2"],
    image: machine("DCPR16351"),
  },
  {
    category: "WRENCHES",
    label: "pv.app.jobWrench",
    headline: ["pv.app.headWrench1", "pv.app.headWrench2"],
    image: machine("D051612B"),
  },
];

const EXTRA_IMAGES: Readonly<Record<string, string>> = {
  MEASURING_TOOLS: machine("D130109"),
};

/** Ảnh máy tách nền đại diện cho nhóm hàng; không có thì dùng ảnh sản phẩm của nhóm. */
export const categoryImage = (code: string): string | undefined =>
  APP_JOBS.find((job) => job.category === code)?.image ?? EXTRA_IMAGES[code];

export const APP_DOMAINS = [
  { code: "POWER_TOOLS", label: "pv.app.domainPower" },
  { code: "HAND_TOOLS", label: "pv.app.domainHand" },
  { code: "ACCESSORIES", label: "pv.app.domainAccessories" },
] as const satisfies readonly { code: string; label: MessageKey }[];

/** Nhóm hàng của một domain; nhóm hết sản phẩm đứng cuối. */
export const categoriesOf = (
  categories: PvStoreCategory[],
  domain: string,
): PvStoreCategory[] =>
  categories
    .filter((category) => category.domain === domain)
    .sort(
      (a, b) => Number(a.product_count === 0) - Number(b.product_count === 0),
    );

export const formatPrice = (value: number): string =>
  `${new Intl.NumberFormat("vi-VN").format(value)} ₫`;

/** "20 V", "3.4/3.6kg" → số to, đơn vị nhỏ như trong app; giá trị không bắt đầu bằng số thì để nguyên. */
export function splitSpec(value: string): [string, string] {
  const match = /^([\d.,/–-]+)\s*(\S.*)?$/u.exec(value.trim());
  return match ? [match[1], match[2] ?? ""] : [value, ""];
}

/** Số điện thoại hiển thị có dấu cách, còn liên kết `tel:` chỉ nhận chữ số. */
export const telHref = (phone: string): string =>
  `tel:${phone.replace(/[^0-9+]/g, "")}`;

/** Chỉ mở liên kết https: địa chỉ này đến từ cấu hình máy chủ. */
export const safeHttps = (url: string | null | undefined): string | null =>
  url?.trim().startsWith("https://") ? url.trim() : null;

export type AppView = "home" | "categories" | "products" | "support";

const FILTER_KEYS = [
  "keyword",
  "industry_id",
  "category_id",
  "tag_id",
  "in_stock",
  "category",
  "page",
];

/** Link lọc cũ (`/pv?keyword=…`) không có `view` vẫn phải mở thẳng danh sách. */
export function viewOf(params: URLSearchParams): AppView {
  const view = params.get("view");
  if (view === "categories" || view === "products" || view === "support")
    return view;
  return FILTER_KEYS.some((name) => params.has(name)) ? "products" : "home";
}
