/** Ô xem trước trong hộp Chọn mẫu in: tờ A4 cho bản in và PDF, bảng tính cho Excel. */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { UiIcon, UiIconButton } from "@/shared/ui";
import { useCopy } from "@/shared/i18n/useCopy";
import { PrintSheetView } from "./PrintSheetView";
import { buildExcelGrid } from "./print-excel";
import type { PrintSheet } from "./print-sheet";

/** Bề ngang giấy A4 tính ra px. */
const PAPER_WIDTH = (210 * 96) / 25.4;
const EXCEL_MIN_ZOOM = 0.72;

export function PrintPreview({
  sheets,
  filename,
  excel,
}: {
  sheets: PrintSheet[];
  /** Tên file sẽ tải; in ra giấy thì không có. */
  filename: string | null;
  excel: boolean;
}) {
  const copy = useCopy();
  const [index, setIndex] = useState(0);
  const [width, setWidth] = useState(PAPER_WIDTH);
  const view = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = view.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const sheet = sheets[index];
  const move = (to: number) => {
    setIndex(to);
    view.current?.scrollTo?.(0, 0);
  };
  return (
    <section className="si-preview" aria-label={copy("Xem trước", "Preview")}>
      <div className="si-preview__bar">
        <span>{copy("Xem trước", "Preview")}</span>
        {sheets.length > 1 ? (
          <span className="si-preview__pager">
            <UiIconButton
              size="small"
              aria-label={copy("Chứng từ trước", "Previous voucher")}
              disabled={index === 0}
              onClick={() => move(index - 1)}
            >
              <UiIcon name="angle-small-left" />
            </UiIconButton>
            {index + 1} / {sheets.length}
            <UiIconButton
              size="small"
              aria-label={copy("Chứng từ sau", "Next voucher")}
              disabled={index === sheets.length - 1}
              onClick={() => move(index + 1)}
            >
              <UiIcon name="angle-small-right" />
            </UiIconButton>
          </span>
        ) : null}
        <b>{filename ?? copy("Khổ A4", "A4 paper")}</b>
      </div>
      <div className="si-preview__view" ref={view} tabIndex={0}>
        {excel ? (
          <ExcelPreview sheet={sheet} width={width} />
        ) : (
          <div
            className="si-preview__paper"
            style={{ zoom: Math.min(1, width / PAPER_WIDTH) }}
          >
            <PrintSheetView sheet={sheet} />
          </div>
        )}
      </div>
    </section>
  );
}

function ExcelPreview({ sheet, width }: { sheet: PrintSheet; width: number }) {
  const table = useRef<HTMLTableElement>(null);
  // Thu nhỏ cho đủ cột tới Thành tiền; khung quá hẹp thì dừng ở cỡ còn đọc được và cuộn ngang.
  useLayoutEffect(() => {
    const element = table.current;
    if (!element) return;
    element.style.zoom = "1";
    const natural = element.offsetWidth;
    if (natural > width)
      element.style.zoom = String(
        Math.max(EXCEL_MIN_ZOOM, (width - 3) / natural),
      );
  }, [sheet, width]);
  const grid = buildExcelGrid(sheet);
  const covered = new Set<string>();
  grid.forEach((row, rowIndex) =>
    row.forEach((cell) => {
      for (let down = 0; down < (cell.rowSpan ?? 1); down++)
        for (let right = 0; right < (cell.colSpan ?? 1); right++)
          if (down || right)
            covered.add(`${rowIndex + down}:${cell.column + right}`);
    }),
  );
  const columns = Array.from({ length: sheet.columns.length }, (_, i) => i + 1);
  return (
    <table className="si-preview__grid" ref={table}>
      <thead>
        <tr>
          <th />
          {columns.map((column) => (
            <th
              key={column}
              className={sheet.columns[column - 1].name ? "is-name" : undefined}
            >
              {String.fromCharCode(64 + column)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {grid.map((row, rowIndex) => (
          <tr key={rowIndex}>
            <th>{rowIndex + 1}</th>
            {columns.map((column) => {
              if (covered.has(`${rowIndex}:${column}`)) return null;
              const cell = row.find((item) => item.column === column);
              return (
                <td
                  key={column}
                  colSpan={cell?.colSpan}
                  rowSpan={cell?.rowSpan}
                  className={cell?.boxed ? "is-boxed" : undefined}
                  style={{
                    textAlign: cell?.align,
                    fontWeight: cell?.bold ? 700 : undefined,
                    background: cell?.fill ? "#f2f2f2" : undefined,
                    fontStyle: cell?.italic ? "italic" : undefined,
                    fontSize: cell?.size,
                    verticalAlign: (cell?.rowSpan ?? 1) > 2 ? "top" : undefined,
                    whiteSpace:
                      cell?.value === undefined ? undefined : "nowrap",
                  }}
                >
                  {cell?.text}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
