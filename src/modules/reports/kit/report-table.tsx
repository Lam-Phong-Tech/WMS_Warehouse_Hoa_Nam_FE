import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { UiPagination } from "@/shared/ui/components/UiPagination";
import { UiSelect } from "@/shared/ui/components/UiSelect";
import { DownloadOutlined } from "@/shared/components/icons";
import { RowActionButton } from "@/shared/components/actions";
import { rowActivationProps } from "@/shared/components/data-display/row-activation";
import { TABLE_PAGE_SIZE_OPTIONS } from "@/shared/constants/table-pagination";
import {
  hasAnyWmsPermission,
  WMS_ACTION_PERMISSIONS,
} from "@/shared/constants/wms-permissions";
import { getApiErrorMessage } from "@/shared/api/api-error";
import { useAuthStore } from "@/shared/store/auth.store";
import { useT } from "@/shared/i18n/useT";
import { formatQuantity } from "@/shared/utils/format-number";
import { exportLocalReport } from "@/modules/reports/components/report-export-workbook";
import { heatLevel } from "./report-scale";
import { Meter } from "./report-charts";
import { Card } from "./report-kit";
import { percent } from "./report-values";
import { usePaged, type Paging } from "./use-paged";

export type Column<T> = {
  key: string;
  label: string;
  /** Phần trăm bề rộng bảng; cộng với cột mở chi tiết phải đủ 100. */
  width: number;
  align?: "left" | "right" | "center";
  cell: (row: T, index: number) => ReactNode;
  /** Giá trị thô khi tải bảng; bỏ trống thì cột không có trong tệp tải. */
  raw?: (row: T, index: number) => string | number;
  /** Ô dòng tổng. */
  total?: ReactNode;
};

export type ReportTableProps<T> = {
  /** Tên bảng cho trình đọc màn hình. */
  name: string;
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T, index: number) => string;
  /** Bề rộng tối thiểu trước khi cuộn ngang (px). */
  minWidth?: number;
  size?: "dense" | "large";
  onOpen?: (row: T) => void;
  openLabel?: (row: T) => string;
  /** Bề rộng cột mở chi tiết (phần trăm). */
  openWidth?: number;
  /** Chữ khi không có dòng nào. */
  empty?: ReactNode;
  /** Số thứ tự của dòng đầu, dùng khi bảng đã cắt trang. */
  offset?: number;
};

export function ReportTable<T>({
  name,
  columns,
  rows,
  rowKey,
  minWidth = 640,
  size = "dense",
  onOpen,
  openLabel,
  openWidth = 5,
  empty,
  offset = 0,
}: ReportTableProps<T>) {
  const t = useT();
  const hasTotal =
    rows.length > 0 && columns.some((column) => column.total !== undefined);
  if (rows.length === 0)
    return (
      <p className="hn-rk-none" role="status">
        {empty ?? t("rpt.kit.noneInPeriod")}
      </p>
    );
  return (
    <div className="hn-rk-scroll" tabIndex={0} role="region" aria-label={name}>
      <table className="hn-rk-table" data-size={size} style={{ minWidth }}>
        <caption>{name}</caption>
        <colgroup>
          {columns.map((column) => (
            <col key={column.key} style={{ width: `${column.width}%` }} />
          ))}
          {onOpen ? <col style={{ width: `${openWidth}%` }} /> : null}
        </colgroup>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} scope="col" data-align={column.align}>
                {column.label}
              </th>
            ))}
            {onOpen ? (
              <th
                scope="col"
                data-align="center"
                aria-label={t("rpt.kit.openDetail")}
              />
            ) : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr
              key={rowKey(row, index)}
              {...(onOpen ? rowActivationProps(() => onOpen(row)) : {})}
            >
              {columns.map((column) => (
                <td key={column.key} data-align={column.align}>
                  {column.cell(row, offset + index)}
                </td>
              ))}
              {onOpen ? (
                <td data-align="center">
                  <RowActionButton
                    kind="view"
                    aria-label={openLabel?.(row) ?? t("rpt.kit.openDetail")}
                    onClick={() => onOpen(row)}
                  />
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
        {hasTotal ? (
          <tfoot>
            <tr>
              {columns.map((column) => (
                <td key={column.key} data-align={column.align}>
                  {column.total}
                </td>
              ))}
              {onOpen ? <td /> : null}
            </tr>
          </tfoot>
        ) : null}
      </table>
    </div>
  );
}

export function Pager({ paging, unit }: { paging: Paging; unit: string }) {
  const t = useT();
  if (paging.total === 0) return null;
  return (
    <div className="hn-rk-pager">
      <div className="hn-rk-pager__info">
        <span>
          {t("rpt.kit.showing", {
            from: formatQuantity(paging.offset + 1),
            to: formatQuantity(
              Math.min(paging.offset + paging.pageSize, paging.total),
            ),
            total: formatQuantity(paging.total),
            unit,
          })}
        </span>
        <UiSelect
          kind="page-size"
          value={paging.pageSize}
          aria-label={t("shared.table.rowsPerPageAria")}
          onChange={(value) => paging.setPageSize(Number(value))}
          options={TABLE_PAGE_SIZE_OPTIONS.map((size) => ({
            value: size,
            label: t("shared.table.perPage", { size }),
          }))}
        />
      </div>
      <UiPagination
        page={paging.page}
        pageSize={paging.pageSize}
        total={paging.total}
        showTotal={false}
        onPageChange={paging.setPage}
      />
    </div>
  );
}

/** Danh sách có cắt trang trong một khung bảng riêng. */
export function PagedTable<T>({
  paging,
  unit,
  ...table
}: Omit<ReportTableProps<T>, "rows" | "offset"> & {
  paging: ReturnType<typeof usePaged<T>>;
  /** Danh từ đếm trong câu "Hiển thị 1–10 trong 12 phiếu". */
  unit: string;
}) {
  return (
    <div className="hn-rk-tablebox">
      <ReportTable {...table} rows={paging.rows} offset={paging.offset} />
      <Pager paging={paging} unit={unit} />
    </div>
  );
}

/** Thẻ chứa bảng tổng hợp, có nút tải đúng bảng đó ra Excel. */
export function TableCard<T>({
  title,
  sub,
  tools,
  fileStem,
  grow,
  basis,
  pageUnit,
  ...table
}: Omit<ReportTableProps<T>, "name" | "offset"> & {
  title: string;
  sub?: ReactNode;
  tools?: ReactNode;
  /** Tên tệp khi tải bảng, không gồm phần mở rộng. */
  fileStem: string;
  grow?: number;
  basis?: number;
  /** Có thì cắt trang khi bảng dài hơn 10 dòng. */
  pageUnit?: string;
}) {
  const paging = usePaged(table.rows, `${table.rows.length}`);
  const paged = pageUnit !== undefined && table.rows.length > 10;
  return (
    <Card
      title={title}
      sub={sub}
      flush
      grow={grow}
      basis={basis}
      tools={
        <>
          {tools}
          <DownloadTable
            title={title}
            fileStem={fileStem}
            columns={table.columns}
            rows={table.rows}
          />
        </>
      }
    >
      <ReportTable
        {...table}
        name={title}
        rows={paged ? paging.rows : table.rows}
        offset={paged ? paging.offset : 0}
      />
      {paged ? <Pager paging={paging} unit={pageUnit} /> : null}
    </Card>
  );
}

function DownloadTable<T>({
  title,
  fileStem,
  columns,
  rows,
}: {
  title: string;
  fileStem: string;
  columns: Column<T>[];
  rows: T[];
}) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const allowed = useAuthStore((state) =>
    hasAnyWmsPermission(
      state.permissionCodes,
      WMS_ACTION_PERMISSIONS.EXPORT_REPORT,
      state.isSuperAdmin,
    ),
  );
  const shown = columns.filter((column) => column.raw !== undefined);
  const download = async () => {
    setBusy(true);
    try {
      await exportLocalReport(
        shown.map((column) => column.label),
        rows.map((row, index) =>
          shown.map((column) => column.raw?.(row, index) ?? ""),
        ),
        {
          filename: `${fileStem}.xlsx`,
          sectionIds: ["detail"],
          scope: "all",
          format: "xlsx",
        },
      );
    } catch (error) {
      toast.error(getApiErrorMessage(error, t("rpt.kit.downloadFailed")));
    } finally {
      setBusy(false);
    }
  };
  return (
    <button
      type="button"
      className="hn-rk-textbtn"
      disabled={!allowed || busy || rows.length === 0}
      title={allowed ? undefined : t("reports.filters.exportTooltip")}
      aria-label={t("rpt.kit.downloadTableNamed", { name: title })}
      onClick={() => void download()}
    >
      <DownloadOutlined />
      {t("rpt.kit.downloadTable")}
    </button>
  );
}

/** Tỷ trọng: thanh và phần trăm một chữ số thập phân. */
export function Share({ value, total }: { value: number; total: number }) {
  return (
    <div className="hn-rk-share">
      <Meter value={value} total={total} />
      <b>{percent(value, total)}</b>
    </div>
  );
}

/** Ô số tô đậm theo độ lớn. */
export function HeatCell({
  value,
  steps,
}: {
  value: number;
  steps: readonly [number, number];
}) {
  const level = heatLevel(value, steps);
  if (level === 0)
    return <span data-tone="muted">{formatQuantity(value)}</span>;
  return (
    <span className="hn-rk-heat" data-level={level}>
      {formatQuantity(value)}
    </span>
  );
}
