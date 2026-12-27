/** Dữ liệu form sửa sản phẩm App PV và phép đổi sang payload của BE. */
import type {
  PvAdminProfile,
  PvAdminProfilePayload,
  PvImage,
} from "@/modules/pv/types/pv.types";

export interface PvProductForm {
  display_name: string;
  description: string;
  industry_ids: string[];
  tag_ids: string[];
  images: PvImage[];
  /** Chỉ chữ số; "" là chưa công bố giá, khách thấy "Liên hệ". */
  app_price: string;
  published: boolean;
}

/** Giá chỉ gồm chữ số, bỏ số 0 đầu, tối đa 12 chữ số như cột của BE. */
export const priceDigits = (text: string) =>
  text
    .replace(/\D/g, "")
    .replace(/^0+(?=\d)/, "")
    .slice(0, 12);

export const priceText = (value: number | null | undefined) =>
  value === null || value === undefined ? "" : String(Math.round(value));

export const toForm = (profile: PvAdminProfile): PvProductForm => ({
  display_name: profile.display_name || profile.sku_name,
  description: profile.description ?? "",
  industry_ids: profile.industry_ids,
  tag_ids: profile.tag_ids,
  images: profile.images ?? [],
  app_price: priceText(profile.app_price),
  published: profile.published,
});

/**
 * `sort_order` không có ô nhập nhưng BE ghi cả object: phải gửi lại giá trị cũ, nếu
 * không mỗi lần sửa sẽ xáo thứ tự hiển thị trên App PV.
 */
export const toPayload = (
  form: PvProductForm,
  profile: PvAdminProfile,
): PvAdminProfilePayload => ({
  display_name: form.display_name.trim(),
  description: form.description.trim() || null,
  sort_order: profile.sort_order ?? 0,
  industry_ids: form.industry_ids,
  tag_ids: form.tag_ids,
  images: form.images,
  app_price: form.app_price === "" ? null : Number(form.app_price),
});

/** Phần thông tin (không kể công tắc hiển thị) có khác bản gốc không. */
export const detailsChanged = (form: PvProductForm, base: PvProductForm) =>
  JSON.stringify({ ...form, published: base.published }) !==
  JSON.stringify(base);
