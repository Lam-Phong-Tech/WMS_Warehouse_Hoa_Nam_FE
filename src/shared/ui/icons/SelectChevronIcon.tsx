import { forwardRef, type CSSProperties } from "react";
import "./select-chevron.css";

type SelectChevronIconProps = {
  className?: string;
  style?: CSSProperties;
  /** MUI truyền thêm hai prop này cho IconComponent; không đưa xuống DOM. */
  ownerState?: unknown;
  fontSize?: unknown;
};

/**
 * Mũi tên của mọi ô chọn (Select / Autocomplete) theo HTML mẫu
 * them_sku_misa_phuong_an.html (`.cs-ar`): ô vuông 22px nền nhạt, mũi tên vẽ
 * bằng hai cạnh viền, xoay 225° khi mở danh sách. Vẽ hoàn toàn bằng CSS nên
 * không có glyph font nào bên trong.
 */
export const SelectChevronIcon = forwardRef<
  HTMLSpanElement,
  SelectChevronIconProps
>(function SelectChevronIcon(
  { className, ownerState: _ownerState, fontSize: _fontSize, ...rest },
  ref,
) {
  return (
    <span
      ref={ref}
      aria-hidden="true"
      {...rest}
      className={
        className ? `hn-select-chevron ${className}` : "hn-select-chevron"
      }
    />
  );
});
