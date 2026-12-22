import { localizedValue as localizedUiValue } from "@/shared/i18n/localized-value";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ROUTES } from "@/shared/constants/routes";
import type { Dayjs } from "dayjs";
import {
  Menu,
  MenuItem,
  UiIcon,
  UiPagination,
  UiAlert,
  UiSelect,
  UiTextField,
  UiVuexyDateField,
} from "@/shared/ui";
import { businessToday } from "@/shared/utils/date-time";
import { ActionButton } from "@/shared/components/actions";
import { ApiErrorAlert } from "@/shared/components/feedback/ApiErrorAlert";
import { ColumnMenuTh } from "@/shared/components/data-display/ColumnMenuTh";
import {
  pinnedCellProps,
  usePinnedColumns,
  usePinnedOffsets,
} from "@/shared/components/data-display/usePinnedColumns";
import { rowActivationProps } from "@/shared/components/data-display/row-activation";
import { BarChartOutlined, FilterOutlined } from "@/shared/components/icons";
import { useClientSort } from "@/shared/components/data-display/useClientSort";
import { MVP_PAGE_SIZE_OPTIONS } from "@/shared/components/mvp/mvp-pagination";
import {
  hasAnyWmsPermission,
  WMS_PERMISSION_CATALOG as P,
} from "@/shared/constants/wms-permissions";
import {
  INBOUND_STATUS_LABELS,
  SKU_TYPE_LABELS,
  businessLabel,
} from "@/shared/constants/business-labels";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { UI_STATE, uiStateProps } from "@/shared/constants/ui-state";
import { useOverlayBackDismiss } from "@/shared/hooks/useOverlayBackDismiss";
import { useAuthStore } from "@/shared/store/auth.store";
import { useT } from "@/shared/i18n/useT";
import { InboundDraftModal } from "@/modules/inbound/components/InboundDraftModal";
import { InboundOverview } from "@/modules/inbound/components/InboundOverview";
import { useInboundDocuments } from "@/modules/inbound/hooks/use-inbound";
import { useInboundMisaSummary } from "@/modules/inbound/hooks/use-inbound-misa";
import { InboundScanModal } from "@/modules/inbound/pages/MvpInboundScreens";
import type { InboundDocument } from "@/modules/inbound/types";
import { formatQuantity } from "@/shared/utils/format-number";
import { formatDate, formatDateTime } from "@/shared/utils/format-date";
import "./inbound-list.css";
import { tStatic as tUi } from "@/shared/i18n/useT";

const getSTATUS_OPTIONS = localizedUiValue(() =>
  Object.entries(INBOUND_STATUS_LABELS).map(([value, label]) => ({
    value,
    label: value === "SCANNING" ? tUi("updatedUi.text_0be7d9b1d01d") : label,
  })),
);
const SORT_ACCESSORS = {
  code: (row: InboundDocument) => row.code,
  supplier: (row: InboundDocument) =>
    row.supplier?.displayName ?? row.supplier?.name ?? "",
  scanned: (row: InboundDocument) => row.scanned,
  status: (row: InboundDocument) => row.status,
  createdAt: (row: InboundDocument) => row.createdAt ?? "",
  postingDate: (row: InboundDocument) => row.postingDate || row.createdAt || "",
  totalAmount: (row: InboundDocument) => row.totalAmount ?? -1,
};

/** Khoảng chừa dưới đáy trang (bằng lề trong của vùng nội dung). */
const FIT_BOTTOM_GAP = 16;
/** Màn thấp/hẹp hơn mức này thì để trang cuộn tự nhiên như cũ. */
const FIT_MIN_VIEWPORT = { width: 768, height: 600 };
/** Bảng luôn giữ ít nhất chừng này chiều cao khi vừa màn hình. */
const FIT_MIN_HEIGHT = 420;

/**
 * Cho trang danh sách vừa đúng phần màn hình còn lại của vùng nội dung (quy tắc
 * "Danh sách vừa một màn hình" trong docs/ui/sku-list-filter-table-style.md):
 * tiêu đề, bộ lọc, đầu bảng, dòng tổng và phân trang luôn thấy; chỉ thân bảng cuộn.
 * Đo vị trí thật trong `main` nên tự đúng khi có banner phía trên; chỉ ghi style DOM.
 */
function useFitPageToViewport(ref: React.RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const page = ref.current;
    const main = page?.closest("main");
    if (!page || !main) return;
    const fit = () => {
      if (
        window.innerWidth < FIT_MIN_VIEWPORT.width ||
        window.innerHeight < FIT_MIN_VIEWPORT.height
      ) {
        page.style.height = "";
        page.classList.remove("is-fit-viewport");
        return;
      }
      const offset =
        page.getBoundingClientRect().top -
        main.getBoundingClientRect().top +
        main.scrollTop;
      const height = Math.max(
        FIT_MIN_HEIGHT,
        main.clientHeight - offset - FIT_BOTTOM_GAP,
      );
      page.style.height = `${height}px`;
      page.classList.add("is-fit-viewport");
    };
    fit();
    window.addEventListener("resize", fit);
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit);
    observer?.observe(main);
    return () => {
      window.removeEventListener("resize", fit);
      observer?.disconnect();
      page.style.height = "";
    };
  }, [ref]);
}

/** Thứ tự gốc các cột (trừ cột Chức năng luôn ghim phải). */
const INBOUND_COLUMN_KEYS = [
  "index",
  "postingDate",
  "code",
  "supplier",
  "memo",
  "totalAmount",
  "deliverer",
  "purchaseType",
  "misa",
  "productType",
  "scanned",
] as const;
// Tổng tiền và MISA chỉ có với người có quyền giá; MISA thêm điều kiện kho đã bật gửi.
const INBOUND_COLUMN_KEYS_NO_MISA = INBOUND_COLUMN_KEYS.filter(
  (key) => key !== "misa",
);
const INBOUND_COLUMN_KEYS_NO_AMOUNT = INBOUND_COLUMN_KEYS_NO_MISA.filter(
  (key) => key !== "totalAmount",
);
const MISA_LIST_LABEL_KEY = {
  DRAFT: "inbound.misa.list.draft",
  SENT: "inbound.misa.list.sent",
  CREATED: "inbound.misa.list.created",
  DIFF: "inbound.misa.list.diff",
  ERROR: "inbound.misa.list.error",
  IMPORT: "inbound.misa.list.notSent",
  REMOVED: "inbound.misa.list.removed",
} as const;
const MISA_FILTER_STATES = [
  "DRAFT",
  "SENT",
  "CREATED",
  "DIFF",
  "ERROR",
] as const;
/** Mặc định ghim #, Ngày hạch toán, Số chứng từ (người dùng bỏ ghim được). */
const INBOUND_DEFAULT_PINNED = ["index", "postingDate", "code"] as const;

const PURCHASE_TYPE_LABEL: Record<string, string> = {
  DOMESTIC: "Mua trong nước",
  IMPORT: "Nhập khẩu",
  OTHER: "Nhập khác",
};
const moneyFormat = new Intl.NumberFormat("vi-VN");

function displayValue(value?: string) {
  return !value || value === "-" ? EMPTY_TEXT : value;
}
function useInboundPermission(code: string) {
  const permissionCodes = useAuthStore((state) => state.permissionCodes);
  const isSuperAdmin = useAuthStore((state) => state.isSuperAdmin);
  return hasAnyWmsPermission(permissionCodes, [code], isSuperAdmin);
}
function InboundListScreen() {
  const t = useT();
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<string | undefined>();
  const [pendingInfo, setPendingInfo] = useState<boolean | undefined>();
  const [misaState, setMisaState] = useState<string | undefined>();
  const [createdFrom, setCreatedFrom] = useState<Dayjs | null>(null);
  const [createdTo, setCreatedTo] = useState<Dayjs | null>(null);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sortOrder, setSortOrder] = useState<"desc" | "asc">("desc");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [draftOpen, setDraftOpen] = useState(false);
  const draftBusyRef = useRef(false);
  const [draftDocumentId, setDraftDocumentId] = useState<string | null>(null);
  const [scanDocumentId, setScanDocumentId] = useState<string | null>(null);
  const canCreate = useInboundPermission(P.INBOUND_CREATE);
  const canScan = useInboundPermission(P.INBOUND_SCAN);
  const canReverse = useInboundPermission(P.REVERSAL_POST);
  const canPrice = useInboundPermission("inbound.price.manage");
  const misaSummary = useInboundMisaSummary();
  const misaErrorCount = canPrice ? (misaSummary.data?.errorCount ?? 0) : 0;
  const query = useInboundDocuments({
    search: search || undefined,
    status,
    fromDate: createdFrom?.format("YYYY-MM-DD"),
    toDate: createdTo?.format("YYYY-MM-DD"),
    page,
    per_page: perPage,
    pendingProductInfo: pendingInfo,
    sortOrder,
    ...(misaState ? { misaState } : {}),
  });
  const rows = query.data?.data ?? [];
  const meta = query.data?.meta;
  const total = Number(meta?.total ?? rows.length);
  const currentPage = Number(meta?.current_page ?? page);
  const { sortedRows, sortState, setSort } = useClientSort(
    rows,
    SORT_ACCESSORS,
  );
  // Cột "Tổng tiền" chỉ hiện khi BE xác nhận người xem có quyền giá (inbound.price.manage).
  const showAmount = rows.some((row) => row.priceVisible);
  // Kho đã bật gửi MISA, hoặc còn phiếu từng gửi (kết nối vừa tắt).
  const showMisa =
    showAmount &&
    (Boolean(misaSummary.data?.warehouseIds.length) ||
      rows.some((row) => Boolean(row.misaState)));
  const showMisaFilter =
    canPrice && (showMisa || Boolean(misaSummary.data?.warehouseIds.length));
  const pins = usePinnedColumns(
    "hn.inbound.list.pinnedColumns",
    showMisa
      ? INBOUND_COLUMN_KEYS
      : showAmount
        ? INBOUND_COLUMN_KEYS_NO_MISA
        : INBOUND_COLUMN_KEYS_NO_AMOUNT,
    INBOUND_DEFAULT_PINNED,
  );
  const tableRef = useRef<HTMLTableElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  useFitPageToViewport(pageRef);
  const navigate = useNavigate();
  const [rowMenu, setRowMenu] = useState<{
    anchor: HTMLElement;
    row: InboundDocument;
  } | null>(null);
  usePinnedOffsets(tableRef, pins.pinned);
  const loading = query.isLoading;
  const hasFilters = Boolean(
    searchInput ||
    status ||
    pendingInfo !== undefined ||
    misaState ||
    createdFrom ||
    createdTo ||
    sortOrder !== "desc",
  );

  useEffect(() => {
    const requestedScreen = searchParams.get("screen");
    if (requestedScreen !== "IN-02" && requestedScreen !== "IN-03") return;
    const id = searchParams.get("id");
    if (requestedScreen === "IN-02") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- State follows a changed external input or route.
      setDraftDocumentId(id);
      setDraftOpen(true);
    } else if (id) setScanDocumentId(id);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("screen", "IN-01");
    nextParams.delete("id");
    setSearchParams(nextParams, { replace: true });
  }, [searchParams, setSearchParams]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const closeDraftModal = () => {
    setDraftOpen(false);
    setDraftDocumentId(null);
  };
  const handleSaved = (documentId: string) => {
    closeDraftModal();
    setScanDocumentId(documentId);
  };
  useOverlayBackDismiss(
    draftOpen || scanDocumentId !== null,
    () => {
      setDraftOpen(false);
      setDraftDocumentId(null);
      setScanDocumentId(null);
    },
    "IN-01-overlay",
    () => !draftBusyRef.current,
  );
  const editDocument = (id: string | null) => {
    setScanDocumentId(null);
    setDraftDocumentId(id);
    setDraftOpen(true);
  };
  const openDocument = (id: string) => {
    setScanDocumentId(id);
  };
  const resetFilters = () => {
    setSearchInput("");
    setSearch("");
    setStatus(undefined);
    setPendingInfo(undefined);
    setMisaState(undefined);
    setCreatedFrom(null);
    setCreatedTo(null);
    setSortOrder("desc");
    setPage(1);
  };
  const applyFilters = () => {
    setSearch(searchInput.trim());
    setPage(1);
    if (search === searchInput.trim() && page === 1) void query.refetch();
  };
  const statusBadge = (row: InboundDocument) => (
    <div className="hn-inbound-status-stack">
      <span
        className={`hn-inbound-status hn-inbound-status--${row.status.toLowerCase()}`}
      >
        <i />
        {row.status === "SCANNING"
          ? tUi("updatedUi.text_0be7d9b1d01d")
          : businessLabel(
              INBOUND_STATUS_LABELS,
              row.status,
              t("inbound.list.statusUnknown"),
            )}
      </span>
      {row.pendingProductInfo ? (
        <span className="hn-inbound-pending">
          {row.pendingProductInfoCount > 0
            ? t("inbound.list.pendingInfoBadgeCount", {
                count: row.pendingProductInfoCount,
              })
            : t("inbound.list.pendingInfoBadge")}
        </span>
      ) : null}
    </div>
  );
  const progress = (row: InboundDocument) => (
    <>
      {row.skuCount == null ? "" : `${formatQuantity(row.skuCount)} SKU · `}
      {formatQuantity(row.scanned)}
      {" " + tUi("updatedUi.text_11589f1a7b52")}
    </>
  );
  const productTypeText = (row: InboundDocument) =>
    (row.productTypes ?? [])
      .map((type) => businessLabel(SKU_TYPE_LABELS, type, type))
      .join(" · ");
  // Chức năng theo mockup: "Xem" + "▾" mở menu. Chỉ liệt kê việc đã làm được trên FE.
  const rowMenuItems = (row: InboundDocument) =>
    [
      { key: "view", label: "Xem", run: () => openDocument(row.id) },
      // Nháp chưa gửi MISA: chưa quét được, phải mở form bấm "Lưu & quét hàng".
      canScan &&
      !row.misaDraft &&
      (row.status === "DRAFT" || row.status === "SCANNING")
        ? {
            key: "scan",
            label: "Tiếp tục quét hàng",
            run: () => openDocument(row.id),
          }
        : null,
      canCreate && row.status === "DRAFT"
        ? { key: "edit", label: "Sửa", run: () => editDocument(row.id) }
        : null,
      row.misaState === "ERROR"
        ? {
            key: "misa-resend",
            label: t("inbound.misa.list.resend"),
            run: () => openDocument(row.id),
          }
        : null,
      canReverse && row.status === "POSTED"
        ? {
            key: "reverse",
            label: "Đảo phiếu",
            run: () => navigate(`${ROUTES.REVERSE}?screen=REV-01`),
          }
        : null,
    ].filter((item): item is { key: string; label: string; run: () => void } =>
      Boolean(item),
    );
  const rowActions = (row: InboundDocument) => (
    <div className="hn-inbound-row-view" onClick={(e) => e.stopPropagation()}>
      <button type="button" onClick={() => openDocument(row.id)}>
        Xem
      </button>
      <button
        type="button"
        className="hn-inbound-row-more"
        aria-label={`Chức năng khác · ${displayValue(row.code)}`}
        title="Chức năng khác"
        aria-haspopup="menu"
        aria-expanded={rowMenu?.row.id === row.id}
        onClick={(event) => setRowMenu({ anchor: event.currentTarget, row })}
      >
        <UiIcon name="angle-small-down" aria-hidden="true" />
      </button>
    </div>
  );
  // Cột bảng: định nghĩa một lần để menu tiêu đề sắp xếp/ghim và dời cột ghim sang trái
  // theo thứ tự ghim. Cột Chức năng cuối bảng luôn ghim phải (không có menu).
  const columns: Array<{
    key: string;
    label: string;
    thClass: string;
    tdClass?: string;
    sortable?: boolean;
    cellTitle?: (row: InboundDocument) => string | undefined;
    cell: (row: InboundDocument, index: number) => ReactNode;
  }> = [
    {
      key: "index",
      label: "#",
      thClass: "hn-inbound-col-index",
      tdClass: "hn-inbound-index",
      cell: (_row, index) => (currentPage - 1) * perPage + index + 1,
    },
    {
      key: "postingDate",
      label: "Ngày hạch toán",
      thClass: "hn-inbound-col-posting-date",
      tdClass: "hn-inbound-posting-cell",
      sortable: true,
      cellTitle: (row) =>
        `${t("inbound.list.colCreated")}: ${formatDateTime(row.createdAt)} · ${t("reverse.detail.fieldCreatedBy")}: ${displayValue(row.createdBy)}`,
      cell: (row) => (
        <>
          <time dateTime={row.postingDate || row.createdAt || undefined}>
            {row.postingDate
              ? formatDate(row.postingDate)
              : formatDate(row.createdAt)}
          </time>
          <span className="hn-inbound-posting-by">
            {displayValue(row.createdBy)}
          </span>
        </>
      ),
    },
    {
      key: "code",
      label: t("inbound.list.colDocumentNo"),
      thClass: "hn-inbound-col-code",
      tdClass: "hn-inbound-code",
      sortable: true,
      cell: (row) => (
        <>
          <button
            type="button"
            onClick={() => openDocument(row.id)}
            title={displayValue(row.code)}
          >
            {displayValue(row.code)}
          </button>
          <div className="hn-inbound-code-status">{statusBadge(row)}</div>
        </>
      ),
    },
    {
      key: "supplier",
      label: t("inbound.list.colSupplier"),
      thClass: "hn-inbound-col-supplier",
      tdClass: "hn-inbound-supplier",
      sortable: true,
      cell: (row) => (
        <>
          <span
            className="hn-inbound-supplier-name"
            title={displayValue(
              row.supplier?.displayName || row.supplier?.name,
            )}
          >
            {displayValue(row.supplier?.displayName || row.supplier?.name)}
          </span>
          <span className="hn-inbound-compact">{progress(row)}</span>
        </>
      ),
    },
    {
      key: "memo",
      label: "Diễn giải",
      thClass: "hn-inbound-desktop hn-inbound-col-memo",
      tdClass: "hn-inbound-desktop hn-inbound-memo-cell",
      cell: (row) => (
        <span title={row.journalMemo || undefined}>
          {displayValue(row.journalMemo)}
        </span>
      ),
    },
    ...(showAmount
      ? [
          {
            key: "totalAmount",
            label: "Tổng tiền",
            thClass: "hn-inbound-desktop hn-inbound-col-amount",
            tdClass: "hn-inbound-desktop hn-inbound-amount-cell",
            sortable: true,
            cell: (row: InboundDocument) =>
              row.totalAmount === null || row.totalAmount === undefined
                ? EMPTY_TEXT
                : moneyFormat.format(row.totalAmount),
          },
        ]
      : []),
    {
      key: "deliverer",
      label: "Người giao",
      thClass: "hn-inbound-desktop hn-inbound-col-deliverer",
      tdClass: "hn-inbound-desktop",
      cell: (row) => displayValue(row.delivererName),
    },
    {
      key: "purchaseType",
      label: "Loại nhập",
      thClass: "hn-inbound-desktop hn-inbound-col-purchase-type",
      tdClass: "hn-inbound-desktop",
      cell: (row) =>
        row.purchaseType ? PURCHASE_TYPE_LABEL[row.purchaseType] : EMPTY_TEXT,
    },
    ...(showMisa
      ? [
          {
            key: "misa",
            label: "MISA",
            thClass: "hn-inbound-desktop hn-inbound-col-misa",
            tdClass: "hn-inbound-desktop",
            cell: (row: InboundDocument) =>
              row.misaState ? (
                <span
                  className={`hn-inbound-misa-state hn-inbound-misa-state--${row.misaState.toLowerCase()}`}
                >
                  {t(MISA_LIST_LABEL_KEY[row.misaState])}
                </span>
              ) : (
                EMPTY_TEXT
              ),
          },
        ]
      : []),
    {
      key: "productType",
      label: t("inbound.list.colProductType"),
      thClass: "hn-inbound-col-product-type",
      tdClass: "hn-inbound-product-type-cell",
      cell: (row) => (
        <span
          className="hn-inbound-product-type"
          data-testid="inbound-product-type"
        >
          {productTypeText(row) || EMPTY_TEXT}
        </span>
      ),
    },
    {
      key: "scanned",
      label: tUi("updatedUi.text_5306083bc2fb"),
      thClass: "hn-inbound-desktop hn-inbound-col-progress",
      tdClass: "hn-inbound-desktop hn-inbound-progress-cell",
      sortable: true,
      cell: (row) => (
        <div className="hn-inbound-progress-stack">
          <span>{progress(row)}</span>
        </div>
      ),
    },
  ];
  const orderedColumns = pins.order
    .map((key) => columns.find((column) => column.key === key))
    .filter((column): column is (typeof columns)[number] => Boolean(column));
  // Dòng tổng: chỉ tổng tiền của các phiếu đang hiển thị (trang hiện tại).
  const pageAmountTotal = sortedRows.reduce(
    (sum, row) => sum + (row.priceVisible ? Number(row.totalAmount ?? 0) : 0),
    0,
  );
  const first = rows.length ? (currentPage - 1) * perPage + 1 : 0;
  const last = rows.length ? Math.min(total, first + rows.length - 1) : 0;

  return (
    <div
      ref={pageRef}
      className="inbound-page hn-mvp-source-screen hn-inbound-list"
      data-screen="IN-01"
    >
      <header className="hn-inbound-header">
        <div>
          <h1>{tUi("updatedUi.text_6e410870eb7f")}</h1>
        </div>
        <div className="hn-inbound-header-actions">
          <button
            type="button"
            className="hn-inbound-overview-toggle"
            aria-label={tUi("updatedUi.text_c4cea6eb5467")}
            title={tUi("updatedUi.text_c4cea6eb5467")}
            aria-expanded={overviewOpen}
            aria-controls="hn-inbound-overview-content"
            onClick={() => setOverviewOpen((current) => !current)}
          >
            <BarChartOutlined aria-hidden="true" />
          </button>
          {canCreate ? (
            <ActionButton
              kind="create"
              icon={<UiIcon name="plus" />}
              className="hn-inbound-create"
              onClick={() => editDocument(null)}
            >
              {t("inbound.list.create")}
            </ActionButton>
          ) : null}
        </div>
      </header>
      <div id="hn-inbound-overview-content" hidden={!overviewOpen}>
        {overviewOpen ? <InboundOverview /> : null}
      </div>
      <section
        className="hn-inbound-search-panel"
        aria-label={t("inbound.list.filterAria")}
      >
        <form
          className="hn-inbound-filters"
          onSubmit={(event) => {
            event.preventDefault();
            applyFilters();
          }}
        >
          <div className="hn-inbound-filter hn-inbound-search">
            <div className="hn-inbound-search-field">
              <UiIcon name="search" />
              <UiTextField
                id="hn-inbound-search"
                value={searchInput}
                placeholder={t("inbound.list.searchPlaceholder")}
                fullWidth
                slotProps={{
                  htmlInput: { "aria-label": t("inbound.list.searchAria") },
                }}
                onChange={(event) => setSearchInput(event.target.value)}
              />
              {searchInput ? (
                <button
                  type="button"
                  className="hn-inbound-search-clear"
                  aria-label={tUi("updatedUi.text_431466c48cf0")}
                  onClick={() => setSearchInput("")}
                >
                  <UiIcon name="cross-small" size="sm" />
                </button>
              ) : null}
            </div>
          </div>
          <div className="hn-inbound-filter">
            <UiSelect
              id="hn-inbound-status-filter"
              fullWidth
              value={status ?? ""}
              aria-label={t("inbound.list.statusFilterAria")}
              filterLabel={tUi("dashboard.composition.colStatus")}
              placeholder={t("shared.table.filterAll")}
              menuClassName="hn-inbound-menu"
              options={getSTATUS_OPTIONS()}
              onChange={(value) => {
                setStatus(value || undefined);
                setPage(1);
              }}
            />
          </div>
          <div className="hn-inbound-filter">
            <UiSelect
              id="hn-inbound-info-filter"
              fullWidth
              value={pendingInfo === undefined ? "" : pendingInfo ? "1" : "0"}
              aria-label={t("inbound.list.infoFilterAria")}
              filterLabel={tUi("inbound.detail.colInfo")}
              placeholder={t("shared.table.filterAll")}
              menuClassName="hn-inbound-menu"
              options={[
                { value: "1", label: t("inbound.list.infoFilterPending") },
                { value: "0", label: t("inbound.list.infoFilterComplete") },
              ]}
              onChange={(value) => {
                setPendingInfo(value === "" ? undefined : value === "1");
                setPage(1);
              }}
            />
          </div>
          {showMisaFilter ? (
            <div className="hn-inbound-filter hn-inbound-filter-misa">
              <UiSelect
                id="hn-inbound-misa-filter"
                fullWidth
                value={misaState ?? ""}
                aria-label={t("inbound.misa.list.filter")}
                filterLabel={t("inbound.misa.list.filter")}
                placeholder={t("shared.table.filterAll")}
                menuClassName="hn-inbound-menu"
                options={MISA_FILTER_STATES.map((value) => ({
                  value,
                  label: t(MISA_LIST_LABEL_KEY[value]),
                }))}
                onChange={(value) => {
                  setMisaState(value || undefined);
                  setPage(1);
                }}
              />
            </div>
          ) : null}
          <button
            type="button"
            className="hn-inbound-more-filters"
            aria-expanded={filtersOpen}
            aria-controls="hn-inbound-extra-filters"
            onClick={() => setFiltersOpen((current) => !current)}
          >
            <FilterOutlined aria-hidden="true" />
            {t("inbound.list.filterButton")}
          </button>
          {hasFilters ? (
            <button
              type="button"
              className="hn-inbound-clear-filters"
              onClick={resetFilters}
            >
              {t("inbound.list.clearFilters")}
            </button>
          ) : null}
        </form>
        <div
          id="hn-inbound-extra-filters"
          className="hn-inbound-extra-filters"
          hidden={!filtersOpen}
        >
          <UiSelect
            value={sortOrder}
            aria-label={t("inbound.list.sortAria")}
            filterLabel={t("shared.table.sortLabel")}
            menuClassName="hn-inbound-menu"
            options={[
              { value: "desc", label: tUi("updatedUi.text_83ddf4187c12") },
              { value: "asc", label: t("inbound.list.sortOldest") },
            ]}
            onChange={(value) => {
              setSortOrder(value === "asc" ? "asc" : "desc");
              setPage(1);
            }}
          />
          <div className="hn-inbound-date-filter">
            <UiVuexyDateField
              id="hn-inbound-created-from"
              field="inbound-created-from"
              filterLabel={t("inbound.list.dateFrom")}
              aria-label={t("inbound.list.dateFromAria")}
              value={createdFrom}
              maxDate={createdTo ?? businessToday()}
              onChange={(next) => {
                setCreatedFrom(next);
                if (next && createdTo && next.isAfter(createdTo, "day"))
                  setCreatedTo(next);
                setPage(1);
              }}
            />
          </div>
          <div className="hn-inbound-date-filter">
            <UiVuexyDateField
              id="hn-inbound-created-to"
              field="inbound-created-to"
              filterLabel={t("inbound.list.dateTo")}
              aria-label={t("inbound.list.dateToAria")}
              value={createdTo}
              minDate={createdFrom}
              maxDate={businessToday()}
              onChange={(next) => {
                setCreatedTo(next);
                if (next && createdFrom && next.isBefore(createdFrom, "day"))
                  setCreatedFrom(next);
                setPage(1);
              }}
            />
          </div>
        </div>
      </section>
      {misaErrorCount > 0 ? (
        <div className="hn-inbound-misa-errors">
          <UiAlert
            tone="error"
            title={t("inbound.misa.list.errorTitle", { count: misaErrorCount })}
            action={
              misaState === "ERROR" ? undefined : (
                <ActionButton
                  kind="view"
                  appearance="tonal"
                  onClick={() => {
                    setMisaState("ERROR");
                    setPage(1);
                  }}
                >
                  {t("inbound.misa.list.errorView")}
                </ActionButton>
              )
            }
          >
            {t("inbound.misa.list.errorBody")}
          </UiAlert>
        </div>
      ) : null}
      <section
        className="hn-inbound-list-card"
        aria-label={tUi("updatedUi.text_b7f7bae4ff19")}
      >
        {query.isError ? (
          <div className="hn-inbound-error">
            <ApiErrorAlert
              error={query.error}
              title={t("inbound.list.loadError")}
              hideDetails
              onRetry={() => query.refetch()}
            />
          </div>
        ) : null}
        <div
          className={`hn-inbound-table-region${loading ? " is-loading" : ""}`}
          aria-busy={query.isFetching}
        >
          {loading ? (
            <div
              className="hn-inbound-loading"
              role="status"
              {...uiStateProps(UI_STATE.LOADING, "ui-state-loading-table")}
            >
              {rows.length
                ? tUi("updatedUi.text_10db055811ab")
                : tUi("updatedUi.text_ed527a82edf6")}
            </div>
          ) : null}
          <table className="hn-inbound-table" ref={tableRef}>
            <thead>
              <tr>
                {orderedColumns.map((column) => (
                  <ColumnMenuTh
                    key={column.key}
                    colKey={column.key}
                    label={column.label}
                    className={column.thClass}
                    sortable={column.sortable}
                    sortState={sortState}
                    onSort={setSort}
                    pinned={pins.isPinned(column.key)}
                    pinEdge={pins.lastPinned === column.key}
                    onPin={pins.pin}
                    onUnpin={pins.unpin}
                  />
                ))}
                <th className="hn-inbound-col-actions hn-col-pinned-right">
                  {t("shared.table.actionsColumn")}
                </th>
              </tr>
            </thead>
            <tbody>
              {sortedRows.map((row, index) => (
                <tr
                  key={row.id}
                  {...rowActivationProps(() => openDocument(row.id))}
                >
                  {orderedColumns.map((column) => {
                    const pin = pinnedCellProps(
                      column.key,
                      pins.isPinned(column.key),
                      pins.lastPinned === column.key,
                    );
                    return (
                      <td
                        key={column.key}
                        data-col={pin["data-col"]}
                        style={pin.style}
                        title={column.cellTitle?.(row)}
                        className={
                          [column.tdClass, pin.className]
                            .filter(Boolean)
                            .join(" ") || undefined
                        }
                      >
                        {column.cell(row, index)}
                      </td>
                    );
                  })}
                  <td className="hn-inbound-actions-cell hn-col-pinned-right">
                    {rowActions(row)}
                  </td>
                </tr>
              ))}
            </tbody>
            {showAmount && sortedRows.length ? (
              <tfoot>
                <tr>
                  {orderedColumns.map((column, index) => {
                    const pin = pinnedCellProps(
                      column.key,
                      pins.isPinned(column.key),
                      pins.lastPinned === column.key,
                    );
                    const isAmount = column.key === "totalAmount";
                    return (
                      <td
                        key={column.key}
                        data-col={pin["data-col"]}
                        style={pin.style}
                        className={
                          [
                            isAmount
                              ? "hn-inbound-desktop hn-inbound-amount-cell"
                              : column.tdClass?.includes("hn-inbound-desktop")
                                ? "hn-inbound-desktop"
                                : undefined,
                            pin.className,
                          ]
                            .filter(Boolean)
                            .join(" ") || undefined
                        }
                      >
                        {index === 0
                          ? "Tổng"
                          : isAmount
                            ? moneyFormat.format(pageAmountTotal)
                            : null}
                      </td>
                    );
                  })}
                  <td className="hn-col-pinned-right" />
                </tr>
              </tfoot>
            ) : null}
          </table>
          <Menu
            anchorEl={rowMenu?.anchor ?? null}
            open={Boolean(rowMenu)}
            onClose={() => setRowMenu(null)}
            anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
            transformOrigin={{ vertical: "top", horizontal: "right" }}
            slotProps={{
              paper: { className: "hn-col-menu" },
              list: { "aria-label": "Chức năng phiếu nhập" },
            }}
          >
            {rowMenu
              ? rowMenuItems(rowMenu.row).map((item) => (
                  <MenuItem
                    key={item.key}
                    className="hn-col-menu__item"
                    onClick={() => {
                      setRowMenu(null);
                      item.run();
                    }}
                  >
                    {item.label}
                  </MenuItem>
                ))
              : null}
          </Menu>
          {!rows.length && !loading ? (
            <div
              className="hn-inbound-empty"
              role="status"
              {...(query.isError
                ? {}
                : uiStateProps(UI_STATE.EMPTY, "ui-state-empty-table"))}
            >
              <UiIcon
                name={query.isError ? "exclamation" : "document"}
                size="lg"
              />
              <strong>
                {query.isError
                  ? tUi("updatedUi.text_9e4db3a2417e")
                  : hasFilters
                    ? tUi("updatedUi.text_cb254eb425d2")
                    : t("inbound.list.empty")}
              </strong>
              <span>
                {query.isError
                  ? tUi("updatedUi.text_a8c4ecd17312")
                  : hasFilters
                    ? tUi("updatedUi.text_369f96fc8284")
                    : tUi("updatedUi.text_d275583f99ae")}
              </span>
              {hasFilters && !query.isError ? (
                <ActionButton kind="reset" onClick={resetFilters}>
                  {tUi("updatedUi.text_49ced19e7f1d")}
                </ActionButton>
              ) : null}
            </div>
          ) : null}
          {!rows.length && loading ? (
            <div className="hn-inbound-skeleton" aria-hidden="true">
              {Array.from({ length: 7 }, (_, i) => (
                <div key={i}>
                  <span />
                  <span />
                  <span />
                  <span />
                </div>
              ))}
            </div>
          ) : null}
        </div>
        <footer className="hn-inbound-pagination">
          <div className="hn-inbound-page-info">
            <span aria-live="polite">
              {query.data
                ? tUi("updatedUi.text_ed9314f2e7c6", {
                    value0: String(first),
                    value1: String(last),
                    value2: String(formatQuantity(total)),
                  })
                : loading
                  ? tUi("updatedUi.text_5412ced1c478")
                  : tUi("updatedUi.text_324e2c9b114d")}
            </span>
            <UiSelect
              kind="page-size"
              value={perPage}
              aria-label={t("inbound.list.pageSizeAria")}
              menuClassName="hn-inbound-menu"
              options={MVP_PAGE_SIZE_OPTIONS.map((size) => ({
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
              page={currentPage}
              pageSize={perPage}
              total={total}
              showTotal={false}
              onPageChange={setPage}
            />
          </div>
        </footer>
      </section>
      {draftOpen ? (
        <InboundDraftModal
          documentId={draftDocumentId}
          onClose={closeDraftModal}
          onSaved={handleSaved}
          onDraftSaved={() => {
            closeDraftModal();
            void query.refetch();
          }}
          onBusyChange={(busy) => {
            draftBusyRef.current = busy;
          }}
        />
      ) : null}
      {scanDocumentId ? (
        <InboundScanModal
          documentId={scanDocumentId}
          onClose={() => setScanDocumentId(null)}
          onChanged={() => void query.refetch()}
          onReverse={
            canReverse
              ? () => navigate(`${ROUTES.REVERSE}?screen=REV-01`)
              : undefined
          }
          onEdit={
            canCreate &&
            !rows.some(
              (row) =>
                row.id === scanDocumentId &&
                (row.status === "POSTED" || row.status === "CANCELLED"),
            )
              ? () => editDocument(scanDocumentId)
              : undefined
          }
        />
      ) : null}
    </div>
  );
}
export default function InboundPage() {
  return <InboundListScreen />;
}
