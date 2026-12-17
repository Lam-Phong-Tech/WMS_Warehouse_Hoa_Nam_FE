/**
 * Mục thu gọn của form Thêm/Sửa SKU (mockup phương án C,
 * Hoa_Nam_UIUX_V2/danhmuc_danhsachSKU/them_sku_misa_phuong_an.html):
 * kẻ ngang hết bề rộng drawer, mũi tên "›" xoay khi mở, tóm tắt bên phải.
 *
 * `forceOpen`: mục đang có ô lỗi thì luôn mở để người dùng thấy lỗi.
 */
import { useState, type ReactNode } from "react";

export function SkuFormSection({
  title,
  summary,
  defaultOpen = false,
  forceOpen = false,
  children,
}: {
  title: ReactNode;
  summary?: string;
  defaultOpen?: boolean;
  forceOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <details
      className="hn-sku-form-section"
      open={open || forceOpen}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        <span className="hn-sku-form-section-arrow" aria-hidden="true">
          ›
        </span>
        <span className="hn-sku-form-section-title">{title}</span>
        {summary ? (
          <span className="hn-sku-form-section-summary">{summary}</span>
        ) : null}
      </summary>
      <div className="hn-sku-form-section-body">{children}</div>
    </details>
  );
}
