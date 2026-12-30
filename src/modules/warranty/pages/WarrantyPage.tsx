/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Box, UiIcon, UiPagination, UiSelect, UiTextField } from "@/shared/ui";
import { FilterOutlined, ToolOutlined } from "@/shared/components/icons";
import { useQueryClient } from "@tanstack/react-query";
import { ApiErrorAlert } from "@/shared/components/feedback/ApiErrorAlert";
import { CameraScanModal } from "@/shared/components/forms/CameraScanModal";
import {
  MVP_PAGE_SIZE_OPTIONS,
  resolveApiPagination,
} from "@/shared/components/mvp/mvp-pagination";
import { useHasPermission } from "@/shared/components/permission";
import { useMvpDefects } from "@/modules/master-data/hooks/use-mvp-master";
import {
  WARRANTY_BASELINE_STATUSES,
  WARRANTY_IDENTIFICATION_STATUS_SHORT_LABELS,
  WARRANTY_IDENTIFICATION_TYPES,
  WARRANTY_STATUS_LABELS,
} from "@/modules/warranty/constants";
import { UI_STATE, uiStateProps } from "@/shared/constants/ui-state";
import type { SortDirection } from "@/shared/components/data-display/useClientSort";
import { useFitPageToViewport } from "@/shared/hooks/useFitPageToViewport";
import { usePromotionCopy } from "@/modules/master-data/components/promotion-copy";
import { useT } from "@/shared/i18n/useT";
import {
  useWarrantyCases,
  warrantyKeys,
} from "@/modules/warranty/hooks/use-warranty";
import { ComponentIssueModal } from "@/modules/warranty/components/ComponentIssueModal";
import { WarrantyDetailModal } from "@/modules/warranty/components/WarrantyDetailModal";
import { WarrantyIntakeModal } from "@/modules/warranty/components/WarrantyIntakeModal";
import type {
  WarrantyCaseStatus,
  WarrantyIdentificationType,
} from "@/modules/warranty/types";
import { ActionButton } from "@/shared/components/actions";

import { WarrantyListTable } from "@/modules/warranty/components/WarrantyListTable";
import "@/modules/inbound/pages/inbound-list.css";
import "./warranty-list.css";
import { tStatic as tUi } from "@/shared/i18n/useT";

const SEARCH_DEBOUNCE_MS = 250;
const DETAIL_SCREENS = new Set(["WAR-03"]);
/** "newest", "oldest" hoặc "<cột>-asc", "<cột>-desc". */
type WarrantySortMode = "newest" | "oldest" | `${string}-${"asc" | "desc"}`;
/** Các kiểu sắp có trong ô "Sắp xếp theo"; cột khác sắp ở tiêu đề bảng. */
const SELECT_SORTS = ["defect", "identification"] as const;

interface ComponentIssueTarget {
  caseId: string;
  caseCode?: string;
  caseActive: boolean;
  documentId?: string | null;
}

/**
 * WAR-01 · Danh sách bảo hành — màn hub của luồng 04 · Bảo hành & linh kiện.
 * Tiếp nhận (WAR-02) và Chi tiết (WAR-03) mở trong panel bên phải;
 * Xuất linh kiện (COMP-01) mở ngay trên danh sách, không chuyển trang.
 */
export default function WarrantyPage() {
  const t = useT();
  const can = useHasPermission();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const overdueRequested = searchParams.get("overdue") === "1";

  const copy = usePromotionCopy();
  const pageRef = useRef<HTMLDivElement>(null);
  useFitPageToViewport(pageRef);
  const searchRef = useRef<HTMLInputElement>(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [status, setStatus] = useState<WarrantyCaseStatus | "">("");
  const [identification, setIdentification] = useState<
    WarrantyIdentificationType | ""
  >("");
  const [defectId, setDefectId] = useState("");
  const [sortMode, setSortMode] = useState<WarrantySortMode>("newest");
  const [overdueOnly, setOverdueOnly] = useState(overdueRequested);
  const [filtersOpen, setFiltersOpen] = useState(overdueRequested);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [intakeOpen, setIntakeOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [componentTarget, setComponentTarget] =
    useState<ComponentIssueTarget | null>(null);

  const canManage = can("warranty.manage");
  const canViewPii = can("warranty.pii.view");
  const searchPlaceholder = t(
    canViewPii
      ? "warranty.list.searchPlaceholder"
      : "warranty.list.searchPlaceholderNoPii",
  );

  const listQuery = useWarrantyCases({
    search: search || undefined,
    status: status || undefined,
    identification_status: identification || undefined,
    defect_id: defectId || undefined,
    page,
    per_page: perPage,
    sort_order: sortMode === "oldest" ? "asc" : "desc",
    overdue: overdueOnly || undefined,
  });
  const defectsQuery = useMvpDefects(
    { status: "ACTIVE", per_page: 100 },
    { all: true },
  );

  const rows = listQuery.data?.data ?? [];
  const sortKey = /^(.+)-(?:asc|desc)$/.exec(sortMode)?.[1] ?? "received";
  const pagination = resolveApiPagination(listQuery.data?.meta, {
    page,
    pageSize: perPage,
    rowCount: rows.length,
  });
  const hasFilters = Boolean(
    searchInput ||
    status ||
    identification ||
    defectId ||
    overdueOnly ||
    sortMode !== "newest",
  );
  // Sắp ở máy chủ theo ngày tiếp nhận; các cột khác sắp trong trang đang xem.
  const sortState = {
    key: sortKey,
    direction: (sortMode.endsWith("asc") || sortMode === "oldest"
      ? "asc"
      : "desc") as SortDirection,
  };
  const sortBy = (key: string, direction: SortDirection) => {
    setSortMode(
      !direction
        ? "newest"
        : key === "received"
          ? direction === "asc"
            ? "oldest"
            : "newest"
          : `${key}-${direction}`,
    );
    setPage(1);
  };
  const clearFilters = () => {
    setSearchInput("");
    setSearch("");
    setStatus("");
    setIdentification("");
    setDefectId("");
    setSortMode("newest");
    setOverdueOnly(false);
    clearOverdueLink();
    setPage(1);
    searchRef.current?.focus();
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!overdueRequested) return;
    setOverdueOnly(true);
    setFiltersOpen(true);
    setSearchInput("");
    setSearch("");
    setStatus("");
    setIdentification("");
    setDefectId("");
    setSortMode("newest");
    setPage(1);
  }, [overdueRequested, location.key]);

  const clearOverdueLink = () => {
    if (!searchParams.has("overdue")) return;
    const next = new URLSearchParams(searchParams);
    next.delete("overdue");
    setSearchParams(next, { replace: true });
  };

  // Deep-link các màn wireframe: ?screen=WAR-02 mở tiếp nhận, ?screen=WAR-03&id=...
  // mở chi tiết, ?screen=COMP-01&id=<caseId> mở xuất linh kiện. URL trở về WAR-01.
  useEffect(() => {
    const screen = searchParams.get("screen");
    if (!screen || screen === "WAR-01") return;
    if (screen === "WAR-02") {
      setIntakeOpen(true);
    } else if (DETAIL_SCREENS.has(screen)) {
      const id = searchParams.get("id");
      if (id) setDetailId(id);
    } else if (screen === "COMP-01") {
      const id = searchParams.get("id");
      if (id) {
        setComponentTarget({ caseId: id, caseActive: true, documentId: null });
      } else {
        toast.info(t("warranty.list.pickCaseFirst"));
      }
    } else {
      return;
    }
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("screen", "WAR-01");
    nextParams.delete("id");
    setSearchParams(nextParams, { replace: true });
  }, [searchParams, setSearchParams, t]);

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: warrantyKeys.all });
  };

  const perPageOptions = MVP_PAGE_SIZE_OPTIONS.includes(
    perPage as (typeof MVP_PAGE_SIZE_OPTIONS)[number],
  )
    ? MVP_PAGE_SIZE_OPTIONS
    : [...MVP_PAGE_SIZE_OPTIONS, perPage].sort((a, b) => a - b);

  return (
    <>
      <div
        ref={pageRef}
        className="warranty-page hn-inbound-list hn-warranty-list"
      >
        {!canViewPii ? (
          <Box className="footer-note" sx={{ mb: 1 }}>
            <ToolOutlined style={{ marginRight: 6 }} />
            {t("warranty.list.maskedNotice")} <b>warranty.pii.view</b>.
          </Box>
        ) : null}

        <header className="hn-inbound-header">
          <div>
            <h1>{tUi("notifications.subject.warrantyCase")}</h1>
          </div>
          <div className="hn-inbound-header-actions">
            {canManage ? (
              <ActionButton
                kind="create"
                className="hn-inbound-create"
                onClick={() => setIntakeOpen(true)}
              >
                {t("warranty.list.intake")}
              </ActionButton>
            ) : null}
          </div>
        </header>
        <section className="hn-inbound-search-panel" role="search">
          <form
            className="hn-inbound-filters"
            onSubmit={(event) => event.preventDefault()}
          >
            <div className="hn-inbound-filter hn-inbound-search">
              <div className="hn-inbound-search-field">
                <UiIcon name="search" />
                <UiTextField
                  value={searchInput}
                  placeholder={searchPlaceholder}
                  fullWidth
                  autoFocus
                  slotProps={{
                    htmlInput: {
                      "aria-label": t("warranty.list.searchAria"),
                      maxLength: 200,
                      // Gợi ý dài bị cắt ở màn hẹp: giữ đủ chữ khi trỏ chuột vào.
                      title: searchPlaceholder,
                    },
                    input: { inputRef: searchRef },
                  }}
                  onChange={(event) => setSearchInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter") return;
                    event.preventDefault();
                    setSearch(searchInput.trim());
                    setPage(1);
                  }}
                />
                {searchInput ? (
                  <button
                    type="button"
                    className="hn-inbound-search-clear"
                    aria-label={copy("Xóa từ khóa", "Clear search")}
                    onClick={() => {
                      setSearchInput("");
                      searchRef.current?.focus();
                    }}
                  >
                    <UiIcon name="cross-small" size="sm" />
                  </button>
                ) : null}
              </div>
            </div>
            <div className="hn-inbound-filter">
              <UiSelect
                id="hn-war-status"
                fullWidth
                menuClassName="hn-inbound-menu"
                value={status}
                aria-label={t("warranty.list.statusFilterAria")}
                filterLabel={t("warranty.list.colStatus")}
                placeholder={t("shared.table.filterAll")}
                options={WARRANTY_BASELINE_STATUSES.map((value) => ({
                  value,
                  label: WARRANTY_STATUS_LABELS[value],
                }))}
                onChange={(value) => {
                  setStatus(value as WarrantyCaseStatus | "");
                  setPage(1);
                }}
              />
            </div>
            <div className="hn-inbound-filter">
              <UiSelect
                id="hn-war-identification"
                fullWidth
                menuClassName="hn-inbound-menu"
                value={identification}
                aria-label={t("warranty.list.identificationFilterAria")}
                filterLabel={t("warranty.list.colIdentification")}
                placeholder={t("shared.table.filterAll")}
                // UAT TC_FUNC_02: nhãn ô lọc lấy từ ĐÚNG registry mà nhãn trong
                // bảng đang dùng, không gõ lại ở messages.ts.
                options={WARRANTY_IDENTIFICATION_TYPES.map((value) => ({
                  value,
                  label: WARRANTY_IDENTIFICATION_STATUS_SHORT_LABELS[value],
                }))}
                onChange={(value) => {
                  setIdentification(value as WarrantyIdentificationType | "");
                  setPage(1);
                }}
              />
            </div>
            <button
              type="button"
              className="hn-inbound-more-filters"
              aria-expanded={filtersOpen}
              aria-controls="hn-war-extra-filters"
              onClick={() => setFiltersOpen((current) => !current)}
            >
              <FilterOutlined aria-hidden="true" />
              {t("inbound.list.filterButton")}
            </button>
            {hasFilters ? (
              <button
                type="button"
                className="hn-inbound-clear-filters"
                onClick={clearFilters}
              >
                {t("inbound.list.clearFilters")}
              </button>
            ) : null}
          </form>
          <div
            id="hn-war-extra-filters"
            className="hn-inbound-extra-filters"
            hidden={!filtersOpen}
          >
            <UiSelect
              id="hn-war-defect"
              menuClassName="hn-inbound-menu"
              value={defectId}
              aria-label={t("warranty.list.defectFilterAria")}
              filterLabel={t("warranty.list.colDefect")}
              placeholder={t("shared.table.filterAll")}
              options={[...(defectsQuery.data?.data ?? [])]
                // BE trả danh mục theo created_at; xếp theo mã cho khớp thứ tự
                // người dùng tra.
                .sort((a, b) =>
                  String(a.defect_code ?? "").localeCompare(
                    String(b.defect_code ?? ""),
                    "vi",
                  ),
                )
                .map((defect) => ({
                  value: String(
                    defect.defect_id ?? (defect as { id?: unknown }).id ?? "",
                  ).trim(),
                  label: `${defect.defect_code} · ${defect.defect_name}`,
                }))
                .filter((option) => option.value !== "")}
              onChange={(value) => {
                setDefectId(value);
                setPage(1);
              }}
            />
            <UiSelect
              id="hn-war-sort"
              menuClassName="hn-inbound-menu"
              value={
                sortKey === "received" ||
                SELECT_SORTS.some((key) => key === sortKey)
                  ? sortMode
                  : "newest"
              }
              aria-label={t("warranty.list.sortAria")}
              filterLabel={t("warranty.list.sortLabel")}
              options={[
                { value: "newest", label: t("warranty.list.sortNewest") },
                { value: "oldest", label: t("warranty.list.sortOldest") },
                ...SELECT_SORTS.flatMap((key) =>
                  (["asc", "desc"] as const).map((direction) => ({
                    value: `${key}-${direction}`,
                    label: `${t(
                      key === "defect"
                        ? "warranty.list.colDefect"
                        : "warranty.list.colIdentification",
                    )} ${direction === "asc" ? "A → Z" : "Z → A"}`,
                  })),
                ),
              ]}
              onChange={(value) => {
                setSortMode(value as WarrantySortMode);
                setPage(1);
              }}
            />
            <UiSelect
              id="hn-war-overdue"
              menuClassName="hn-inbound-menu"
              value={overdueOnly ? "1" : ""}
              aria-label={t("warranty.list.overdueFilterAria")}
              filterLabel={copy("Hồ sơ", "Cases")}
              placeholder={t("shared.table.filterAll")}
              options={[{ value: "1", label: copy("Quá hạn", "Overdue") }]}
              onChange={(value) => {
                setOverdueOnly(value === "1");
                setPage(1);
                clearOverdueLink();
              }}
            />
          </div>
        </section>
        <section
          className="hn-inbound-list-card"
          aria-label={tUi("updatedUi.text_158cb245bd0c")}
        >
          {listQuery.isError ? (
            <div
              className="hn-inbound-error"
              {...uiStateProps(UI_STATE.ERROR, "ui-state-error-table")}
            >
              <ApiErrorAlert
                error={listQuery.error}
                title={t("warranty.list.loadError")}
                onRetry={() => listQuery.refetch()}
              />
            </div>
          ) : null}
          <div
            className="hn-inbound-table-region"
            aria-busy={listQuery.isFetching}
          >
            {listQuery.isLoading ? (
              <div
                className="hn-inbound-loading"
                role="status"
                {...uiStateProps(UI_STATE.LOADING, "ui-state-loading-table")}
              >
                {t("shared.states.loadingData")}
              </div>
            ) : null}
            <WarrantyListTable
              rows={rows}
              offset={(pagination.current - 1) * perPage}
              sortState={sortState}
              onSort={sortBy}
              canViewPii={canViewPii}
              onOpen={setDetailId}
            />
            {!rows.length && !listQuery.isLoading && !listQuery.isError ? (
              <div
                className="hn-inbound-empty"
                role="status"
                {...uiStateProps(UI_STATE.EMPTY, "ui-state-empty-table")}
              >
                <UiIcon name="document" size="lg" />
                <strong>
                  {hasFilters
                    ? t("warranty.list.empty")
                    : copy(
                        "Chưa có hồ sơ bảo hành nào",
                        "There are no warranty cases yet",
                      )}
                </strong>
                {hasFilters ? (
                  <ActionButton kind="reset" onClick={clearFilters}>
                    {t("inbound.list.clearFilters")}
                  </ActionButton>
                ) : null}
              </div>
            ) : null}
          </div>
          <footer className="hn-inbound-pagination">
            <div className="hn-inbound-page-info">
              <span aria-live="polite">
                {`${tUi("putaway.queue.showing")} ${
                  rows.length ? (pagination.current - 1) * perPage + 1 : 0
                } – ${
                  rows.length
                    ? (pagination.current - 1) * perPage + rows.length
                    : 0
                } / ${pagination.total.toLocaleString("vi-VN")} ${tUi("reports.warrantyReport.tableUnit")}`}
              </span>
              <UiSelect
                kind="page-size"
                menuClassName="hn-inbound-menu"
                value={perPage}
                aria-label={t("warranty.list.pageSizeAria")}
                options={perPageOptions.map((size) => ({
                  value: size,
                  label: t("shared.table.perPage", { size }),
                }))}
                onChange={(value) => {
                  setPerPage(Number(value));
                  setPage(1);
                }}
              />
            </div>
            <div className="hn-inbound-pagination-controls">
              <UiPagination
                page={pagination.current}
                pageSize={perPage}
                total={pagination.total}
                showTotal={false}
                onPageChange={(nextPage) => setPage(nextPage)}
              />
            </div>
          </footer>
        </section>
        {intakeOpen ? (
          <WarrantyIntakeModal
            open
            onClose={() => setIntakeOpen(false)}
            onCreated={(created) => {
              setIntakeOpen(false);
              refreshAll();
              setDetailId(created.id);
            }}
            onBatchCreated={() => {
              setIntakeOpen(false);
              refreshAll();
            }}
          />
        ) : null}

        {detailId ? (
          <WarrantyDetailModal
            caseId={detailId}
            onClose={() => setDetailId(null)}
            onOpenComponentIssue={(target) => setComponentTarget(target)}
          />
        ) : null}

        <CameraScanModal
          open={cameraOpen}
          title={t("warranty.list.scanTitle")}
          onDetected={(code) => {
            setSearchInput(code.trim());
            setSearch(code.trim());
            setPage(1);
            setCameraOpen(false);
          }}
          onClose={() => setCameraOpen(false)}
        />

        {componentTarget ? (
          <ComponentIssueModal
            caseId={componentTarget.caseId}
            caseCode={componentTarget.caseCode}
            caseActive={componentTarget.caseActive}
            documentId={componentTarget.documentId}
            onClose={() => setComponentTarget(null)}
            onChanged={refreshAll}
          />
        ) : null}
      </div>
    </>
  );
}
