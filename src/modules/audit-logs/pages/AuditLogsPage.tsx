import "@/modules/inbound/pages/inbound-list.css";
import { toast } from "sonner";
import { useT } from "@/shared/i18n/useT";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Dayjs } from "dayjs";
import { pastDateBounds } from "@/shared/validation/date-rules";
import {
  UiPagination,
  UiSelect,
  UiTextField,
  UiIcon,
  UiVuexyDateField,
} from "@/shared/ui";
import { ApiErrorAlert } from "@/shared/components/feedback/ApiErrorAlert";
import {
  MVP_PAGE_SIZE_OPTIONS,
  resolveApiPagination,
} from "@/shared/components/mvp/mvp-pagination";
import { useFitPageToViewport } from "@/shared/hooks/useFitPageToViewport";
import { useRowSelection } from "@/shared/hooks/useRowSelection";
import { exportXlsx } from "@/shared/utils/export-xlsx";
import { dateFilterBoundary } from "@/shared/utils/date-time";
import { formatDateTime } from "@/shared/utils/format-date";
import { formatQuantity } from "@/shared/utils/format-number";
import { AuditLogsTable } from "@/modules/audit-logs/components/AuditLogsTable";
import { AuditLogDetailDrawer } from "@/modules/audit-logs/components/AuditLogDetailDrawer";
import { useAuditLogs } from "@/modules/audit-logs/hooks/use-audit-logs";
import type {
  AuditLog,
  AuditModule,
} from "@/modules/audit-logs/types/audit-logs.types";
import {
  AUDIT_ACTION_LABELS,
  AUDIT_MODULE_LABELS,
} from "@/shared/constants/business-labels";
import {
  auditActionLabel,
  auditObjectCode,
  auditObjectTypeLabel,
  auditResultLabel,
  describeAuditLog,
} from "@/modules/audit-logs/constants/audit-log-labels";
import { ActionButton } from "@/shared/components/actions";
import "./audit-logs.css";

const SEARCH_DEBOUNCE_MS = 250;

export function AuditLogsPage() {
  const t = useT();
  const pageRef = useRef<HTMLDivElement>(null);
  useFitPageToViewport(pageRef);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);
  // Tách cờ mở khỏi bản ghi đang xem: khi đóng chỉ hạ `detailOpen`, giữ nguyên
  // `selectedLog` để Dialog chạy hết hiệu ứng đóng rồi mới rỗng — bỏ bản ghi
  // ngay lúc đóng sẽ khiến modal biến mất "phựt".
  const [detailOpen, setDetailOpen] = useState(false);
  const [sortBy, setSortBy] = useState<string>();
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">();

  // Bộ lọc tra cứu: từ khóa (người thực hiện, hành động), khoảng ngày, phân hệ.
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [module, setModule] = useState<AuditModule | "">("");
  // Hai lịch độc lập cho từng mốc; giới hạn chéo ngăn "đến" trước "từ".
  // Khoảng gửi lên BE vẫn bao trọn ngày theo múi giờ tài khoản.
  const [range, setRange] = useState<[Dayjs | null, Dayjs | null] | null>(null);
  // Nhật ký là dữ liệu ĐÃ XẢY RA: chặn ngày tương lai ngay trên lịch (cùng
  // luật với bộ lọc kỳ của báo cáo).
  const maxSelectableDate = pastDateBounds().maxDate;

  // Calendar dates are in the account zone; never let the DB session infer it.
  const dateFromParam = range?.[0]
    ? dateFilterBoundary(range[0].format("YYYY-MM-DD"), false)
    : undefined;
  const dateToParam = range?.[1]
    ? dateFilterBoundary(range[1].format("YYYY-MM-DD"), true)
    : undefined;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Người dùng gõ "Cập nhật" (nhãn VI) hoặc "update" (mã) — gom mọi hành động có
  // mã hoặc nhãn (ngôn ngữ hiện tại) chứa từ khóa để BE OR-thêm vào điều kiện
  // tìm kiếm (param actions[]), nhờ vậy ô tìm kiếm khớp đúng "hành động".
  const matchedActionCodes = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    if (!keyword) return undefined;
    const codes = Object.entries(AUDIT_ACTION_LABELS)
      .filter(
        ([code, label]) =>
          code.toLowerCase().includes(keyword) ||
          String(label).toLowerCase().includes(keyword),
      )
      .map(([code]) => code);
    return codes.length ? codes : undefined;
  }, [search]);

  const { data, isLoading, isError, error, refetch } = useAuditLogs({
    page,
    limit: perPage,
    sort_by: sortBy,
    sort_order: sortOrder,
    q: search || undefined,
    actions: matchedActionCodes,
    module: module || undefined,
    date_from: dateFromParam,
    date_to: dateToParam,
  });

  const auditLogs = data?.data ?? [];
  const pagination = resolveApiPagination(data?.meta, {
    page,
    pageSize: perPage,
    rowCount: auditLogs.length,
  });

  const firstRow = auditLogs.length
    ? (pagination.current - 1) * perPage + 1
    : 0;
  const lastRow = auditLogs.length ? firstRow + auditLogs.length - 1 : 0;

  // Chọn nhiều dòng: chỉ theo dõi các dòng của TRANG hiện tại (xem
  // useRowSelection) — đổi trang/bộ lọc thì "chọn tất cả" tính lại theo trang mới.
  const selection = useRowSelection(auditLogs, (log) => log.id);
  const selectedLogs = auditLogs.filter((log) => selection.isSelected(log.id));

  const exportSelected = async () => {
    try {
      await exportXlsx(
        [
          t("audit.colTime"),
          t("audit.colAction"),
          t("audit.colModule"),
          t("audit.colObject"),
          t("audit.colObjectId"),
          t("audit.colActor"),
          t("audit.colIp"),
          t("audit.colResult"),
          t("audit.colDescription"),
        ],
        // File Excel là bản in ra cho người đọc: dùng đúng nhãn/câu chữ đang
        // hiện trên bảng, không xuất enum thô của BE.
        selectedLogs.map((log) => [
          formatDateTime(log.created_at),
          auditActionLabel(log.action),
          AUDIT_MODULE_LABELS[log.module] || log.module,
          auditObjectTypeLabel(log.object_type),
          // Cột "Mã đối tượng": số phiếu / mã hồ sơ / serial do BE tra ngược. Chỉ
          // loại đối tượng không có mã mới giữ định danh nội bộ để quản trị còn
          // tra soát được trong file.
          auditObjectCode(log) ?? log.object_id ?? "",
          log.actor?.email || log.actor?.display_name || t("audit.system"),
          log.ip_address ?? "",
          auditResultLabel(log.result),
          describeAuditLog(log),
        ]),
        `nhat-ky-he-thong-trang-${pagination.current}`,
      );
    } catch {
      toast.error(t("reportExport.failed"));
    }
  };

  const perPageOptions = MVP_PAGE_SIZE_OPTIONS.includes(
    perPage as (typeof MVP_PAGE_SIZE_OPTIONS)[number],
  )
    ? MVP_PAGE_SIZE_OPTIONS
    : [...MVP_PAGE_SIZE_OPTIONS, perPage].sort((a, b) => a - b);

  const hasFilters = Boolean(searchInput || module || range?.[0] || range?.[1]);
  const clearFilters = () => {
    setSearchInput("");
    setSearch("");
    setModule("");
    setRange(null);
    setPage(1);
    selection.clear();
  };

  return (
    <div
      ref={pageRef}
      className="audit-logs-page hn-mvp-source-screen hn-inbound-list hn-audit-settings"
    >
      <header className="hn-inbound-header">
        <div>
          <h1>{t("audit.pageTitle")}</h1>
        </div>
        <div className="hn-inbound-header-actions hn-audit-export">
          {selection.selectedCount > 0 ? (
            <>
              <span>
                {t("audit.selected", { count: selection.selectedCount })}
              </span>
              <button
                type="button"
                className="hn-inbound-clear-filters"
                onClick={selection.clear}
              >
                {t("audit.clearSelection")}
              </button>
            </>
          ) : null}
          <ActionButton
            kind="exportExcel"
            className="hn-inbound-create"
            disabled={!selection.selectedCount}
            title={t("audit.exportHint")}
            onClick={exportSelected}
          >
            {t("audit.exportExcel", { count: selection.selectedCount })}
          </ActionButton>
        </div>
      </header>
      <section
        className="hn-inbound-search-panel"
        role="search"
        aria-label={t("audit.pageTitle")}
      >
        <div className="hn-inbound-filters">
          <div className="hn-inbound-filter hn-inbound-search">
            <div className="hn-inbound-search-field">
              <UiIcon name="search" />
              <UiTextField
                id="audit-log-search"
                fullWidth
                value={searchInput}
                placeholder={t("audit.searchPlaceholder")}
                slotProps={{
                  htmlInput: {
                    "aria-label": t("audit.searchAria"),
                    title: t("audit.searchHint"),
                  },
                }}
                onChange={(event) => setSearchInput(event.target.value)}
              />
              {searchInput ? (
                <button
                  type="button"
                  className="hn-inbound-search-clear"
                  aria-label={t("shared.table.clearSearch")}
                  onClick={() => setSearchInput("")}
                >
                  <UiIcon name="cross-small" size="sm" />
                </button>
              ) : null}
            </div>
          </div>
          <div
            className="hn-inbound-filter hn-audit-filter-range"
            role="group"
            aria-label={t("audit.rangeAria")}
          >
            <UiVuexyDateField
              field="from"
              aria-label={t("shared.datePicker.fromDate")}
              placeholder={t("shared.datePicker.fromDate")}
              value={range?.[0] ?? null}
              maxDate={range?.[1] ?? maxSelectableDate}
              onChange={(next) => {
                setRange((current) => [next, current?.[1] ?? null]);
                setPage(1);
              }}
            />
            <UiVuexyDateField
              field="to"
              aria-label={t("shared.datePicker.toDate")}
              placeholder={t("shared.datePicker.toDate")}
              value={range?.[1] ?? null}
              minDate={range?.[0] ?? undefined}
              maxDate={maxSelectableDate}
              onChange={(next) => {
                setRange((current) => [current?.[0] ?? null, next]);
                setPage(1);
              }}
            />
          </div>
          <div className="hn-inbound-filter">
            <UiSelect
              id="audit-log-module"
              fullWidth
              menuClassName="hn-inbound-menu"
              value={module}
              aria-label={t("audit.moduleFilterAria")}
              filterLabel={t("audit.colModule")}
              placeholder={t("shared.table.filterAll")}
              onChange={(value) => {
                setModule(value as AuditModule | "");
                setPage(1);
              }}
              options={Object.entries(AUDIT_MODULE_LABELS).map(
                ([value, label]) => ({ value, label }),
              )}
            />
          </div>
          {hasFilters ? (
            <button
              type="button"
              className="hn-inbound-clear-filters"
              onClick={clearFilters}
            >
              {t("audit.filterReset")}
            </button>
          ) : null}
        </div>
      </section>
      <section
        className="hn-inbound-list-card"
        aria-label={t("audit.pageTitle")}
      >
        {isError ? (
          <div className="hn-inbound-error">
            <ApiErrorAlert
              error={error}
              title={t("audit.loadError")}
              onRetry={refetch}
            />
          </div>
        ) : null}
        <AuditLogsTable
          data={auditLogs}
          loading={isLoading}
          error={isError ? error : null}
          page={pagination.current}
          perPage={perPage}
          selection={selection}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSortChange={(field, order) => {
            setSortBy(field);
            setSortOrder(order);
            setPage(1);
          }}
          onView={(log) => {
            setSelectedLog(log);
            setDetailOpen(true);
          }}
        />
        <footer className="hn-inbound-pagination">
          <div className="hn-inbound-page-info">
            <span aria-live="polite">
              {t("inventory.rangeLabel", {
                from: firstRow,
                to: lastRow,
                total: formatQuantity(pagination.total),
              })}
            </span>
            <UiSelect
              kind="page-size"
              id="audit-log-page-size"
              menuClassName="hn-inbound-menu"
              value={perPage}
              aria-label={t("audit.pageSizeAria")}
              minWidth={110}
              onChange={(value) => {
                setPerPage(Number(value));
                setPage(1);
              }}
              options={perPageOptions.map((size) => ({
                value: size,
                label: t("shared.table.perPage", { size }),
              }))}
            />
          </div>
          <div className="hn-inbound-pagination-controls">
            <UiPagination
              page={pagination.current}
              pageSize={perPage}
              total={pagination.total}
              onPageChange={setPage}
              showTotal={false}
            />
          </div>
        </footer>
      </section>
      <AuditLogDetailDrawer
        open={detailOpen}
        auditLog={selectedLog}
        onClose={() => setDetailOpen(false)}
      />
    </div>
  );
}
