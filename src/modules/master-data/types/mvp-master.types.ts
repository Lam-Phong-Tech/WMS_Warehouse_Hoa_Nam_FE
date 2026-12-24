import type { RecipientType } from "@/shared/constants/recipient-types";

export type MasterStatus = "ACTIVE" | "INACTIVE";
export type SkuType = "PRODUCT" | "COMPONENT";
/** Bộ lọc MISA ở Danh sách SKU. DIFF = đã liên kết nhưng lệch dữ liệu. */
export type SkuMisaFilter =
  "LINKED" | "PENDING" | "FAILED" | "DIFF" | "MISSING" | "NONE";

export interface MasterListParams {
  keyword?: string;
  status?: MasterStatus | "";
  sku_type?: SkuType | "";
  /** MST-01 toolbar "Hãng" — gửi kèm GET /products để lọc theo Brand. */
  brand_id?: string;
  /** Trạng thái liên kết MISA trên bất kỳ kết nối nào (GET /products?misa_state=). */
  misa_state?: SkuMisaFilter | "";
  /** Exclude every SKU already assigned an App PV profile, before pagination. */
  without_pv_profile?: 0 | 1;
  /** REQ-001 màn Nơi nhận — lọc GET /agencies theo loại nơi nhận. */
  recipient_type?: RecipientType | "";
  page?: number;
  per_page?: number;
}

/** Master dùng để hiển thị tên thay cho *_id và để đổ vào select ở MST-02. */
export interface CatalogRefRecord {
  id: string;
  code: string;
  name: string;
  /** Chỉ có ở dòng sản phẩm (model): hãng sở hữu; null = dùng chung mọi hãng. */
  brandId?: string | null;
}

export interface ProductCatalogRefs {
  brands: CatalogRefRecord[];
  categories: CatalogRefRecord[];
  models: CatalogRefRecord[];
  /** ERD bảng 16: skus.power_source_id -> power_sources.id. */
  powerSources: CatalogRefRecord[];
  /** ERD bảng 16: skus.package_variant_id -> package_variants.id. */
  packageVariants: CatalogRefRecord[];
  /** Tên các đơn vị tính đang dùng; vắng khi BE chưa có danh mục `/units`. */
  units?: string[];
  /** Cùng danh mục `/units` kèm id, cho mục "Đơn vị chuyển đổi". */
  unitRefs?: CatalogRefRecord[];
}

export interface MasterPageResult<T> {
  data: T[];
  meta: Record<string, unknown>;
}

export interface SkuRecord {
  sku_id: string;
  id?: string;
  sku_code: string;
  code?: string;
  sku_name: string;
  name?: string;
  sku_type: SkuType;
  unit?: string | null;
  is_serial_tracked: boolean;
  brand_id?: string | null;
  category_id?: string | null;
  model_id?: string | null;
  power_source_id?: string | null;
  package_variant_id?: string | null;
  power_or_voltage?: string | null;
  package_variant?: string | null;
  /** Master "version" của SKU (REQ-SRS-029) — KHÁC với `version` optimistic lock. */
  version_code?: string | null;
  status: MasterStatus;
  published_to_app?: boolean;
  /** App PV publish precondition; zero means no profile, separate from SKU version. */
  pv_profile_version?: number;
  /** ERD bảng 16 skus.version — dùng cho If-Match. */
  version: number;
  /** GĐ1 Dashboard "tồn dưới/vượt định mức" — theo SKU, toàn hệ thống (không
   * theo kho). null/undefined = chưa đặt định mức, không tính cảnh báo. */
  min_stock?: number | null;
  max_stock?: number | null;
  /**
   * Ảnh đại diện của mã hàng (ảnh chính trong hồ sơ App PV). BE gắn thêm ở
   * ProductController::index/show chứ không phải cột của bảng `sku`; mã chưa có
   * hồ sơ/ảnh thì để trống.
   */
  image_url?: string | null;
}

export interface SkuPayload {
  code: string;
  name: string;
  sku_type: SkuType;
  unit?: string | null;
  /** Gửi thẳng id master canonical (ERD bảng 16); "" nghĩa là gỡ liên kết. */
  brand_id?: string | null;
  category_id?: string | null;
  model_id?: string | null;
  power_source_id?: string | null;
  package_variant_id?: string | null;
  version_code?: string | null;
  is_serial_tracked: boolean;
  status: MasterStatus;
  published_to_app?: boolean;
  min_stock?: number | null;
  max_stock?: number | null;
  /** Định mức riêng của các kho vừa sửa; cả hai null = theo mức chung. */
  stock_levels?: {
    warehouse_id: string;
    min_stock: number | null;
    max_stock: number | null;
  }[];
  /** Tạo từ VTHH MISA ("Lấy từ MISA"): BE liên kết LINKED ngay khi tạo. */
  misa?: { connection: string; amis_id: string } | null;
  /** Hồ sơ kế toán MISA (GĐ3), lưu cùng transaction với SKU. */
  accounting?: SkuAccountingInput;
}

/** Hồ sơ kế toán MISA của SKU: ghi đè toàn bộ, trường null = để trống. */
export interface SkuAccountingInput {
  /** Có thì BE so với version hiện tại, sai trả 412. */
  version?: number | null;
  /** 0 Hàng hóa, 1 Thành phẩm, 2 Dịch vụ, 3 Nguyên vật liệu. */
  inventory_item_type: number;
  item_category_ids: string[];
  guaranty_period: string | null;
  description: string | null;
  purchase_description: string | null;
  sale_description: string | null;
  default_warehouse_id: string | null;
  inventory_account: string | null;
  sale_account: string | null;
  discount_account: string | null;
  sale_off_account: string | null;
  return_account: string | null;
  cogs_account: string | null;
  purchase_discount_rate: number | null;
  fixed_unit_price: number | null;
  purchase_last_unit_price: number | null;
  sale_price1: number | null;
  sale_price2: number | null;
  sale_price3: number | null;
  /** 0, 5, 8, 10 hoặc -1 (KCT). */
  tax_rate: number | null;
  import_tax_rate: number | null;
  export_tax_rate: number | null;
  /** Loại hàng hóa đặc trưng: 1 số lô/hạn dùng, 2 mã quy cách (serial); null = Không có. */
  specific_item_type?: number | null;
  /** Mã nhóm HHDV chịu thuế TTĐB (config amis.special_tax_groups); null = Không chịu. */
  special_tax_group?: string | null;
  /** 0 Không CK, 1 % chiết khấu, 2 Số tiền, 3 Số tiền CK/1 đơn vị SL. */
  discount_type?: number | null;
  /** Mục "Chiết khấu bán hàng"; không gửi khóa thì BE giữ nguyên. */
  discount_tiers?: SkuDiscountTier[];
  /** Mục "Đơn vị chuyển đổi"; không gửi khóa thì BE giữ nguyên. */
  unit_conversions?: SkuUnitConversionInput[];
}

export interface SkuDiscountTier {
  qty_from: number;
  /** null = "trở lên" (chỉ bậc cuối). */
  qty_to: number | null;
  value: number;
}

export interface SkuUnitConversionInput {
  unit_id: string;
  rate: number;
  operator: "MUL" | "DIV";
  sale_price1: number | null;
}

export interface AgencyRecord {
  agency_id: string;
  agency_code: string;
  agency_name: string;
  /**
   * REQ-001: bắt buộc khi tạo mới (BE BaM1RecipientController validate),
   * nhưng bản ghi cũ trước khi bổ sung cột có thể chưa có → nullable khi đọc.
   */
  recipient_type?: RecipientType | null;
  market?: string | null;
  region?: string | null;
  contact_name?: string | null;
  phone?: string | null;
  address?: string | null;
  status: MasterStatus;
  /** ERD bảng 9 agencies.version — optimistic locking qua If-Match. */
  version?: number | null;
}

export interface AgencyPayload {
  agency_code: string;
  agency_name: string;
  /** REQ-001: BE yêu cầu required khi POST; FE validate trước khi submit. */
  recipient_type?: RecipientType;
  market?: string | null;
  region?: string | null;
  contact_name?: string | null;
  phone?: string | null;
  address?: string | null;
  status: MasterStatus;
}

export interface DefectRecord {
  defect_id: string;
  defect_code: string;
  defect_name: string;
  description?: string | null;
  status: MasterStatus;
  /** ERD bảng 15 defect_catalog.version — optimistic locking qua If-Match. */
  version?: number | null;
}

export interface DefectPayload {
  defect_code: string;
  defect_name: string;
  description?: string | null;
  status: MasterStatus;
}
