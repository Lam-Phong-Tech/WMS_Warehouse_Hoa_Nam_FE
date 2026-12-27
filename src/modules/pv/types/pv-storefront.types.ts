/**
 * Dữ liệu `/api/v1/public/*` — đúng nhóm API mà Zalo mini app App PV đang gọi.
 * Trang xem trước đọc cùng nguồn này nên giá và danh mục khớp với app của khách.
 */
export interface PvStoreRef {
  code: string;
  name: string;
}

export interface PvStoreImage {
  url: string;
  alt_text: string | null;
  is_primary: boolean;
}

export interface PvStoreProduct {
  id: string;
  slug: string;
  name: string;
  short_description: string | null;
  description: string | null;
  primary_code: string;
  unit: string | null;
  domain: string | null;
  brand: PvStoreRef | null;
  category: PvStoreRef | null;
  power_source: PvStoreRef | null;
  features: PvStoreRef[];
  images: PvStoreImage[];
  is_featured: boolean;
  availability: "IN_STOCK" | "PREORDER";
  /** Giá App PV đã công bố; `null` là chưa có giá, app ghi "Liên hệ báo giá". */
  price: number | null;
  /** Chỉ có ở chi tiết. */
  specifications?: { code: string; label: string; value: string | null }[];
}

export interface PvStoreCategory {
  code: string;
  name: string;
  domain: string | null;
  product_count: number;
}

export interface PvStoreHours {
  open: string | null;
  close: string | null;
}

export interface PvStoreConfig {
  contact?: {
    hotline?: string | null;
    zalo_oa_url?: string | null;
    email?: string | null;
  };
  support_hours?: {
    weekday?: PvStoreHours;
    saturday?: PvStoreHours;
    note?: string | null;
  };
}
