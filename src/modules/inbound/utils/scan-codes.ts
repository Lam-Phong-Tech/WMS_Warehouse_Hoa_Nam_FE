/** Số lô NSX: cùng bộ ký tự/trần độ dài với BE (scanPayload lot_no). */
export const LOT_NO_MAX = 100;
const LOT_NO_PATTERN = /^[A-Z0-9][A-Z0-9._:/-]*$/;
export function isValidLotNo(value: string): boolean {
  return value.length <= LOT_NO_MAX && LOT_NO_PATTERN.test(value);
}

/** Mã thùng trên tem NCC: cùng luật với BE (ASCII in được, không có dấu |). */
export const CARTON_CODE_MAX = 100;
export function isValidCartonCode(value: string): boolean {
  return (
    value.length <= CARTON_CODE_MAX &&
    /^[\x20-\x7b\x7d\x7e]+$/.test(value) &&
    !parseBoxCode(value)
  );
}

/**
 * Mã HỘP linh kiện scan-driven: BOX-<SKU>-<seq>, ví dụ BOX-HN-COMP-BASE-003-0001
 *   -> sku_code = HN-COMP-BASE-003, box_seq = 0001
 * Mã hộp tự mang SKU linh kiện nên FE nhận diện được ngay tại client để mở ô
 * nhập số lượng, còn việc tạo SKU/dòng/đăng ký hộp do backend làm authoritative
 * (khớp BoxCodeParser phía BE). SKU code có thể chứa '-' và kết thúc bằng chữ
 * số: regex greedy giữ đúng đuôi '-<digits>' cuối làm box_seq.
 */
export function parseBoxCode(
  code: string,
): { boxCode: string; skuCode: string; boxSeq: string } | null {
  const normalized = code.trim().toUpperCase();
  const matched = /^BOX-(.+)-(\d+)$/.exec(normalized);
  if (!matched) return null;
  const skuCode = matched[1].trim();
  if (skuCode === "") return null;
  return { boxCode: normalized, skuCode, boxSeq: matched[2] };
}
