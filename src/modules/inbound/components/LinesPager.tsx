import type { ReactNode } from "react";
import { UiSelect } from "@/shared/ui";
import { useT } from "@/shared/i18n/useT";

/** Phân trang của bảng dòng hàng, như bảng Hàng tiền của MISA. */
export function LinesPager({
  summary,
  page,
  pageCount,
  pageSize,
  pageSizes = [20, 50, 100],
  onPage,
  onPageSize,
}: {
  summary: ReactNode;
  page: number;
  pageCount: number;
  pageSize: number;
  pageSizes?: number[];
  onPage: (page: number) => void;
  onPageSize: (size: number) => void;
}) {
  const t = useT();
  const button = (
    label: string,
    text: string,
    target: number,
    disabled: boolean,
  ) => (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={() => onPage(target)}
    >
      {text}
    </button>
  );
  return (
    <div className="hn-inbound-lines__pager">
      <span>{summary}</span>
      <span className="hn-inbound-lines__pager-nav">
        <span className="hn-inbound-lines__page-size">
          <UiSelect
            kind="page-size"
            aria-label="Số dòng mỗi trang"
            value={pageSize}
            onChange={(value) => {
              onPageSize(Number(value));
              onPage(1);
            }}
            options={pageSizes.map((size) => ({
              value: size,
              label: t("shared.table.perPage", { size }),
            }))}
          />
        </span>
        {button("Trang đầu", "|‹", 1, page <= 1)}
        {button("Trang trước", "‹", page - 1, page <= 1)}
        <b className="hn-inbound-lines__page" aria-current="page">
          {page}
        </b>
        {button("Trang sau", "›", page + 1, page >= pageCount)}
        {button("Trang cuối", "›|", pageCount, page >= pageCount)}
      </span>
    </div>
  );
}
