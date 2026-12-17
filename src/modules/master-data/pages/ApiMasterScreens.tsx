import { localizedValue as localizedUiValue } from "@/shared/i18n/localized-value";
import { DefectOverview } from "@/modules/master-data/components/DefectOverview";
import {
  DefectEmptyState,
  DefectNotice,
} from "@/modules/master-data/components/DefectFeedback";
import {
  DefectMutationNotice,
  type DefectMutationNoticeValue,
} from "@/modules/master-data/components/DefectMutationNotice";
import { DefectSymbol } from "@/modules/master-data/components/DefectSymbol";
import "@/modules/master-data/components/agency-list.css";
import {
  SkuListMutationNotice,
  type SkuListMutationNoticeValue,
} from "@/modules/master-data/components/SkuListMutationNotice";
import {
  BarChartOutlined,
  FilterOutlined,
  SearchOutlined,
} from "@/shared/components/icons";
import { useLanguageStore } from "@/shared/i18n/language.store";
import { localizedEnglish } from "@/shared/i18n/localized-english";
import { SkuListOverview } from "@/modules/master-data/components/SkuListOverview";
import {
  SkuListNotice,
  SkuListEmptyState,
} from "@/modules/master-data/components/SkuListFeedback";
import "./sku-list.css";
import "./defect-list.css";
import {
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from "react";
import { toast } from "sonner";
import { SkuImportModal } from "@/modules/master-data/components/SkuImportModal";
import { SkuDetailDeepLink } from "@/modules/master-data/components/SkuDetailDeepLink";
import { SkuWarehouseStockLevels } from "@/modules/master-data/components/SkuWarehouseStockLevels";
import { ApiErrorAlert } from "@/shared/components/feedback/ApiErrorAlert";
import {
  useCreateMvpAgency,
  useCreateMvpDefect,
  useCreateMvpSku,
  useMvpAgencies,
  useMvpDefects,
  useMvpProductCatalogs,
  useMvpSkuHasStock,
  useMvpSkus,
  useSetMvpSkuPublished,
  useUpdateMvpAgency,
  useUpdateMvpDefect,
  useUpdateMvpSku,
} from "@/modules/master-data/hooks/use-mvp-master";
import type {
  AgencyPayload,
  AgencyRecord,
  CatalogRefRecord,
  DefectPayload,
  DefectRecord,
  MasterStatus,
  ProductCatalogRefs,
  SkuPayload,
  SkuMisaFilter,
  SkuRecord,
  SkuType,
} from "@/modules/master-data/types/mvp-master.types";
import {
  MisaCodeSuggestion,
  MisaItemPickerDialog,
  SkuMisaBadges,
  SkuMisaSyncButton,
} from "@/modules/master-data/components/SkuMisa";
import {
  skuMisaFilterOptions,
  useRefreshSkuMisa,
  useSkuAccountingProfile,
  useSkuMisaLinks,
  useSkuMisaStatus,
  useMisaUnlinkedItems,
  usePushSkuToMisa,
} from "@/modules/master-data/hooks/use-sku-misa";
import {
  getMisaPrefill,
  skuMisaDisplayState,
} from "@/modules/master-data/services/sku-misa.service";
import { SkuAccountingSection } from "@/modules/master-data/components/SkuAccountingSection";
import { SkuFormSection } from "@/modules/master-data/components/SkuFormSection";
import { SkuPromotionsSection } from "@/modules/master-data/components/SkuPromotionsSection";
import { usePromotionCounts } from "@/modules/master-data/hooks/use-promotions";
import { SkuMisaUnlinkedPanel } from "@/modules/master-data/components/SkuMisaUnlinkedPanel";
import {
  ACCOUNTING_ERROR_FIELDS,
  accountingFormFromProfile,
  pricingChanges,
  accountingFormWithPrefill,
  accountingInput,
  emptyAccountingForm,
  type SkuAccountingForm,
} from "@/modules/master-data/components/sku-accounting-form";
import type { MisaPrefill } from "@/modules/master-data/services/sku-misa.service";
import {
  getMutationErrorMessage,
  extractFieldErrorsRaw,
  normalizeError,
  resolveFormErrors,
} from "@/shared/api/api-error";
import {
  MVP_PAGE_SIZE_OPTIONS,
  resolveApiPagination,
} from "@/shared/components/mvp/mvp-pagination";
import { mvpRowNumber } from "@/shared/components/mvp/MvpSelectionCell";
import {
  WMS_PERMISSION_CATALOG,
  hasAnyWmsPermission,
} from "@/shared/constants/wms-permissions";
import {
  MASTER_STATUS_LABELS,
  SKU_TYPE_LABELS,
  businessLabel,
} from "@/shared/constants/business-labels";
import { useT, type TranslateFn } from "@/shared/i18n/useT";
import {
  RECIPIENT_TYPES,
  RECIPIENT_TYPE_LABELS,
  recipientTypeLabel,
  type RecipientType,
} from "@/shared/constants/recipient-types";
import { useAuthStore } from "@/shared/store/auth.store";
import { PinnedSidebarContext } from "@/shared/ui/layout/pinned-sidebar-context";
import { SortableTh } from "@/shared/components/data-display/SortableTh";
import { SkuLink } from "@/shared/components/data-display/SkuLink";
import { SkuThumbnail } from "@/shared/components/data-display/SkuThumbnail";
import { TruncatedText } from "@/shared/components/data-display/TruncatedText";
import { rowActivationProps } from "@/shared/components/data-display/row-activation";
import { useClientSort } from "@/shared/components/data-display/useClientSort";
import { guardBackdropClose } from "@/shared/utils/dialogGuard";
import { ActionButton, ActionIconButton } from "@/shared/components/actions";
import {
  Box,
  FILTER_WIDTH,
  Checkbox,
  FormControlLabel,
  Grid,
  MenuItem,
  UiAddressField,
  UiAlert,
  UiAutocomplete,
  type UiAutocompleteOption,
  UiTabs,
  UiDialog,
  Drawer,
  UiNumberField,
  UiPagination,
  UiSelect,
  UiStatusBadge,
  UiTextField,
  InputAdornment,
  useUiConfirm,
  useMediaQuery,
} from "@/shared/ui";
import { NUMBER_RULES, checkNumber } from "@/shared/validation/number-rules";
import { validatePhone } from "@/shared/constants/validation.constants";
import { codeFormatError } from "@/shared/validation/text-rules";
import { useLocation, useSearchParams } from "react-router-dom";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { agencyPlaceLabel } from "@/shared/constants/agency-place-labels";
import { tStatic as tUi } from "@/shared/i18n/useT";

const statusOptions = (
  t: TranslateFn,
): Array<{ value: MasterStatus; label: string }> => [
  { value: "ACTIVE", label: t("masterData.status.inUse") },
  { value: "INACTIVE", label: t("masterData.status.notInUse") },
];

interface ScreenProps {
  openCreateOnMount?: boolean;
}

function useCanManage(permission: string | string[]) {
  const permissionCodes = useAuthStore((state) => state.permissionCodes);
  const isSuperAdmin = useAuthStore((state) => state.isSuperAdmin);
  const required = Array.isArray(permission) ? permission : [permission];
  // hasAnyWmsPermission thay cho `includes()` tự viết: giữ đúng một quy tắc so
  // khớp mã quyền cho toàn FE (route guard, menu, nút hành động), tránh ba cách
  // hiểu khác nhau về cùng một mã alias.
  return hasAnyWmsPermission(permissionCodes, required, isSuperAdmin);
}

// confirmAction cấp module (antd Modal.confirm) đã thay bằng useUiConfirm
// trong từng screen (Part 3) — cùng promise-contract, render UiConfirmDialog.

// statusClass (`.pill ok/warn-pill` của wireframe CSS) đã thay bằng
// UiStatusBadge tone success/warning render trực tiếp tại chỗ (Part 4).

function masterStatusTone(status: MasterStatus): "success" | "warning" {
  return status === "ACTIVE" ? "success" : "warning";
}

/**
 * Mốc mở form để chỉ nhận hồ sơ kế toán tải sau lần mở này. Chỉ gọi từ sự
 * kiện/effect (bấm dòng, link ?sku_id= qua useEffectEvent), không trong render.
 */
function formOpenedAt() {
  return Date.now();
}

/** Nhãn cạnh tiêu đề drawer SKU (mockup phương án C): trạng thái MISA của SKU. */
function skuMisaHeadChip(
  copy: (vi: string, en: string) => string,
  editing: boolean,
  fromMisa: boolean,
  loading: boolean,
  states: string[],
): { tone: "ok" | "none"; label: string } | null {
  const notLinked = {
    tone: "none" as const,
    label: copy("Chưa liên kết MISA", "Not linked to MISA"),
  };
  if (!editing) {
    return fromMisa
      ? { tone: "ok", label: copy("Lấy từ MISA", "From MISA") }
      : notLinked;
  }
  if (loading) return null;
  if (!states.length) return notLinked;
  const worst: Array<[string, string, string]> = [
    ["MISSING", "MISA đã xoá", "Deleted on MISA"],
    ["DIFF", "Lệch với MISA", "Differs from MISA"],
    ["FAILED", "Gửi MISA lỗi", "MISA push failed"],
    ["PENDING", "Chờ MISA tạo", "Waiting for MISA"],
  ];
  const hit = worst.find(([state]) => states.includes(state));
  return hit
    ? { tone: "none", label: copy(hit[1], hit[2]) }
    : { tone: "ok", label: copy("Đã liên kết MISA", "Linked to MISA") };
}

function masterStatusLabel(status: MasterStatus | string, t: TranslateFn) {
  return businessLabel(
    MASTER_STATUS_LABELS,
    status,
    t("masterData.status.other"),
  );
}

function skuTypeLabel(type: SkuType | string, t: TranslateFn) {
  return businessLabel(SKU_TYPE_LABELS, type, t("masterData.common.typeOther"));
}

/**
 * Định mức tồn chưa đặt (null) hiển thị "—"; 0 phải hiện là "0" vì đó là một
 * định mức THẬT (cảnh báo khi hết hàng), không phải "chưa cấu hình".
 */
function stockThresholdLabel(value?: number | string | null): string {
  if (value === null || value === undefined || value === "") return EMPTY_TEXT;
  const num = Number(value);
  return Number.isFinite(num) ? num.toLocaleString("vi-VN") : String(value);
}

function toRefIndex(rows: CatalogRefRecord[] | undefined) {
  return new Map((rows ?? []).map((row) => [row.id, row]));
}

function refLabel(
  index: Map<string, CatalogRefRecord>,
  value?: string | null,
): string {
  if (!value) return EMPTY_TEXT;
  const found = index.get(value);
  // KHÔNG rơi xuống compactRef(value) (UUID rút gọn): cột này là TÊN hãng/nhóm
  // hàng. Chưa tra ra tên thì hiện "—", không lộ định danh nội bộ.
  return found ? found.name || found.code : EMPTY_TEXT;
}

// ===== SKU =====

type SkuFormState = {
  code: string;
  name: string;
  type: SkuType;
  unit: string;
  brandId: string;
  categoryId: string;
  modelId: string;
  powerSourceId: string;
  packageVariantId: string;
  versionCode: string;
  serialTracked: boolean;
  status: MasterStatus;
  publishedToApp: boolean;
  // GĐ1 Dashboard "tồn dưới/vượt định mức": chuỗi rỗng = chưa đặt định mức,
  // không tính cảnh báo cho SKU này (khác 0 — 0 vẫn là 1 định mức thật).
  minStock: string;
  maxStock: string;
};

const getEMPTY_SKU_FORM = localizedUiValue((): SkuFormState => ({
  code: "",
  name: "",
  type: "PRODUCT",
  // Mặc định "Chiếc" (yêu cầu 17/12/2026); giá trị gửi BE, không phải nhãn nên không dịch.
  unit: "Chiếc",
  brandId: "",
  categoryId: "",
  modelId: "",
  powerSourceId: "",
  packageVariantId: "",
  versionCode: "V1",
  serialTracked: true,
  status: "ACTIVE",
  publishedToApp: false,
  minStock: "",
  maxStock: "",
}));

/**
 * Trần độ dài ô chữ của SKU — khớp BE StoreProductRequest/UpdateProductRequest
 * (sku_code max:100, sku_name max:255, unit max:30, version_code max:30) để
 * người dùng bị chặn ngay ở ô nhập thay vì nhận 422 sau khi bấm Lưu.
 */
const SKU_TEXT_MAX = {
  code: 100,
  name: 255,
  unit: 30,
  versionCode: 30,
} as const;

/**
 * Các ô nhập có chỗ hiển thị lỗi riêng (`error` + `helperText`) trong modal SKU.
 * Lỗi server thuộc field nằm ngoài danh sách này sẽ rơi về banner tổng — xem
 * `resolveFormErrors`. Tên field ở dạng camelCase vì `extractFieldErrors` đã
 * chuyển snake_case của BE (`power_source_id`) sang camelCase (`powerSourceId`).
 */
const SKU_FORM_FIELDS = [
  "code",
  "name",
  "unit",
  "brandId",
  "categoryId",
  "modelId",
  "powerSourceId",
  "packageVariantId",
  "versionCode",
  "publishedToApp",
  "minStock",
  "maxStock",
] as const satisfies readonly (keyof SkuFormState)[];

const EMPTY_CATALOGS: ProductCatalogRefs = {
  brands: [],
  categories: [],
  models: [],
  powerSources: [],
  packageVariants: [],
};

/**
 * Cột chứa văn bản tự do dài (Địa chỉ, Mô tả) cần ghi đè `white-space: nowrap`
 * mặc định của bảng MVP (hn-wms-source-screen.css) để tránh bảng bị kéo giãn
 * bất thường theo chiều ngang khi dữ liệu dài — cho xuống dòng có kiểm soát
 * thay vì tràn ngang. Không áp cho cột mã (SKU/hãng/lỗi) vì các mã đó ngắn và
 * không được phép ẩn/cắt.
 */
/** Ô chữ dài (địa chỉ, mô tả): chặn bề ngang để TruncatedText cắt được. */
const TRUNCATE_CELL_STYLE: CSSProperties = {
  maxWidth: 320,
  whiteSpace: "normal",
};

/** Chú thích phụ dưới ô nhập (thay Typography caption của MUI). */
const FIELD_CAPTION_SX = {
  display: "block",
  mt: 0.5,
  fontSize: 12,
  color: "text.secondary",
} as const;

/** Dòng sản phẩm chưa gắn hãng dùng được cho mọi hãng; chưa chọn hãng thì không lọc. */
function modelFitsBrand(model: CatalogRefRecord, brandId: string): boolean {
  return !brandId || !model.brandId || model.brandId === brandId;
}

/**
 * Select danh mục cho form SKU — Hãng/Nhóm hàng/Dòng sản phẩm/Nguồn điện/Quy cách là
 * các danh mục dài vài chục dòng nên dùng UiAutocomplete (gõ để lọc theo mã +
 * tên) thay cho menu cuộn. Giữ đúng hành vi gốc: option "Giữ liên kết hiện tại
 * (đã ngừng sử dụng)" khi giá trị đang chọn không còn trong danh sách ACTIVE.
 */
function SkuCatalogSelect({
  id,
  label,
  required,
  value,
  options,
  disabled,
  onChange,
  error,
}: {
  id: string;
  label: string;
  required?: boolean;
  value: string;
  options?: CatalogRefRecord[];
  disabled?: boolean;
  onChange: (value: string) => void;
  error?: string;
}) {
  const t = useT();
  const rows = options ?? [];
  const isMissing = Boolean(value) && !rows.some((row) => row.id === value);
  // UiAutocomplete tra nhãn từ chính mảng options: thiếu dòng "giữ liên kết
  // cũ" thì SKU đang trỏ vào danh mục đã ngừng sử dụng sẽ hiện ô trống.
  const choices: UiAutocompleteOption[] = [
    ...(isMissing
      ? [{ value, label: t("masterData.sku.keepInactiveLink") }]
      : []),
    ...rows.map((row) => ({
      value: row.id,
      label: `${row.code} · ${row.name}`,
    })),
  ];
  return (
    <Box>
      <UiAutocomplete
        data-testid={id}
        label={label}
        required={required}
        disabled={disabled}
        value={value || null}
        options={choices}
        onChange={(next) => onChange(next == null ? "" : String(next))}
        placeholder={t("masterData.sku.catalogSearchPlaceholder")}
        error={Boolean(error)}
        helperText={error}
      />
      {!error && isMissing ? (
        <Box sx={FIELD_CAPTION_SX}>{t("masterData.sku.inactiveLinkHint")}</Box>
      ) : null}
    </Box>
  );
}

/** Cùng quy tắc ghép tên với BE: bỏ qua hoa/thường, khoảng trắng thừa và dạng dấu. */
const unitKey = (name: string) =>
  name.normalize("NFC").trim().replace(/\s+/g, " ").toUpperCase();

/** Đưa "cái" về đúng cách viết trong danh mục ("Cái"); không có thì giữ nguyên. */
const catalogUnitName = (name: string, units: string[] = []) =>
  units.find((unit) => unitKey(unit) === unitKey(name)) ?? name.trim();

/** Đơn vị tính chọn từ danh mục (đồng bộ MISA); đơn vị cũ ngoài danh mục vẫn giữ được. */
function SkuUnitSelect({
  value,
  units,
  disabled,
  onChange,
  error,
}: {
  value: string;
  units: string[];
  disabled?: boolean;
  onChange: (value: string) => void;
  error?: string;
}) {
  const t = useT();
  const selected = catalogUnitName(value, units);
  const isMissing = Boolean(selected) && !units.includes(selected);
  return (
    <UiAutocomplete
      data-testid="sku-unit"
      label={t("masterData.sku.fieldUnit")}
      disabled={disabled}
      value={selected || null}
      options={(isMissing ? [selected, ...units] : units).map((unit) => ({
        value: unit,
        label: unit,
      }))}
      onChange={(next) => onChange(next == null ? "" : String(next))}
      placeholder={t("masterData.sku.unitSearchPlaceholder")}
      error={Boolean(error)}
      helperText={
        error || (isMissing ? t("masterData.sku.unitMissingHint") : undefined)
      }
    />
  );
}

export function SkuMasterScreen({ openCreateOnMount = false }: ScreenProps) {
  const t = useT();
  const sidebarPinned = useContext(PinnedSidebarContext);
  // Tablet (768–979px, vùng drawer theo token BREAKPOINTS): đưa ô "Loại hàng" và
  // ô "Thông tin" vào panel "Bộ lọc" để hàng tìm kiếm chỉ còn search + Trạng thái.
  // Desktop (≥980px) và mobile (<768px) giữ nguyên bố cục hiện có.
  const isTablet = useMediaQuery(
    "(min-width: 768px) and (max-width: 979.98px)",
  );
  const informationInPanel = sidebarPinned || isTablet;
  const typeInPanel = isTablet;
  const [overviewRefreshKey, setOverviewRefreshKey] = useState(0);
  const [overviewOpen, setOverviewOpen] = useState(() => {
    try {
      return window.sessionStorage.getItem("hn-sku-overview-open") === "true";
    } catch {
      return false;
    }
  });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const language = useLanguageStore((state) => state.language);
  const copy = (vi: string, en: string) =>
    language === "vi" ? vi : localizedEnglish(en);
  const [offline, setOffline] = useState(() => !navigator.onLine);
  useEffect(() => {
    const updateConnection = () => setOffline(!navigator.onLine);
    window.addEventListener("online", updateConnection);
    window.addEventListener("offline", updateConnection);
    return () => {
      window.removeEventListener("online", updateConnection);
      window.removeEventListener("offline", updateConnection);
    };
  }, []);
  // Deep-link ?screen=MST-02 (mo modal tao) — page tu xu ly sau khi go bypass layout.
  const [skuSearchParams, setSkuSearchParams] = useSearchParams();
  const skuLocation = useLocation();
  const openCreateRequested =
    openCreateOnMount || skuSearchParams.get("screen") === "MST-02";
  // Deep-link ?filter=pending_info — Dashboard "Vấn đề cần xử lý" trỏ thẳng vào
  // đây kèm bộ lọc đã bật sẵn, không bắt người dùng tự bấm lại nút lọc.
  const pendingInfoRequested = skuSearchParams.get("filter") === "pending_info";
  const canManage = useCanManage("sku.manage");
  const { confirm: confirmAction, confirmDialog } = useUiConfirm();
  const canPublish = useCanManage(WMS_PERMISSION_CATALOG.PV_PUBLISH);
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState<MasterStatus | "">(
    pendingInfoRequested ? "ACTIVE" : "",
  );
  const [type, setType] = useState<SkuType | "">("");
  const [brandId, setBrandId] = useState("");
  const [informationStatus, setInformationStatus] = useState<
    "PENDING" | "COMPLETE" | ""
  >(pendingInfoRequested ? "PENDING" : "");
  const [misaState, setMisaState] = useState<SkuMisaFilter | "">("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  useEffect(() => {
    if (!pendingInfoRequested) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Apply an external Dashboard link on same-route navigation.
    setStatus("ACTIVE");
    setInformationStatus("PENDING");
    setKeyword("");
    setType("");
    setBrandId("");
    setPage(1);
    setFiltersOpen(true);
  }, [pendingInfoRequested, skuLocation.key]);
  const clearPendingInfoLink = () => {
    if (skuSearchParams.get("filter") !== "pending_info") return;
    const next = new URLSearchParams(skuSearchParams);
    next.delete("filter");
    setSkuSearchParams(next, { replace: true });
  };
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SkuRecord | null>(null);
  const [viewing, setViewing] = useState<SkuRecord | null>(null);
  const linkedSkuId = skuSearchParams.get("sku_id") ?? "";
  const [linkedSkuRefreshKey, setLinkedSkuRefreshKey] = useState(0);
  const closeSkuDetail = () => {
    setViewing(null);
    if (!skuSearchParams.has("sku_id")) return;
    const next = new URLSearchParams(skuSearchParams);
    next.delete("sku_id");
    setSkuSearchParams(next, { replace: true });
  };
  const [form, setForm] = useState<SkuFormState>(getEMPTY_SKU_FORM());
  // VTHH MISA đã chọn qua "Lấy từ MISA"/gợi ý mã: tạo SKU sẽ liên kết luôn.
  const [misaSource, setMisaSource] = useState<MisaPrefill["misa"] | null>(
    null,
  );
  const [misaPickerOpen, setMisaPickerOpen] = useState(false);
  // "Tạo trên MISA sau khi lưu" (GĐ4): các kết nối người dùng đã tích.
  const [misaPushTargets, setMisaPushTargets] = useState<string[]>([]);
  // Nút "Mở rộng" ở mép trái drawer (mockup phương án C).
  const [formExpanded, setFormExpanded] = useState(false);
  // GĐ5: tab "Danh sách SKU" | "Có trên MISA, chưa có SKU".
  const [skuTab, setSkuTab] = useState<"skus" | "misa">("skus");
  const refreshSkuMisa = useRefreshSkuMisa();
  const pushMutation = usePushSkuToMisa();
  // Hồ sơ kế toán MISA (GĐ3). Khi sửa, chỉ gửi đi sau khi đã đọc được hồ sơ
  // hiện tại của lần mở form này — tránh ghi đè trống hồ sơ đang có.
  const [accounting, setAccounting] =
    useState<SkuAccountingForm>(emptyAccountingForm);
  const [accountingOpenedAt, setAccountingOpenedAt] = useState(0);
  const [accountingLoadedFor, setAccountingLoadedFor] = useState("");
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [mutationNotice, setMutationNotice] =
    useState<SkuListMutationNoticeValue | null>(null);

  const query = useMvpSkus(
    {
      keyword: keyword.trim(),
      status,
      sku_type: type,
      brand_id: brandId,
      information_status: informationStatus,
      misa_state: misaState,
      page,
      per_page: perPage,
    },
    { live: true },
  );
  const catalogsQuery = useMvpProductCatalogs();
  const createMutation = useCreateMvpSku();
  const updateMutation = useUpdateMvpSku();
  const publishMutation = useSetMvpSkuPublished();
  const isSaving = createMutation.isPending || updateMutation.isPending;
  const editingId = editing?.sku_id ?? editing?.id ?? "";
  const stockLockQuery = useMvpSkuHasStock(
    editingId,
    modalOpen && Boolean(editing),
  );
  const identityLocked = Boolean(editing) && stockLockQuery.data === true;

  const apiRows = useMemo(() => query.data?.data ?? [], [query.data]);
  const pageSkuIds = useMemo(
    () =>
      [...apiRows.map((row) => row.sku_id ?? row.id ?? ""), editingId].filter(
        Boolean,
      ),
    [apiRows, editingId],
  );
  const misaLinksQuery = useSkuMisaLinks(pageSkuIds);
  // Cột "Khuyến mại": số chương trình đang/sắp chạy của các SKU trên trang.
  const promotionCountsQuery = usePromotionCounts(pageSkuIds);
  const misaStatusQuery = useSkuMisaStatus(canManage);
  const misaTabEnabled =
    canManage && (misaStatusQuery.data?.connections.length ?? 0) > 0;
  // Cùng khóa với trang đầu của tab nên con số trên tab dùng chung bộ đệm.
  const misaUnlinkedCount = useMisaUnlinkedItems(
    { q: "", page: 1, perPage: 20 },
    misaTabEnabled,
  ).data?.total;
  const showMisaTab = misaTabEnabled && skuTab === "misa";
  const createFromMisa = async (source: {
    connection: string;
    amis_id: string;
  }) => {
    try {
      const prefill = await getMisaPrefill(source.connection, source.amis_id);
      openCreate();
      applyMisaPrefill(prefill);
    } catch (error) {
      toast.error(getMutationErrorMessage(error));
    }
  };
  const accountingQuery = useSkuAccountingProfile(
    editingId,
    modalOpen && Boolean(editing),
  );
  const accountingProfile = accountingQuery.data;
  useEffect(() => {
    if (
      !editingId ||
      !accountingProfile ||
      accountingQuery.dataUpdatedAt < accountingOpenedAt ||
      accountingLoadedFor === editingId
    ) {
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Form follows the freshly loaded profile once per opening.
    setAccounting(accountingFormFromProfile(accountingProfile));
    setAccountingLoadedFor(editingId);
  }, [
    accountingProfile,
    accountingQuery.dataUpdatedAt,
    accountingOpenedAt,
    accountingLoadedFor,
    editingId,
  ]);
  const accountingReady = !editing || accountingLoadedFor === editingId;
  const editingMisaLinks = editingId
    ? (misaLinksQuery.data?.[editingId] ?? [])
    : [];
  // MISA không cho đổi mã VTHH qua API: SKU đã liên kết thì khóa Mã SKU.
  const codeManagedByMisa =
    Boolean(misaSource) ||
    editingMisaLinks.some(
      (link) => link.state === "LINKED" || link.state === "PENDING",
    );
  // Kết nối còn tạo được VTHH cho SKU này: đang bật ghi, chưa liên kết/chờ tạo,
  // không phải kết nối vừa "Lấy từ MISA" (đã liên kết khi lưu).
  const misaPushOptions = misaStatusQuery.data?.write_enabled
    ? misaStatusQuery.data.connections.filter(
        (connection) =>
          connection.key !== misaSource?.connection &&
          !editingMisaLinks.some(
            (link) =>
              link.connection === connection.key &&
              (link.state === "LINKED" || link.state === "PENDING"),
          ),
      )
    : [];
  const canPushTo = (key: string) =>
    misaPushOptions.some(
      (connection) => connection.key === key && connection.can_push !== false,
    );
  const misaPushAllowedKeys = misaPushOptions
    .filter((connection) => connection.can_push !== false)
    .map((connection) => connection.key);
  const misaPushAllChecked =
    misaPushAllowedKeys.length > 0 &&
    misaPushAllowedKeys.every((key) => misaPushTargets.includes(key));
  const misaLinkedCodes = [
    ...new Set(
      editingMisaLinks
        .filter((link) => link.state === "LINKED")
        .map((link) => link.amis_code || form.code),
    ),
  ];
  // Chỉ hiện nhãn từng kết nối khi có điều cần xem (lệch, chờ, lỗi, đã xoá).
  const misaLinksNeedAttention = editingMisaLinks.some(
    (link) => skuMisaDisplayState(link) !== "LINKED",
  );
  const misaHeadChip = skuMisaHeadChip(
    copy,
    Boolean(editing),
    Boolean(misaSource),
    misaLinksQuery.isLoading,
    editingMisaLinks.map(skuMisaDisplayState),
  );
  /** Gửi sang MISA sau khi SKU đã lưu: lỗi chỉ báo, không ảnh hưởng SKU. */
  const pushToMisa = async (skuId: string, connections: string[]) => {
    if (!skuId || !connections.length) return;
    try {
      const { results } = await pushMutation.mutateAsync({
        skuId,
        connections,
      });
      for (const result of results) {
        if (result.error) {
          toast.warning(
            copy(
              `Gửi sang MISA ${result.connection} chưa được: ${result.error.message}`,
              `Could not send to MISA ${result.connection}: ${result.error.message}`,
            ),
          );
        } else if (result.state === "LINKED") {
          toast.success(
            copy(
              `MISA ${result.connection} đã có VTHH này, đã liên kết.`,
              `MISA ${result.connection} already has this item; linked.`,
            ),
          );
        } else {
          toast.success(
            copy(
              `Đã gửi sang MISA ${result.connection}, chờ MISA tạo.`,
              `Sent to MISA ${result.connection}; waiting for MISA.`,
            ),
          );
        }
      }
    } catch (error) {
      toast.warning(
        copy(
          `SKU đã lưu nhưng chưa gửi được sang MISA: ${getMutationErrorMessage(error)}`,
          `The SKU was saved but not sent to MISA: ${getMutationErrorMessage(error)}`,
        ),
      );
    }
  };
  const catalogs = catalogsQuery.data ?? EMPTY_CATALOGS;
  const extraInfoSummary = [
    catalogs.packageVariants.find((row) => row.id === form.packageVariantId)
      ?.name ?? copy("Chưa chọn quy cách", "No packaging"),
    copy(
      `Phiên bản ${form.versionCode.trim() || "V1"}`,
      `Version ${form.versionCode.trim() || "V1"}`,
    ),
    form.minStock.trim()
      ? copy(
          `Tồn tối thiểu ${form.minStock.trim()}`,
          `Min stock ${form.minStock.trim()}`,
        )
      : copy("Chưa đặt tồn tối thiểu", "No min stock"),
    masterStatusLabel(form.status, t),
  ].join(" · ");
  const brands = catalogs.brands;
  const brandIndex = useMemo(
    () => toRefIndex(catalogs.brands),
    [catalogs.brands],
  );
  const categoryIndex = useMemo(
    () => toRefIndex(catalogs.categories),
    [catalogs.categories],
  );
  const modelIndex = useMemo(
    () => toRefIndex(catalogs.models),
    [catalogs.models],
  );
  // Giữ lại dòng đang chọn dù lệch hãng (SKU cũ) để hiện đúng tên của nó; nếu bị
  // lọc mất, ô chọn sẽ báo nhầm là danh mục đã ngừng sử dụng.
  const modelOptions = useMemo(
    () =>
      catalogs.models.filter(
        (model) =>
          model.id === form.modelId || modelFitsBrand(model, form.brandId),
      ),
    [catalogs.models, form.brandId, form.modelId],
  );
  const powerSourceIndex = useMemo(
    () => toRefIndex(catalogs.powerSources),
    [catalogs.powerSources],
  );
  const packageVariantIndex = useMemo(
    () => toRefIndex(catalogs.packageVariants),
    [catalogs.packageVariants],
  );
  const rows = apiRows;
  useEffect(() => {
    // Danh sách tự refresh 30 giây/lần; giữ drawer chi tiết đang mở đồng bộ
    // với version mới nhất để lần bật/tắt publish kế tiếp không bị 412 oan.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- State follows refreshed query data.
    setViewing((current) => {
      if (!current) return current;
      const id = current.sku_id ?? current.id ?? "";
      const fresh = apiRows.find((row) => (row.sku_id ?? row.id) === id);
      return fresh ?? current;
    });
  }, [apiRows]);
  const pagination = resolveApiPagination(query.data?.meta, {
    page,
    pageSize: perPage,
    rowCount: apiRows.length,
  });
  const { sortedRows, sortState, requestSort, originalIndexOf } = useClientSort(
    rows,
    {
      skuCode: (r) => r.sku_code ?? r.code,
      type: (r) => skuTypeLabel(r.sku_type, t),
      brand: (r) => refLabel(brandIndex, r.brand_id),
      status: (r) => r.status,
    },
  );

  const togglePublish = async (record: SkuRecord) => {
    if (!canPublish) return;
    const willPublish = !record.published_to_app;
    const skuCode = record.sku_code ?? record.code;
    const recordId = record.sku_id ?? record.id ?? "";
    const confirmed = await confirmAction({
      title: willPublish
        ? t("masterData.sku.publishTitle")
        : t("masterData.sku.unpublishTitle"),
      content: willPublish
        ? t("masterData.sku.publishBody", { code: skuCode })
        : t("masterData.sku.unpublishBody", { code: skuCode }),
      confirmText: willPublish
        ? t("masterData.sku.publishConfirm")
        : t("masterData.sku.unpublishConfirm"),
    });
    if (!confirmed) return;

    try {
      const updatedRecord = await publishMutation.mutateAsync({
        id: recordId,
        version: record.pv_profile_version,
        publishedToApp: willPublish,
      });
      setViewing((current) =>
        (current?.sku_id ?? current?.id) === recordId
          ? { ...current, ...updatedRecord, published_to_app: willPublish }
          : current,
      );
      toast.success(
        willPublish
          ? t("masterData.sku.published")
          : t("masterData.sku.unpublished"),
      );
    } catch (error) {
      const normalized = normalizeError(error);
      const stale =
        normalized.status === 412 ||
        /STALE_VERSION|VERSION_CONFLICT|CONCURRENCY/i.test(
          normalized.code ?? "",
        );

      if (stale) {
        if (linkedSkuId === recordId) {
          // A deep-linked SKU need not belong to the current catalog page.
          // Reload its detail by ID; never retry the rejected mutation.
          setLinkedSkuRefreshKey((value) => value + 1);
          void query.refetch();
          toast.error(t("pv.admin.publishStale"));
          return;
        }
        // Phiên khác đã đổi hồ sơ: tự tải lại danh sách ngay, cập nhật lại
        // record đang mở (hoặc đóng drawer nếu bản ghi rời trang hiện tại).
        // Không tự retry publish để tránh ghi đè thay đổi của phiên kia.
        const refreshed = await query.refetch();
        if (!refreshed.isError) {
          const freshRows = refreshed.data?.data ?? [];
          setViewing((current) => {
            if (!current) return current;
            const currentId = current.sku_id ?? current.id ?? "";
            return (
              freshRows.find((row) => (row.sku_id ?? row.id) === currentId) ??
              null
            );
          });
          toast.error(t("pv.admin.publishStale"));
        } else {
          toast.error(getMutationErrorMessage(error));
        }
      } else {
        toast.error(getMutationErrorMessage(error));
      }
    }
  };

  const openCreate = () => {
    if (!canManage) return;
    setEditing(null);
    setForm({ ...getEMPTY_SKU_FORM() });
    setMisaSource(null);
    setMisaPushTargets([]);
    setAccounting(emptyAccountingForm());
    setAccountingLoadedFor("");
    setFormError("");
    setFieldErrors({});
    setModalOpen(true);
  };

  useEffect(() => {
    if (openCreateRequested && canManage) openCreate();
    // openCreate chỉ phụ thuộc trạng thái quyền và cờ mở modal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canManage, openCreateRequested]);

  // Theo mockup phương án C: bấm dòng SKU mở thẳng "Sửa SKU". Drawer
  // "Chi tiết SKU" chỉ còn cho người không có quyền sửa (xem, không sửa).
  const openSku = (record: SkuRecord) => {
    if (canManage) openEdit(record);
    else setViewing(record);
  };
  // Link ?sku_id= (Dashboard, kết quả nhập Excel): cũng mở thẳng "Sửa SKU",
  // rồi bỏ tham số để lưu xong không mở lại.
  const resolveLinkedSku = (record: SkuRecord | null) => {
    if (record && canManage) {
      openEdit(record);
      closeSkuDetail();
      return;
    }
    setViewing(record);
  };
  const openEdit = (record: SkuRecord) => {
    if (!canManage) return;
    setEditing(record);
    setMisaSource(null);
    setMisaPushTargets([]);
    setAccounting(emptyAccountingForm());
    setAccountingLoadedFor("");
    setAccountingOpenedAt(formOpenedAt());
    setForm({
      code: record.sku_code ?? record.code ?? "",
      name: record.sku_name ?? record.name ?? "",
      type: record.sku_type,
      unit: record.unit ?? "",
      brandId: record.brand_id ?? "",
      categoryId: record.category_id ?? "",
      modelId: record.model_id ?? "",
      powerSourceId: record.power_source_id ?? "",
      packageVariantId: record.package_variant_id ?? "",
      versionCode: record.version_code ?? "",
      serialTracked: Boolean(record.is_serial_tracked),
      status: record.status,
      publishedToApp: Boolean(record.published_to_app),
      minStock: record.min_stock != null ? String(record.min_stock) : "",
      maxStock: record.max_stock != null ? String(record.max_stock) : "",
    });
    setFormError("");
    setFieldErrors({});
    setModalOpen(true);
  };

  const close = () => {
    if (isSaving) return;
    setModalOpen(false);
    setEditing(null);
    setFormError("");
    setFieldErrors({});
  };

  /**
   * Kiểm tra định mức tồn theo luật chung (NUMBER_RULES.stockMin/stockMax) —
   * trả về giá trị đã parse để `submit` gửi thẳng, không parse lại lần hai.
   */
  const parseStockThresholds = (): {
    errors: Record<string, string>;
    minStock: number | null;
    maxStock: number | null;
  } => {
    const errors: Record<string, string> = {};
    // Định mức tồn (phục vụ báo cáo định mức tồn): min ≥ 0 — 0 là định mức
    // THẬT, không phải "chưa đặt"; max ≥ 1; max PHẢI LỚN HƠN min (không phải ≥).
    // Để trống = chưa đặt định mức, không bắt buộc. Cùng rule với BE
    // ValidatesSkuStockThresholds + CHECK chk_skus_stock_thresholds; trần/số lẻ
    // lấy từ NUMBER_RULES để không nhận "10000000000000" hay "1e5".
    const minCheck = checkNumber(form.minStock, NUMBER_RULES.stockMin);
    const maxCheck = checkNumber(form.maxStock, NUMBER_RULES.stockMax);
    if (!minCheck.ok) errors.minStock = minCheck.message;
    if (!maxCheck.ok) errors.maxStock = maxCheck.message;
    const minStock = minCheck.ok ? minCheck.value : null;
    const maxStock = maxCheck.ok ? maxCheck.value : null;
    if (
      !errors.minStock &&
      !errors.maxStock &&
      minStock !== null &&
      maxStock !== null &&
      maxStock <= minStock
    ) {
      errors.maxStock = t("masterData.sku.errMaxLessMin");
    }
    return { errors, minStock, maxStock };
  };

  const validateSkuForm = (): boolean => {
    const errors: Record<string, string> = {};
    if (!form.code.trim()) errors.code = t("masterData.sku.errCode");
    else if (form.code.trim().length > SKU_TEXT_MAX.code)
      errors.code = t("shared.validation.textMaxLength", {
        max: SKU_TEXT_MAX.code,
      });
    else {
      const codeError = codeFormatError(form.code.trim(), editing?.code);
      if (codeError) errors.code = codeError;
    }
    if (!form.name.trim()) errors.name = t("masterData.sku.errName");
    else if (form.name.trim().length > SKU_TEXT_MAX.name)
      errors.name = t("shared.validation.textMaxLength", {
        max: SKU_TEXT_MAX.name,
      });
    if (form.unit.trim().length > SKU_TEXT_MAX.unit)
      errors.unit = t("shared.validation.textMaxLength", {
        max: SKU_TEXT_MAX.unit,
      });
    if (form.versionCode.trim().length > SKU_TEXT_MAX.versionCode)
      errors.versionCode = t("shared.validation.textMaxLength", {
        max: SKU_TEXT_MAX.versionCode,
      });
    if (!form.brandId) errors.brandId = t("masterData.sku.errBrand");
    if (!form.categoryId) errors.categoryId = t("masterData.sku.errCategory");
    const selectedModel = catalogs.models.find(
      (model) => model.id === form.modelId,
    );
    if (!form.modelId) errors.modelId = t("masterData.sku.errModel");
    else if (selectedModel && !modelFitsBrand(selectedModel, form.brandId))
      errors.modelId = t("masterData.sku.errModelBrand");
    if (!form.powerSourceId)
      errors.powerSourceId = t("masterData.sku.errPowerSource");
    if (form.publishedToApp && form.status !== "ACTIVE") {
      errors.publishedToApp = t("masterData.sku.errPublishInactive");
    }
    Object.assign(errors, parseStockThresholds().errors);
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const applyMisaPrefill = (prefill: MisaPrefill) => {
    if (prefill.misa.existing_sku_id) {
      toast.error(
        copy(
          `Mã ${prefill.misa.amis_code} đã có SKU trên WMS.`,
          `Code ${prefill.misa.amis_code} already has a WMS SKU.`,
        ),
      );
      return;
    }
    setForm((current) => ({
      ...current,
      code: prefill.sku.sku_code,
      name: prefill.sku.sku_name ?? current.name,
      type: prefill.sku.sku_type,
      unit: prefill.sku.unit ?? current.unit,
      status: prefill.sku.status,
      publishedToApp:
        prefill.sku.status === "ACTIVE" ? current.publishedToApp : false,
      minStock:
        prefill.sku.min_stock === null
          ? current.minStock
          : String(prefill.sku.min_stock),
    }));
    setMisaSource(prefill.misa);
    setAccounting((current) =>
      accountingFormWithPrefill(current, prefill.accounting),
    );
    setFieldErrors((current) => ({
      ...current,
      code: "",
      name: "",
      unit: "",
    }));
    setMisaPickerOpen(false);
    if (!prefill.misa.unit_known && prefill.sku.unit) {
      toast.warning(
        copy(
          `Đơn vị "${prefill.sku.unit}" của MISA chưa có trong danh mục Đơn vị tính — hãy đồng bộ Đơn vị tính hoặc chọn lại.`,
          `MISA unit "${prefill.sku.unit}" is not in the unit catalog yet.`,
        ),
      );
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    const baseUnitId = catalogs.unitRefs?.find(
      (unit) =>
        unit.name.trim().toLowerCase() ===
        catalogUnitName(form.unit, catalogs.units).trim().toLowerCase(),
    )?.id;
    const accountingCheck = accountingInput(accounting, { baseUnitId });
    const accountingErrorCount = Object.keys(accountingCheck.errors).length;
    const skuValid = validateSkuForm();
    if (accountingErrorCount) {
      setFieldErrors((current) => ({
        ...current,
        ...accountingCheck.errors,
      }));
    }
    if (!skuValid || accountingErrorCount) return;
    const code = form.code.trim();
    const name = form.name.trim();
    // Đã qua validate nên chỉ còn lấy giá trị parse sẵn cho payload.
    const { minStock, maxStock } = parseStockThresholds();
    if (form.status === "INACTIVE" && editing?.status === "ACTIVE") {
      const confirmed = await confirmAction({
        title: t("masterData.sku.deactivateTitle"),
        content: t("masterData.sku.deactivateBody"),
        confirmText: t("masterData.sku.deactivateConfirm"),
      });
      if (!confirmed) return;
    }
    // Đã chốt (kế hoạch MISA §7 #3, #5): đổi tên/ĐVT hoặc giá/thuế của SKU đã
    // liên kết thì cảnh báo, vì API MISA không sửa được VTHH — kế toán phải sửa
    // tay trên AMIS.
    if (editing && misaLinkedCodes.length) {
      const changed = [
        name !== (editing.sku_name ?? editing.name ?? "").trim()
          ? copy("tên", "name")
          : "",
        (catalogUnitName(form.unit, catalogs.units) || "")
          .trim()
          .toLowerCase() !== (editing.unit ?? "").trim().toLowerCase()
          ? copy("đơn vị tính", "unit")
          : "",
        ...(accountingReady && accountingProfile
          ? pricingChanges(
              accountingFormFromProfile(accountingProfile),
              accounting,
            ).map((field) => copy(field.vi, field.en))
          : []),
      ].filter(Boolean);
      if (changed.length) {
        const confirmed = await confirmAction({
          title: copy(
            "Đổi thông tin SKU đã liên kết MISA?",
            "Change a SKU linked to MISA?",
          ),
          content: copy(
            `Bạn đổi ${changed.join(", ")} của SKU đã liên kết VTHH ${misaLinkedCodes.join(", ")}. MISA không đổi theo (API MISA không sửa được VTHH): kế toán cần sửa tay trên AMIS, nếu không SKU sẽ hiện "Lệch với MISA".`,
            `You are changing the ${changed.join(", ")} of a SKU linked to item ${misaLinkedCodes.join(", ")}. MISA will not follow (its API cannot edit items): accounting must edit it on AMIS, otherwise the SKU shows "Differs from MISA".`,
          ),
          confirmText: copy("Vẫn lưu", "Save anyway"),
        });
        if (!confirmed) return;
      }
    }

    const payload: SkuPayload = {
      code,
      name,
      sku_type: form.type,
      unit: catalogUnitName(form.unit, catalogs.units) || null,
      is_serial_tracked: form.serialTracked,
      status: form.status,
      published_to_app: form.publishedToApp,
      brand_id: form.brandId,
      category_id: form.categoryId,
      model_id: form.modelId,
      power_source_id: form.powerSourceId,
      package_variant_id: form.packageVariantId,
      version_code: form.versionCode.trim(),
      min_stock: minStock,
      max_stock: maxStock,
      ...(accountingReady ? { accounting: accountingCheck.input } : {}),
      ...(!editing && misaSource
        ? {
            misa: {
              connection: misaSource.connection,
              amis_id: misaSource.amis_id,
            },
          }
        : {}),
    };

    const pushTargets = misaPushTargets.filter(canPushTo);
    try {
      let savedId = "";
      if (editing) {
        savedId = editing.sku_id ?? editing.id ?? "";
        await updateMutation.mutateAsync({
          id: savedId,
          version: editing.version,
          payload,
        });
        toast.success(t("masterData.sku.updated"));
      } else {
        const created = await createMutation.mutateAsync(payload);
        savedId = created?.sku_id ?? "";
        toast.success(t("masterData.sku.created"));
      }
      setModalOpen(false);
      setEditing(null);
      if (!editing && misaSource) {
        // SKU vừa tạo từ VTHH: bỏ dòng đó khỏi tab "Có trên MISA, chưa có SKU".
        void refreshSkuMisa();
      }
      // Sau khi đóng form: chờ MISA (tới 120 giây) không giữ người dùng lại.
      void pushToMisa(savedId, pushTargets);
    } catch (error) {
      const normalized = normalizeError(error);
      const rawFieldErrors = extractFieldErrorsRaw(error);
      const codeError =
        rawFieldErrors?.code ??
        rawFieldErrors?.sku_code ??
        rawFieldErrors?.skuCode;
      const duplicateCode =
        /^(SKU_CODE_DUPLICATE|SKU_CODE_ALREADY_EXISTS|SKU_ALREADY_EXISTS|DUPLICATE_CODE)$/i.test(
          normalized.code ?? "",
        ) ||
        (normalized.status === 422 &&
          Boolean(
            codeError &&
            /tồn tại|trùng|already.*(?:exist|taken)|unique|已存在|重复|已被.*(?:使用|占用)/i.test(
              codeError,
            ),
          ));
      if (duplicateCode) {
        const validation =
          normalized.status === 422 && codeError
            ? resolveFormErrors(error, [
                ...SKU_FORM_FIELDS,
                "sku_code",
                "skuCode",
              ])
            : { fieldErrors: {}, message: null };
        const otherFieldErrors = Object.fromEntries(
          Object.entries(validation.fieldErrors).filter(
            ([field]) => !["code", "sku_code", "skuCode"].includes(field),
          ),
        );
        setMutationNotice(null);
        setFormError(validation.message ?? "");
        setFieldErrors((current) => ({
          ...current,
          ...otherFieldErrors,
          code: t("masterData.sku.errDuplicateCode"),
        }));
        requestAnimationFrame(() =>
          document.getElementById("sku-code")?.focus(),
        );
        return;
      }
      if (!editing) {
        const transportCode =
          typeof error === "object" && error !== null && "code" in error
            ? String(error.code)
            : "";
        const outcomeUnknown = [
          "ECONNABORTED",
          "ETIMEDOUT",
          "ERR_NETWORK",
        ].includes(transportCode);
        const duplicate =
          normalized.status === 409 &&
          /DUPLICATE|ALREADY_EXISTS|SKU_CODE/i.test(normalized.code ?? "");
        setMutationNotice({
          kind: outcomeUnknown ? "unknown" : duplicate ? "duplicate" : "failed",
          code,
          message: outcomeUnknown ? undefined : getMutationErrorMessage(error),
        });
      }
      if (
        normalizeError(error).code === "SKU_IDENTITY_IMMUTABLE_AFTER_STOCK" &&
        editing
      ) {
        setForm((current) => ({
          ...current,
          code: editing.sku_code ?? editing.code ?? current.code,
          serialTracked: Boolean(editing.is_serial_tracked),
        }));
      }
      // Lỗi nào gắn được vào ô nhập thì hiện ngay dưới ô đó (vd mã SKU trùng),
      // banner chỉ giữ phần không thuộc ô nào — trước đây mọi lỗi đều bị dồn
      // vào banner nên người dùng chỉ thấy "Dữ liệu gửi lên không hợp lệ".
      const { fieldErrors: serverFieldErrors, message } = resolveFormErrors(
        error,
        [...SKU_FORM_FIELDS, ...ACCOUNTING_ERROR_FIELDS],
      );
      setFieldErrors((current) => ({ ...current, ...serverFieldErrors }));
      toast.error(getMutationErrorMessage(error));
      setFormError(message ?? "");
    }
  };

  const perPageOptions = MVP_PAGE_SIZE_OPTIONS.includes(
    perPage as (typeof MVP_PAGE_SIZE_OPTIONS)[number],
  )
    ? MVP_PAGE_SIZE_OPTIONS
    : [...MVP_PAGE_SIZE_OPTIONS, perPage].sort((a, b) => a - b);

  const hasFilters = Boolean(
    keyword.trim() ||
    status ||
    type ||
    brandId ||
    informationStatus ||
    misaState,
  );
  const resetFilters = () => {
    setKeyword("");
    setStatus("");
    setType("");
    setBrandId("");
    setInformationStatus("");
    setMisaState("");
    clearPendingInfoLink();
    setPage(1);
  };
  const refreshList = () => {
    void query.refetch();
    setOverviewRefreshKey((current) => current + 1);
  };
  const listUnavailable =
    !query.isLoading && rows.length === 0 && Boolean(query.error || offline);
  const listErrorStatus = query.error
    ? normalizeError(query.error).status
    : undefined;

  const informationFilter = (
    <UiSelect
      aria-label={copy(
        "Lọc mức độ hoàn thiện thông tin",
        "Filter information completeness",
      )}
      value={informationStatus}
      onChange={(value) => {
        setInformationStatus(value as "PENDING" | "COMPLETE" | "");
        clearPendingInfoLink();
        setPage(1);
      }}
      placeholder={copy("Thông tin: Tất cả", "Information: All")}
      fullWidth
      menuClassName="hn-sku-menu"
      options={[
        {
          value: "PENDING",
          label: copy(
            "Thông tin: Chờ hoàn thiện",
            "Information: Pending details",
          ),
        },
        {
          value: "COMPLETE",
          label: copy("Thông tin: Đầy đủ", "Information: Complete"),
        },
      ]}
    />
  );
  // Ô MISA thay chỗ ô "Thông tin" (kế hoạch MISA §4.4). Ô "Thông tin" chỉ còn
  // hiện khi đến từ link "SKU chờ hoàn thiện" của Dashboard, để bỏ lọc được.
  const misaFilter = (
    <UiSelect
      aria-label={copy("Lọc theo liên kết MISA", "Filter by MISA link")}
      value={misaState}
      onChange={(value) => {
        setMisaState(value as SkuMisaFilter | "");
        setPage(1);
      }}
      placeholder={copy("MISA: Tất cả", "MISA: All")}
      fullWidth
      menuClassName="hn-sku-menu"
      options={skuMisaFilterOptions(copy)}
    />
  );
  const typeFilter = (
    <UiSelect
      aria-label={t("masterData.sku.typeFilterAria")}
      value={type}
      onChange={(value) => {
        setType(value as SkuType | "");
        setPage(1);
      }}
      placeholder={copy("Loại hàng: Tất cả", "Type: All")}
      fullWidth
      menuClassName="hn-sku-menu"
      options={[
        {
          value: "PRODUCT",
          label: copy("Loại hàng: Sản phẩm", "Type: Product"),
        },
        {
          value: "COMPONENT",
          label: copy("Loại hàng: Linh kiện", "Type: Component"),
        },
      ]}
    />
  );

  return (
    <>
      {linkedSkuId ? (
        <SkuDetailDeepLink
          key={linkedSkuId}
          skuId={linkedSkuId}
          refreshKey={linkedSkuRefreshKey}
          onResolved={resolveLinkedSku}
          onDismiss={closeSkuDetail}
        />
      ) : null}
      <div
        className="hn-mvp-source-screen hn-sku-screen"
        data-mvp-screen="MST-01"
        data-list-state={
          listUnavailable
            ? "unavailable"
            : query.isLoading
              ? "loading"
              : "ready"
        }
        data-system-error={
          (listUnavailable &&
            [403, 404, 500, 503].includes(listErrorStatus ?? 0)) ||
          undefined
        }
      >
        {confirmDialog}
        <header className="hn-sku-header">
          <div>
            <h1>{copy("Danh sách SKU", "SKU list")}</h1>
          </div>
          <div className="hn-sku-header-actions">
            <button
              type="button"
              className="hn-sku-overview-toggle"
              aria-label={copy("Thống kê SKU", "SKU summary")}
              title={copy("Thống kê SKU", "SKU summary")}
              aria-expanded={overviewOpen}
              aria-controls="hn-sku-overview-content"
              onClick={() => {
                const nextOpen = !overviewOpen;
                setOverviewOpen(nextOpen);
                try {
                  window.sessionStorage.setItem(
                    "hn-sku-overview-open",
                    String(nextOpen),
                  );
                } catch {
                  // The toggle remains usable when browser storage is unavailable.
                }
              }}
            >
              <BarChartOutlined aria-hidden="true" />
            </button>
            <SkuMisaSyncButton canManage={canManage} offline={offline} />
            {canManage ? (
              <>
                <ActionButton
                  kind="import"
                  className="hn-sku-import-button"
                  onClick={() => setImportModalOpen(true)}
                >
                  {t("masterData.sku.importExcel")}
                </ActionButton>
                <ActionButton
                  kind="create"
                  className="hn-sku-primary"
                  onClick={openCreate}
                  disabled={offline || query.isLoading}
                >
                  {t("masterData.sku.create")}
                </ActionButton>
              </>
            ) : (
              <span className="hn-sku-readonly">
                {copy("Chỉ xem", "Read only")}
              </span>
            )}
          </div>
        </header>
        <section className="hn-sku-panel" hidden={!overviewOpen}>
          <div className="hn-sku-panel-heading">
            {copy("Thống kê SKU", "SKU summary")}
          </div>
          <div id="hn-sku-overview-content">
            <SkuListOverview refreshKey={overviewRefreshKey} />
          </div>
        </section>
        {misaTabEnabled ? (
          <div className="hn-sku-tabs">
            <UiTabs
              value={skuTab}
              onChange={(key) => setSkuTab(key as "skus" | "misa")}
              aria-label={copy("Nguồn danh sách", "List source")}
              items={[
                {
                  key: "skus",
                  label: `${copy("Danh sách SKU", "SKU list")} (${pagination.total.toLocaleString(
                    language === "vi" ? "vi-VN" : "en-US",
                  )})`,
                },
                {
                  key: "misa",
                  label: `${copy("Có trên MISA, chưa có SKU", "On MISA, no SKU yet")}${
                    misaUnlinkedCount === undefined
                      ? ""
                      : ` (${misaUnlinkedCount.toLocaleString(
                          language === "vi" ? "vi-VN" : "en-US",
                        )})`
                  }`,
                },
              ]}
            />
          </div>
        ) : null}
        {showMisaTab ? (
          <SkuMisaUnlinkedPanel
            offline={offline}
            onCreateFrom={(source) => void createFromMisa(source)}
            onCreated={refreshList}
          />
        ) : null}
        <section
          className="hn-sku-search-panel"
          hidden={showMisaTab}
          aria-label={copy("Tìm kiếm và lọc SKU", "Search and filter SKUs")}
        >
          <div
            className="hn-sku-search-bar"
            data-information-in-panel={informationInPanel || undefined}
            data-type-in-panel={typeInPanel || undefined}
          >
            <UiTextField
              id="sku-list-search"
              value={keyword}
              onChange={(event) => {
                setKeyword(event.target.value);
                setPage(1);
              }}
              placeholder={copy(
                "Tìm mã SKU, tên hàng, thương hiệu...",
                "Search SKU code, name, brand...",
              )}
              slotProps={{
                htmlInput: { "aria-label": t("masterData.sku.searchAria") },
                input: {
                  startAdornment: (
                    <SearchOutlined className="hn-sku-search-icon" />
                  ),
                },
              }}
              fullWidth
            />
            {typeInPanel ? null : typeFilter}
            <UiSelect
              aria-label={t("masterData.status.filterAria")}
              value={status}
              onChange={(value) => {
                setStatus(value as MasterStatus | "");
                setPage(1);
              }}
              placeholder={copy("Trạng thái: Tất cả", "Status: All")}
              fullWidth
              menuClassName="hn-sku-menu"
              options={[
                ...statusOptions(t).map((option) => ({
                  ...option,
                  label: `${copy("Trạng thái", "Status")}: ${option.label}`,
                })),
              ]}
            />
            {!informationInPanel ? misaFilter : null}
            <button
              type="button"
              className="hn-sku-more-filters"
              aria-expanded={filtersOpen}
              aria-controls="hn-sku-filters-content"
              onClick={() => setFiltersOpen((current) => !current)}
            >
              <FilterOutlined aria-hidden="true" />
              {copy("Bộ lọc", "Filters")}
            </button>
            {hasFilters ? (
              <button
                type="button"
                className="hn-sku-clear-filters"
                onClick={resetFilters}
              >
                {copy("Xóa lọc", "Clear filters")}
              </button>
            ) : null}
          </div>
          <div
            id="hn-sku-filters-content"
            className="hn-sku-extra-filters"
            hidden={!filtersOpen}
          >
            {typeInPanel ? (
              <div className="hn-sku-filter">{typeFilter}</div>
            ) : null}
            {informationInPanel ? (
              <div className="hn-sku-filter">{misaFilter}</div>
            ) : null}
            {informationStatus ? (
              <div className="hn-sku-filter">{informationFilter}</div>
            ) : null}
            <div className="hn-sku-filter">
              <UiSelect
                aria-label={t("masterData.sku.brandFilterAria")}
                value={brandId}
                disabled={catalogsQuery.isLoading}
                onChange={(value) => {
                  setBrandId(value);
                  setPage(1);
                }}
                placeholder={copy("Hãng: Tất cả", "Brand: All")}
                fullWidth
                menuClassName="hn-sku-menu"
                options={brands.map((brand) => ({
                  value: brand.id,
                  label: `${copy("Hãng", "Brand")}: ${brand.name || brand.code}`,
                }))}
              />
            </div>
          </div>
        </section>
        <SkuListMutationNotice
          notice={mutationNotice}
          onDismiss={() => setMutationNotice(null)}
          onRetry={() => {
            setModalOpen(true);
            setMutationNotice(null);
          }}
          onCheck={() => {
            resetFilters();
            setKeyword(mutationNotice?.code ?? "");
            setMutationNotice(null);
          }}
        />
        {showMisaTab ? null : (
          <SkuListNotice
            error={query.error}
            loading={query.isLoading}
            refreshing={query.isFetching && !query.isLoading}
            hasRows={rows.length > 0}
            hasFilters={hasFilters}
            offline={offline}
            readonly={!canManage}
            onRetry={refreshList}
            onReset={resetFilters}
            onCreate={canManage ? openCreate : undefined}
            updatedAt={query.dataUpdatedAt}
          />
        )}

        {importModalOpen ? (
          <SkuImportModal
            open={importModalOpen}
            canImport={canManage}
            onClose={() => setImportModalOpen(false)}
            onImported={refreshList}
          />
        ) : null}

        <section
          className="hn-sku-list-card"
          hidden={showMisaTab}
          aria-label={copy("Bảng danh sách SKU", "SKU list table")}
        >
          <div
            className="hn-sku-table-scroll"
            role="region"
            aria-label={copy(
              "Bảng danh sách SKU, cuộn ngang để xem đầy đủ",
              "SKU table, scroll horizontally to view all columns",
            )}
            tabIndex={0}
            aria-busy={query.isLoading}
          >
            <table className="sku-table">
              <thead>
                <tr>
                  <th className="stt-col">#</th>
                  <SortableTh
                    label="SKU"
                    sortKey="skuCode"
                    sortState={sortState}
                    onSort={requestSort}
                  />
                  <SortableTh
                    label={t("masterData.sku.colType")}
                    sortKey="type"
                    sortState={sortState}
                    onSort={requestSort}
                  />
                  <th scope="col">{copy("Đơn vị", "Unit")}</th>
                  <SortableTh
                    label={copy("Hãng / Nhóm", "Brand / Category")}
                    sortKey="brand"
                    sortState={sortState}
                    onSort={requestSort}
                  />
                  <th scope="col">MISA</th>
                  <th scope="col">{copy("Khuyến mại", "Promotions")}</th>
                  <SortableTh
                    label={t("masterData.status.label")}
                    sortKey="status"
                    sortState={sortState}
                    onSort={requestSort}
                    sortType="value"
                  />
                  <th aria-label={t("masterData.common.actionsAria")} />
                </tr>
              </thead>
              <tbody>
                {query.isLoading ? (
                  <tr>
                    <td colSpan={9} className="muted">
                      <SkuListEmptyState
                        loading
                        hasRows={false}
                        hasFilters={hasFilters}
                        offline={offline}
                        refreshing={false}
                        readonly={!canManage}
                        onRetry={refreshList}
                        onReset={resetFilters}
                      />
                    </td>
                  </tr>
                ) : sortedRows.length > 0 ? (
                  sortedRows.map((record) => {
                    const recordId = record.sku_id ?? record.id ?? "";
                    const missingFields = [
                      !record.brand_id && copy("Hãng", "Brand"),
                      !record.category_id && copy("Nhóm hàng", "Category"),
                      !record.model_id && copy("Dòng sản phẩm", "Model"),
                    ].filter(Boolean);
                    return (
                      <tr
                        key={recordId}
                        data-clickable="true"
                        data-status={record.status}
                        tabIndex={0}
                        onClick={(event) => {
                          if (
                            event.target instanceof Element &&
                            event.target.closest(
                              "a, button, input, select, textarea, [role='button']",
                            )
                          ) {
                            return;
                          }
                          openSku(record);
                        }}
                        onKeyDown={(event) => {
                          if (event.target !== event.currentTarget) return;
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            openSku(record);
                          }
                        }}
                        data-created={
                          (mutationNotice?.kind === "success" &&
                            mutationNotice.code ===
                              (record.sku_code ?? record.code)) ||
                          undefined
                        }
                      >
                        <td className="stt-col">
                          {mvpRowNumber(page, perPage, originalIndexOf(record))}
                        </td>
                        <td className="name-col">
                          <div className="hn-sku-cell">
                            <div className="hn-sku-cell-text">
                              <TruncatedText lines={1} maxWidth={380}>
                                <SkuLink
                                  id={record.sku_id ?? undefined}
                                  code={record.sku_code ?? record.code ?? ""}
                                />
                              </TruncatedText>
                              <TruncatedText
                                lines={2}
                                maxWidth={380}
                                className="muted"
                              >
                                {record.sku_name ?? record.name ?? ""}
                              </TruncatedText>
                            </div>
                          </div>
                        </td>
                        <td>{skuTypeLabel(record.sku_type, t)}</td>
                        <td>{record.unit?.trim() || EMPTY_TEXT}</td>
                        <td>
                          <div className="hn-sku-brand-category">
                            <span>{refLabel(brandIndex, record.brand_id)}</span>
                            <span>
                              {refLabel(categoryIndex, record.category_id)}
                            </span>
                          </div>
                        </td>
                        <td className="misa-col">
                          <SkuMisaBadges
                            links={misaLinksQuery.data?.[recordId]}
                            loading={misaLinksQuery.isLoading}
                          />
                        </td>
                        <td>
                          {promotionCountsQuery.data?.[recordId] ? (
                            <span className="promo-count">
                              {copy(
                                `${promotionCountsQuery.data[recordId]} chương trình`,
                                `${promotionCountsQuery.data[recordId]} programs`,
                              )}
                            </span>
                          ) : (
                            <span className="muted">{EMPTY_TEXT}</span>
                          )}
                        </td>
                        <td>
                          <div className="hn-sku-information-status">
                            <UiStatusBadge
                              className="hn-sku-usage-status"
                              tone={masterStatusTone(record.status)}
                              label={masterStatusLabel(record.status, t)}
                            />
                            {missingFields.length > 0 ? (
                              <UiStatusBadge
                                tone="warning"
                                label={copy(
                                  "Chờ hoàn thiện",
                                  "Pending details",
                                )}
                              />
                            ) : null}
                            {missingFields.length > 0 ? (
                              <span className="hn-sku-missing-fields">
                                {copy("Thiếu", "Missing")}:{" "}
                                {missingFields.join(", ")}
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="actions-col">
                          <button
                            type="button"
                            className="hn-sku-detail-link"
                            aria-label={
                              canManage
                                ? copy("Sửa SKU", "Edit SKU")
                                : copy("Xem chi tiết", "View details")
                            }
                            onClick={() => openSku(record)}
                          >
                            <svg
                              aria-hidden="true"
                              width="18"
                              height="18"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.8"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M5 12h14m-6-6 6 6-6 6" />
                            </svg>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={9} className="muted">
                      <SkuListEmptyState
                        error={query.error}
                        loading={false}
                        hasRows={false}
                        hasFilters={hasFilters}
                        offline={offline}
                        refreshing={false}
                        readonly={!canManage}
                        onRetry={refreshList}
                        onReset={resetFilters}
                        onCreate={canManage ? openCreate : undefined}
                      />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="hn-sku-pagination">
            <div className="hn-sku-page-info">
              <span>
                {copy("Hiển thị", "Showing")}{" "}
                {pagination.total ? (pagination.current - 1) * perPage + 1 : 0}–
                {Math.min(pagination.current * perPage, pagination.total)} /{" "}
                {pagination.total.toLocaleString(
                  language === "vi"
                    ? "vi-VN"
                    : language === "zh"
                      ? "zh-CN"
                      : "en-US",
                )}{" "}
                SKU
              </span>
              <UiSelect
                kind="page-size"
                aria-label={t("masterData.common.pageSizeAria")}
                value={perPage}
                onChange={(value) => {
                  setPerPage(Number(value));
                  setPage(1);
                }}
                menuClassName="hn-sku-menu"
                options={perPageOptions.map((size) => ({
                  value: size,
                  label: t("shared.table.perPage", { size }),
                }))}
              />
            </div>
            <UiPagination
              page={pagination.current}
              pageSize={perPage}
              total={pagination.total}
              onPageChange={setPage}
              showTotal={false}
              disabled={query.isLoading}
            />
          </div>
        </section>

        <Drawer
          className="hn-sku-detail-drawer"
          anchor="right"
          open={Boolean(viewing)}
          onClose={closeSkuDetail}
          slotProps={{
            paper: {
              "aria-label": t("masterData.sku.detailTitle"),
            },
          }}
        >
          <div className="hn-sku-detail-shell">
            <header className="hn-sku-detail-top">
              <strong>{t("masterData.sku.detailTitle")}</strong>
              <ActionIconButton
                kind="close"
                label={t("common.close")}
                onClick={closeSkuDetail}
              />
            </header>
            {viewing ? (
              <>
                <div className="hn-sku-detail-body">
                  <section className="hn-sku-detail-intro">
                    <div className="hn-sku-detail-identity">
                      <SkuThumbnail
                        url={viewing.image_url}
                        name={viewing.sku_name ?? viewing.name}
                        size={52}
                      />
                      <div>
                        <h2>{viewing.sku_code ?? viewing.code}</h2>
                        <p>{viewing.sku_name ?? viewing.name}</p>
                      </div>
                    </div>
                    <div className="hn-sku-detail-badges">
                      <UiStatusBadge
                        tone={masterStatusTone(viewing.status)}
                        label={masterStatusLabel(viewing.status, t)}
                      />
                      <UiStatusBadge
                        tone={viewing.published_to_app ? "success" : "warning"}
                        label={
                          viewing.published_to_app
                            ? t("masterData.sku.publishedBadge")
                            : t("masterData.sku.unpublishedBadge")
                        }
                      />
                    </div>
                  </section>
                  <section className="hn-sku-detail-section">
                    <h3>{copy("THÔNG TIN CƠ BẢN", "BASIC INFORMATION")}</h3>
                    <dl className="hn-sku-detail-grid">
                      {[
                        [
                          t("masterData.sku.colType"),
                          skuTypeLabel(viewing.sku_type, t),
                        ],
                        [
                          t("masterData.sku.fieldUnit"),
                          viewing.unit || EMPTY_TEXT,
                        ],
                        [
                          t("masterData.sku.colBrand"),
                          refLabel(brandIndex, viewing.brand_id),
                        ],
                        [
                          t("masterData.sku.colCategory"),
                          refLabel(categoryIndex, viewing.category_id),
                        ],
                        [
                          copy("Dòng sản phẩm (Model)", "Model"),
                          refLabel(modelIndex, viewing.model_id),
                        ],
                        [
                          t("masterData.sku.fieldPowerSource"),
                          viewing.power_source_id
                            ? refLabel(
                                powerSourceIndex,
                                viewing.power_source_id,
                              )
                            : viewing.power_or_voltage || EMPTY_TEXT,
                        ],
                        [
                          t("masterData.sku.fieldPackaging"),
                          viewing.package_variant_id
                            ? refLabel(
                                packageVariantIndex,
                                viewing.package_variant_id,
                              )
                            : viewing.package_variant || EMPTY_TEXT,
                        ],
                        [
                          t("masterData.sku.fieldVersion"),
                          viewing.version_code || EMPTY_TEXT,
                        ],
                      ].map(([label, value]) => (
                        <div key={label}>
                          <dt>{label}</dt>
                          <dd>{value}</dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                  <section className="hn-sku-detail-section">
                    <h3>
                      {copy("QUẢN LÝ & VẬN HÀNH", "MANAGEMENT & OPERATIONS")}
                    </h3>
                    <dl className="hn-sku-detail-grid">
                      {[
                        [
                          t("masterData.sku.colMinStock"),
                          stockThresholdLabel(viewing.min_stock),
                        ],
                        [
                          t("masterData.sku.colMaxStock"),
                          stockThresholdLabel(viewing.max_stock),
                        ],
                        [
                          t("masterData.sku.fieldSerialTracked"),
                          viewing.is_serial_tracked
                            ? t("masterData.sku.yes")
                            : t("masterData.sku.no"),
                        ],
                        [
                          t("masterData.sku.colPvApp"),
                          viewing.published_to_app
                            ? t("masterData.sku.publishedBadge")
                            : t("masterData.sku.unpublishedBadge"),
                        ],
                      ].map(([label, value]) => (
                        <div key={label}>
                          <dt>{label}</dt>
                          <dd>{value}</dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                  <SkuWarehouseStockLevels
                    skuId={viewing.sku_id}
                    canManage={canManage}
                    copy={copy}
                  />
                </div>
                <footer className="hn-sku-detail-footer">
                  {canPublish ? (
                    <ActionButton
                      kind={viewing.published_to_app ? "unpublish" : "publish"}
                      className="hn-sku-detail-publish"
                      disabled={
                        publishMutation.isPending ||
                        (!viewing.published_to_app &&
                          viewing.status !== "ACTIVE")
                      }
                      title={
                        !viewing.published_to_app && viewing.status !== "ACTIVE"
                          ? t("masterData.sku.errPublishInactive")
                          : undefined
                      }
                      onClick={() => void togglePublish(viewing)}
                    >
                      {viewing.published_to_app
                        ? t("masterData.sku.unpublishConfirm")
                        : t("masterData.sku.publishConfirm")}
                    </ActionButton>
                  ) : null}
                  {canManage ? (
                    <ActionButton
                      kind="edit"
                      onClick={() => {
                        closeSkuDetail();
                        openEdit(viewing);
                      }}
                    >
                      {copy("Chỉnh sửa", "Edit")}
                    </ActionButton>
                  ) : null}
                  <ActionButton kind="close" onClick={closeSkuDetail}>
                    {copy("Đóng chi tiết", "Close details")}
                  </ActionButton>
                </footer>
              </>
            ) : null}
          </div>
        </Drawer>

        <MisaItemPickerDialog
          open={misaPickerOpen}
          onClose={() => setMisaPickerOpen(false)}
          onPick={applyMisaPrefill}
        />
        <Drawer
          className={
            formExpanded
              ? "hn-sku-form-drawer hn-sku-form-drawer--expanded"
              : "hn-sku-form-drawer"
          }
          anchor="right"
          open={modalOpen}
          onClose={guardBackdropClose(close)}
          slotProps={{
            paper: {
              // Mở rộng: chừa đúng phần thanh bên (300px khi ghim, 76px khi thu).
              style: {
                "--hn-sku-form-expanded-width": `calc(100vw - ${sidebarPinned ? 300 : 76}px)`,
              } as CSSProperties,
              "aria-label": editing
                ? t("masterData.sku.dialogEdit")
                : t("masterData.sku.dialogCreate"),
            },
          }}
        >
          <button
            type="button"
            className="hn-sku-form-expand"
            aria-pressed={formExpanded}
            title={
              formExpanded
                ? copy("Thu nhỏ form", "Shrink form")
                : copy("Mở rộng form", "Expand form")
            }
            onClick={() => setFormExpanded((current) => !current)}
          >
            <span className="hn-sku-form-expand-chevron" aria-hidden="true">
              ❮
            </span>
            <span className="hn-sku-form-expand-text">
              {formExpanded
                ? copy("Thu nhỏ", "Shrink")
                : copy("Mở rộng", "Expand")}
            </span>
          </button>
          <div className="hn-sku-form-shell">
            <header className="hn-sku-form-header">
              <strong>
                {editing
                  ? t("masterData.sku.dialogEdit")
                  : t("masterData.sku.dialogCreate")}
              </strong>
              {misaHeadChip ? (
                <span
                  className={`hn-sku-form-chip hn-sku-form-chip--${misaHeadChip.tone}`}
                >
                  {misaHeadChip.label}
                </span>
              ) : null}
              <ActionIconButton
                kind="close"
                label={t("common.close")}
                onClick={close}
                disabled={isSaving}
              />
            </header>
            <div className="hn-sku-misa-strip">
              <span className="hn-sku-misa-strip-title">MISA AMIS</span>
              {misaSource ? (
                <span className="hn-sku-misa-strip-text">
                  {copy("Lấy từ VTHH", "From item")}{" "}
                  <b>{misaSource.amis_code}</b> ({misaSource.connection}) ·{" "}
                  {copy("lưu xong sẽ liên kết luôn", "will be linked on save")}
                </span>
              ) : editing ? (
                misaLinksQuery.isLoading ? (
                  <span className="hn-sku-misa-strip-text">…</span>
                ) : misaLinkedCodes.length ? (
                  <span className="hn-sku-misa-strip-text">
                    {copy("Đã liên kết VTHH", "Linked to item")}{" "}
                    <b>{misaLinkedCodes.join(", ")}</b>.{" "}
                    {copy(
                      "Mã SKU bị khóa; đổi tên sẽ cảnh báo trước khi lưu.",
                      "The SKU code is locked; renaming asks for confirmation before saving.",
                    )}
                  </span>
                ) : editingMisaLinks.length ? null : (
                  <span className="hn-sku-misa-strip-text">
                    {copy(
                      "Chưa liên kết VTHH trên MISA.",
                      "Not linked to a MISA item.",
                    )}
                  </span>
                )
              ) : (
                <span className="hn-sku-misa-strip-text">
                  {copy(
                    "Có sẵn trên MISA? Lấy về để tự điền và liên kết, tránh tạo trùng mã.",
                    "Already on MISA? Pick it to fill the form and link it, avoiding a duplicate code.",
                  )}
                </span>
              )}
              {editing && misaLinksNeedAttention ? (
                <SkuMisaBadges links={editingMisaLinks} />
              ) : null}
              {editing ? (
                <>
                  {editingMisaLinks
                    .filter((link) => link.state === "FAILED")
                    .map((link) => (
                      <span
                        key={link.connection}
                        className="hn-sku-misa-strip-failed"
                      >
                        <span className="hn-sku-misa-strip-error">
                          {link.last_error}
                        </span>
                        {canPushTo(link.connection) ? (
                          <button
                            type="button"
                            className="hn-sku-misa-strip-action"
                            disabled={
                              isSaving || pushMutation.isPending || offline
                            }
                            onClick={() =>
                              void pushToMisa(editingId, [link.connection])
                            }
                          >
                            {copy(
                              `Gửi lại ${link.connection}`,
                              `Resend ${link.connection}`,
                            )}
                          </button>
                        ) : null}
                      </span>
                    ))}
                </>
              ) : null}
              {!editing ? (
                misaSource ? (
                  <button
                    type="button"
                    className="hn-sku-misa-strip-action"
                    disabled={isSaving}
                    onClick={() => setMisaSource(null)}
                  >
                    {copy("Bỏ liên kết", "Unlink")}
                  </button>
                ) : (
                  <ActionButton
                    kind="download"
                    className="hn-sku-misa-strip-pick"
                    disabled={isSaving || offline}
                    onClick={() => setMisaPickerOpen(true)}
                  >
                    {copy("Lấy từ MISA", "Pick from MISA")}
                  </ActionButton>
                )
              ) : null}
            </div>
            <div className="hn-sku-form-body">
              <form id="sku-master-form" onSubmit={submit} noValidate>
                <div className="hn-sku-form-main">
                  {formError ? (
                    <Box sx={{ mb: "14px" }}>
                      <UiAlert tone="error">{formError}</UiAlert>
                    </Box>
                  ) : null}
                  <div className="hn-sku-form-grid">
                    <div>
                      <UiTextField
                        id="sku-code"
                        slotProps={{
                          htmlInput: { maxLength: SKU_TEXT_MAX.code },
                        }}
                        label={t("masterData.sku.fieldCode")}
                        required
                        fullWidth
                        value={form.code}
                        onChange={(event) => {
                          const value = event.target.value;
                          setForm((current) => ({ ...current, code: value }));
                          setFieldErrors((current) =>
                            current.code ? { ...current, code: "" } : current,
                          );
                        }}
                        disabled={
                          isSaving || identityLocked || codeManagedByMisa
                        }
                        error={Boolean(fieldErrors.code)}
                        helperText={
                          fieldErrors.code ||
                          (identityLocked
                            ? t("masterData.sku.codeLockedHint")
                            : codeManagedByMisa
                              ? copy(
                                  "Mã theo VTHH trên MISA, không sửa được.",
                                  "Code follows the MISA item and cannot be changed.",
                                )
                              : undefined)
                        }
                      />
                      {!editing && !misaSource && canManage ? (
                        <MisaCodeSuggestion
                          code={form.code}
                          onPick={applyMisaPrefill}
                        />
                      ) : null}
                    </div>
                    <UiTextField
                      id="sku-name"
                      slotProps={{
                        htmlInput: { maxLength: SKU_TEXT_MAX.name },
                      }}
                      label={t("masterData.sku.fieldName")}
                      required
                      fullWidth
                      value={form.name}
                      onChange={(event) => {
                        const value = event.target.value;
                        setForm((current) => ({ ...current, name: value }));
                        setFieldErrors((current) =>
                          current.name ? { ...current, name: "" } : current,
                        );
                      }}
                      disabled={isSaving}
                      error={Boolean(fieldErrors.name)}
                      helperText={fieldErrors.name}
                    />
                    <UiTextField
                      id="sku-type"
                      select
                      label={t("masterData.sku.fieldSkuType")}
                      fullWidth
                      disabled={isSaving}
                      value={form.type}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          type: event.target.value as SkuType,
                        }))
                      }
                    >
                      <MenuItem value="PRODUCT">
                        {t("masterData.sku.typeProduct")}
                      </MenuItem>
                      <MenuItem value="COMPONENT">
                        {t("masterData.sku.typeComponent")}
                      </MenuItem>
                    </UiTextField>
                    {catalogs.units ? (
                      <SkuUnitSelect
                        value={form.unit}
                        units={catalogs.units}
                        disabled={isSaving}
                        error={fieldErrors.unit}
                        onChange={(value) => {
                          setForm((current) => ({
                            ...current,
                            unit: value,
                          }));
                          setFieldErrors((current) =>
                            current.unit ? { ...current, unit: "" } : current,
                          );
                        }}
                      />
                    ) : (
                      <UiTextField
                        id="sku-unit"
                        slotProps={{
                          htmlInput: { maxLength: SKU_TEXT_MAX.unit },
                        }}
                        label={t("masterData.sku.fieldUnit")}
                        fullWidth
                        value={form.unit}
                        onChange={(event) => {
                          const value = event.target.value;
                          setForm((current) => ({
                            ...current,
                            unit: value,
                          }));
                          setFieldErrors((current) =>
                            current.unit ? { ...current, unit: "" } : current,
                          );
                        }}
                        disabled={isSaving}
                        error={Boolean(fieldErrors.unit)}
                        helperText={fieldErrors.unit}
                      />
                    )}
                    <SkuCatalogSelect
                      id="sku-brand"
                      label={t("masterData.sku.colBrand")}
                      required
                      value={form.brandId}
                      options={catalogs.brands}
                      disabled={isSaving}
                      error={fieldErrors.brandId}
                      onChange={(value) => {
                        setForm((current) => {
                          const model = catalogs.models.find(
                            (row) => row.id === current.modelId,
                          );
                          return {
                            ...current,
                            brandId: value,
                            // Đổi hãng thì bỏ dòng sản phẩm của hãng cũ.
                            modelId:
                              model && !modelFitsBrand(model, value)
                                ? ""
                                : current.modelId,
                          };
                        });
                        setFieldErrors((current) =>
                          current.brandId || current.modelId
                            ? { ...current, brandId: "", modelId: "" }
                            : current,
                        );
                      }}
                    />
                    <SkuCatalogSelect
                      id="sku-category"
                      label={t("masterData.sku.colCategory")}
                      required
                      value={form.categoryId}
                      options={catalogs.categories}
                      disabled={isSaving}
                      error={fieldErrors.categoryId}
                      onChange={(value) => {
                        setForm((current) => ({
                          ...current,
                          categoryId: value,
                        }));
                        setFieldErrors((current) =>
                          current.categoryId
                            ? { ...current, categoryId: "" }
                            : current,
                        );
                      }}
                    />
                    <SkuCatalogSelect
                      id="sku-model"
                      label={t("masterData.catalog.model")}
                      required
                      value={form.modelId}
                      options={modelOptions}
                      disabled={isSaving}
                      error={fieldErrors.modelId}
                      onChange={(value) => {
                        // Chọn dòng trước khi có hãng: điền hãng theo dòng.
                        // Hãng đã ngừng sử dụng thì để người dùng tự chọn.
                        const modelBrandId = catalogs.models.find(
                          (row) => row.id === value,
                        )?.brandId;
                        const fillBrandId =
                          !form.brandId &&
                          catalogs.brands.some((row) => row.id === modelBrandId)
                            ? (modelBrandId ?? "")
                            : "";
                        setForm((current) => ({
                          ...current,
                          modelId: value,
                          brandId: current.brandId || fillBrandId,
                        }));
                        setFieldErrors((current) =>
                          current.modelId || (fillBrandId && current.brandId)
                            ? {
                                ...current,
                                modelId: "",
                                brandId: fillBrandId ? "" : current.brandId,
                              }
                            : current,
                        );
                      }}
                    />
                    <SkuCatalogSelect
                      id="sku-power-source"
                      label={t("masterData.sku.fieldPowerSource")}
                      required
                      value={form.powerSourceId}
                      options={catalogs.powerSources}
                      disabled={isSaving}
                      error={fieldErrors.powerSourceId}
                      onChange={(value) => {
                        setForm((current) => ({
                          ...current,
                          powerSourceId: value,
                        }));
                        setFieldErrors((current) =>
                          current.powerSourceId
                            ? { ...current, powerSourceId: "" }
                            : current,
                        );
                      }}
                    />
                  </div>
                </div>
                <SkuFormSection
                  title={copy("Thông tin bổ sung", "Additional information")}
                  summary={extraInfoSummary}
                  forceOpen={[
                    "packageVariantId",
                    "versionCode",
                    "minStock",
                    "maxStock",
                    "publishedToApp",
                  ].some((key) => Boolean(fieldErrors[key]))}
                >
                  <div className="hn-sku-form-grid">
                    <SkuCatalogSelect
                      id="sku-package-variant"
                      label={t("masterData.sku.fieldPackaging")}
                      value={form.packageVariantId}
                      options={catalogs.packageVariants}
                      disabled={isSaving}
                      error={fieldErrors.packageVariantId}
                      onChange={(value) => {
                        setForm((current) => ({
                          ...current,
                          packageVariantId: value,
                        }));
                        setFieldErrors((current) =>
                          current.packageVariantId
                            ? { ...current, packageVariantId: "" }
                            : current,
                        );
                      }}
                    />
                    <UiTextField
                      id="sku-version-code"
                      slotProps={{
                        htmlInput: { maxLength: SKU_TEXT_MAX.versionCode },
                      }}
                      label={t("masterData.sku.fieldVersion")}
                      fullWidth
                      value={form.versionCode}
                      placeholder="V1"
                      onChange={(event) => {
                        const value = event.target.value;
                        setForm((current) => ({
                          ...current,
                          versionCode: value,
                        }));
                        setFieldErrors((current) =>
                          current.versionCode
                            ? { ...current, versionCode: "" }
                            : current,
                        );
                      }}
                      disabled={isSaving}
                      error={Boolean(fieldErrors.versionCode)}
                      helperText={fieldErrors.versionCode}
                    />
                    <UiNumberField
                      id="sku-min-stock"
                      label={t("masterData.sku.fieldMinStock")}
                      fullWidth
                      value={form.minStock}
                      rule={NUMBER_RULES.stockMin}
                      placeholder={t("masterData.sku.thresholdPlaceholder")}
                      helperText={
                        fieldErrors.minStock ||
                        t("masterData.sku.minStockHelper")
                      }
                      error={Boolean(fieldErrors.minStock)}
                      onChange={(next) => {
                        setForm((current) => ({
                          ...current,
                          minStock: next,
                        }));
                        // Lỗi "max ≤ min" gắn ở ô max nhưng sửa min cũng làm
                        // nó hết đúng → xoá cả hai.
                        setFieldErrors((current) =>
                          current.minStock || current.maxStock
                            ? { ...current, minStock: "", maxStock: "" }
                            : current,
                        );
                      }}
                      disabled={isSaving}
                    />
                    <UiNumberField
                      id="sku-max-stock"
                      label={t("masterData.sku.fieldMaxStock")}
                      fullWidth
                      value={form.maxStock}
                      rule={NUMBER_RULES.stockMax}
                      placeholder={t("masterData.sku.thresholdPlaceholder")}
                      helperText={
                        fieldErrors.maxStock ||
                        t("masterData.sku.maxStockHelper")
                      }
                      error={Boolean(fieldErrors.maxStock)}
                      onChange={(next) => {
                        setForm((current) => ({
                          ...current,
                          maxStock: next,
                        }));
                        setFieldErrors((current) =>
                          current.maxStock
                            ? { ...current, maxStock: "" }
                            : current,
                        );
                      }}
                      disabled={isSaving}
                    />
                    <UiTextField
                      id="sku-status"
                      select
                      label={t("masterData.status.label")}
                      fullWidth
                      disabled={isSaving}
                      value={form.status}
                      onChange={(event) => {
                        const nextStatus = event.target.value as MasterStatus;
                        setForm((current) => ({
                          ...current,
                          status: nextStatus,
                          publishedToApp:
                            nextStatus === "ACTIVE"
                              ? current.publishedToApp
                              : false,
                        }));
                      }}
                    >
                      {statusOptions(t).map((option) => (
                        <MenuItem key={option.value} value={option.value}>
                          {option.label}
                        </MenuItem>
                      ))}
                    </UiTextField>
                    <div>
                      <Box>
                        <FormControlLabel
                          control={
                            <Checkbox
                              checked={form.serialTracked}
                              onChange={(event) =>
                                setForm((current) => ({
                                  ...current,
                                  serialTracked: event.target.checked,
                                }))
                              }
                              disabled={isSaving || identityLocked}
                            />
                          }
                          label={t("masterData.sku.serialSwitchLabel")}
                        />
                        {identityLocked ? (
                          <Box sx={FIELD_CAPTION_SX}>
                            {t("masterData.sku.serialLockedHint")}
                          </Box>
                        ) : null}
                      </Box>
                    </div>
                    <div className="hn-sku-form-span">
                      <Box>
                        <FormControlLabel
                          control={
                            <Checkbox
                              checked={form.publishedToApp}
                              onChange={(event) =>
                                setForm((current) => ({
                                  ...current,
                                  publishedToApp: event.target.checked,
                                }))
                              }
                              disabled={isSaving || form.status !== "ACTIVE"}
                            />
                          }
                          label={t("masterData.sku.publishSwitchLabel")}
                        />
                        {form.status !== "ACTIVE" ? (
                          <Box sx={FIELD_CAPTION_SX}>
                            {t("masterData.sku.publishSwitchHint")}
                          </Box>
                        ) : null}
                        {fieldErrors.publishedToApp ? (
                          <Box
                            sx={{ ...FIELD_CAPTION_SX, color: "error.main" }}
                          >
                            {fieldErrors.publishedToApp}
                          </Box>
                        ) : null}
                      </Box>
                    </div>
                  </div>
                </SkuFormSection>
                {editing && accountingQuery.isError ? (
                  <Box sx={{ mt: 2 }}>
                    <UiAlert tone="warning">
                      {copy(
                        "Không tải được hồ sơ kế toán. Lưu lúc này chỉ cập nhật thông tin SKU.",
                        "Could not load the accounting profile. Saving now only updates the SKU.",
                      )}
                    </UiAlert>
                  </Box>
                ) : null}
                <SkuAccountingSection
                  form={accounting}
                  onChange={(patch) => {
                    setAccounting((current) => ({ ...current, ...patch }));
                    setFieldErrors((current) => {
                      const keys = Object.keys(patch).map(
                        (key) =>
                          `accounting.${
                            {
                              inventoryItemType: "inventory_item_type",
                              itemCategoryIds: "item_category_ids",
                              defaultWarehouseId: "default_warehouse_id",
                              taxRate: "tax_rate",
                              specificItemType: "specific_item_type",
                              specialTaxGroup: "special_tax_group",
                              discountType: "discount_type",
                              discountTiers: "discount_tiers",
                              unitConversions: "unit_conversions",
                            }[key] ?? key
                          }`,
                      );
                      // Bảng bậc CK / đơn vị chuyển đổi: lỗi theo dòng
                      // (accounting.discount_tiers.0.qty_to) xóa cùng bảng.
                      const stale = Object.keys(current).filter(
                        (field) =>
                          current[field] &&
                          keys.some(
                            (key) =>
                              field === key || field.startsWith(`${key}.`),
                          ),
                      );
                      if (!stale.length) return current;
                      const next = { ...current };
                      for (const key of stale) delete next[key];
                      return next;
                    });
                  }}
                  errors={fieldErrors}
                  disabled={isSaving || !accountingReady}
                  accountOptions={misaStatusQuery.data?.account_options ?? []}
                  knownCategories={accountingProfile?.item_categories}
                  unitRefs={catalogs.unitRefs}
                  baseUnit={catalogUnitName(form.unit, catalogs.units)}
                  specialTaxGroups={misaStatusQuery.data?.special_tax_groups}
                  knownUnits={accountingProfile?.unit_conversions}
                />
              </form>
              {editing && editingId ? (
                // Ngoài <form>: khối này có nút lưu riêng, không gửi cùng SKU.
                <div className="hn-sku-form-stock">
                  <SkuWarehouseStockLevels
                    skuId={editingId}
                    canManage={canManage}
                    copy={copy}
                  />
                </div>
              ) : null}
              {/* Ngoài <form>: hộp soạn khuyến mại lưu riêng, không gửi cùng SKU. */}
              <SkuFormSection
                title={
                  <>
                    {copy("Chương trình khuyến mại", "Promotions")}
                    <span className="promo-wms-only">
                      {copy("Chỉ WMS", "WMS only")}
                    </span>
                  </>
                }
                summary={
                  editingId && promotionCountsQuery.data?.[editingId]
                    ? copy(
                        `${promotionCountsQuery.data[editingId]} chương trình`,
                        `${promotionCountsQuery.data[editingId]} programs`,
                      )
                    : undefined
                }
              >
                <SkuPromotionsSection
                  sku={
                    editing && editingId
                      ? {
                          id: editingId,
                          code: editing.sku_code,
                          name: editing.sku_name,
                          unit: editing.unit ?? null,
                        }
                      : null
                  }
                  canManage={canManage}
                />
              </SkuFormSection>
            </div>
            <footer className="hn-sku-form-footer">
              {canManage && misaPushOptions.length ? (
                <div
                  className="hn-sku-misa-push"
                  role="group"
                  aria-label={copy(
                    "Tạo trên MISA sau khi lưu",
                    "Create on MISA after saving",
                  )}
                >
                  <FormControlLabel
                    className="hn-sku-misa-push-option hn-sku-misa-push-master"
                    control={
                      <Checkbox
                        size="small"
                        checked={misaPushAllChecked}
                        indeterminate={
                          !misaPushAllChecked && misaPushTargets.some(canPushTo)
                        }
                        disabled={!misaPushAllowedKeys.length || isSaving}
                        onChange={(event) =>
                          setMisaPushTargets(
                            event.target.checked ? misaPushAllowedKeys : [],
                          )
                        }
                      />
                    }
                    label={copy(
                      "Tạo trên MISA sau khi lưu:",
                      "Create on MISA after saving:",
                    )}
                  />
                  {misaPushOptions.map((connection) => {
                    const allowed = connection.can_push !== false;
                    return (
                      <FormControlLabel
                        key={connection.key}
                        className="hn-sku-misa-push-option"
                        title={
                          allowed
                            ? connection.name
                            : copy(
                                `Bạn không ghi được kho của MISA ${connection.key}`,
                                `You cannot write to the warehouse of MISA ${connection.key}`,
                              )
                        }
                        control={
                          <Checkbox
                            size="small"
                            checked={misaPushTargets.includes(connection.key)}
                            disabled={!allowed || isSaving}
                            onChange={(event) =>
                              setMisaPushTargets((current) =>
                                event.target.checked
                                  ? [...current, connection.key]
                                  : current.filter(
                                      (key) => key !== connection.key,
                                    ),
                              )
                            }
                          />
                        }
                        label={connection.key}
                      />
                    );
                  })}
                </div>
              ) : null}
              <ActionButton kind="cancel" onClick={close} disabled={isSaving}>
                {t("masterData.common.cancel")}
              </ActionButton>
              <ActionButton
                kind="save"
                className="hn-sku-primary"
                loading={isSaving}
                disabled={isSaving}
                type="submit"
                form="sku-master-form"
              >
                {isSaving
                  ? t("masterData.common.saving")
                  : t("masterData.sku.submit")}
              </ActionButton>
            </footer>
          </div>
        </Drawer>
      </div>
    </>
  );
}

// ===== Nơi nhận (REQ-001: distributor / đại lý / khách công trình / khách lẻ) =====

/**
 * Form giữ recipient_type = "" khi chưa chọn (payload thật yêu cầu đúng 1 trong
 * 4 mã RECIPIENT_TYPES) — validate chặn trước submit thay vì gửi chuỗi rỗng.
 */
type AgencyFormState = Omit<AgencyPayload, "recipient_type"> & {
  recipient_type: RecipientType | "";
};

const EMPTY_AGENCY_FORM: AgencyFormState = {
  agency_code: "",
  agency_name: "",
  recipient_type: "",
  market: "",
  region: "",
  contact_name: "",
  phone: "",
  address: "",
  status: "ACTIVE",
};

/**
 * Các ô nhập có chỗ hiển thị lỗi riêng (`error` + `helperText`) trong modal nơi
 * nhận. Lỗi server thuộc field ngoài danh sách này rơi về banner tổng — xem
 * `resolveFormErrors`. Khoá bên trái là tên camelCase mà `extractFieldErrors`
 * trả về, giá trị bên phải là tên field snake_case mà `fieldErrors` của form
 * này đang dùng; thiếu bước map lại thì lỗi sẽ không khớp ô nào và biến mất.
 */
/**
 * Trần độ dài ô chữ nơi nhận — khớp BE BaM1RecipientController /
 * StoreAgencyRequest (agency_code 50, agency_name 255, market/region 120,
 * contact_name 200). Giữ ĐỒNG BỘ với `RecipientCreateDialog` (form tạo nhanh).
 */
const AGENCY_TEXT_MAX = {
  agency_code: 50,
  agency_name: 255,
  market: 120,
  region: 120,
  contact_name: 200,
  // Địa chỉ lưu dạng JSON (UiAddressField): chi tiết 200 + tên tỉnh/xã + khoá
  // ≈ 350 ký tự, trần 500 cùng số với màn cấu hình kho.
  address: 500,
} as const;

const AGENCY_FORM_FIELDS = {
  agencyCode: "agency_code",
  agencyName: "agency_name",
  recipientType: "recipient_type",
  market: "market",
  region: "region",
  contactName: "contact_name",
  phone: "phone",
  address: "address",
} as const satisfies Record<string, keyof AgencyFormState>;

export function AgencyMasterScreen({ openCreateOnMount = false }: ScreenProps) {
  const t = useT();
  const language = useLanguageStore((state) => state.language);
  const copy = (vi: string, en: string) =>
    language === "vi" ? vi : localizedEnglish(en);
  const [agencySearchParams] = useSearchParams();
  const openCreateRequested =
    openCreateOnMount || agencySearchParams.get("screen") === "AGY-02";
  const canManage = useCanManage("agency.manage");
  const { confirm: confirmAction, confirmDialog } = useUiConfirm();
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState<MasterStatus | "">("");
  const [recipientType, setRecipientType] = useState<RecipientType | "">("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AgencyRecord | null>(null);
  const [form, setForm] = useState<AgencyFormState>(EMPTY_AGENCY_FORM);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const query = useMvpAgencies({
    keyword: keyword.trim(),
    status,
    recipient_type: recipientType,
    page,
    per_page: perPage,
  });
  const createMutation = useCreateMvpAgency();
  const updateMutation = useUpdateMvpAgency();
  const isSaving = createMutation.isPending || updateMutation.isPending;
  const rows = query.data?.data ?? [];
  const pagination = resolveApiPagination(query.data?.meta, {
    page,
    pageSize: perPage,
    rowCount: rows.length,
  });
  const { sortedRows, sortState, requestSort, originalIndexOf } = useClientSort(
    rows,
    {
      code: (r) => r.agency_code,
      name: (r) => r.agency_name,
      recipientType: (r) =>
        r.recipient_type ? recipientTypeLabel(r.recipient_type) : null,
      // Sắp theo CHỮ người dùng đọc: mã `CAN_THO` và nhãn 'Cần Thơ' cho ra
      // hai thứ tự khác nhau, xếp theo mã thì cột nhìn như xếp lung tung.
      market: (r) => agencyPlaceLabel(r.market) || null,
      contact: (r) => r.contact_name,
      status: (r) => r.status,
    },
  );

  const openCreate = () => {
    if (!canManage) return;
    setEditing(null);
    setForm({ ...EMPTY_AGENCY_FORM });
    setFormError("");
    setFieldErrors({});
    setModalOpen(true);
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- State follows a changed external input or route.
    if (openCreateRequested && canManage) openCreate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canManage, openCreateRequested]);

  const openEdit = (record: AgencyRecord) => {
    if (!canManage) return;
    setEditing(record);
    setForm({
      agency_code: record.agency_code,
      agency_name: record.agency_name,
      recipient_type: record.recipient_type ?? "",
      market: record.market ?? "",
      region: record.region ?? "",
      contact_name: record.contact_name ?? "",
      phone: record.phone ?? "",
      address: record.address ?? "",
      status: record.status,
    });
    setFormError("");
    setFieldErrors({});
    setModalOpen(true);
  };

  const close = () => {
    if (isSaving) return;
    setModalOpen(false);
    setEditing(null);
    setFormError("");
    setFieldErrors({});
  };

  const validateAgencyForm = (): boolean => {
    const errors: Record<string, string> = {};
    // recipient_type required (BE BaM1RecipientController).
    if (!form.recipient_type) {
      errors.recipient_type = t("masterData.recipient.errType");
    }
    if (!form.agency_code.trim()) {
      errors.agency_code = t("masterData.recipient.errCode");
    } else {
      const codeError = codeFormatError(
        form.agency_code.trim(),
        editing?.agency_code,
      );
      if (codeError) {
        errors.agency_code = codeError;
      } else {
        const normalizedCode = form.agency_code.trim().toLocaleLowerCase("vi");
        const duplicate = rows.some(
          (record) =>
            record.agency_id !== editing?.agency_id &&
            record.agency_code.trim().toLocaleLowerCase("vi") ===
              normalizedCode,
        );
        if (duplicate) {
          errors.agency_code = copy(
            "Mã nơi nhận này đã tồn tại. Vui lòng dùng mã khác.",
            "This recipient code already exists. Please use another code.",
          );
        }
      }
    }
    if (!form.agency_name.trim()) {
      errors.agency_name = t("masterData.recipient.errName");
    }
    // Trần độ dài theo BE — chỉ ghi lỗi khi ô chưa có lỗi "bắt buộc".
    for (const key of Object.keys(AGENCY_TEXT_MAX) as Array<
      keyof typeof AGENCY_TEXT_MAX
    >) {
      const max = AGENCY_TEXT_MAX[key];
      if (!errors[key] && (form[key] ?? "").trim().length > max) {
        errors[key] = t("shared.validation.textMaxLength", { max });
      }
    }
    const phone = form.phone?.trim() ?? "";
    if (phone) {
      // Dùng luật SĐT dùng chung (10 số, đầu số VN) thay vì regex chép tay.
      const phoneCheck = validatePhone(phone);
      if (!phoneCheck.isValid) {
        errors.phone =
          phoneCheck.errorMessage ?? t("masterData.recipient.errPhone");
      }
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    if (!validateAgencyForm()) return;
    const payload: AgencyPayload = {
      agency_code: form.agency_code.trim(),
      agency_name: form.agency_name.trim(),
      recipient_type: form.recipient_type as RecipientType,
      market: form.market?.trim() || null,
      region: form.region?.trim() || null,
      contact_name: form.contact_name?.trim() || null,
      phone: form.phone?.trim() || null,
      address: form.address?.trim() || null,
      status: form.status,
    };
    if (form.status === "INACTIVE" && editing?.status === "ACTIVE") {
      const confirmed = await confirmAction({
        title: t("masterData.recipient.deactivateTitle"),
        content: t("masterData.recipient.deactivateBody"),
        confirmText: t("masterData.sku.deactivateConfirm"),
      });
      if (!confirmed) return;
    }

    try {
      if (editing) {
        await updateMutation.mutateAsync({
          id: editing.agency_id,
          payload,
          version: editing.version,
        });
        toast.success(t("masterData.recipient.updated"));
      } else {
        await createMutation.mutateAsync(payload);
        toast.success(t("masterData.recipient.created"));
      }
      setModalOpen(false);
      setEditing(null);
    } catch (error) {
      // Lỗi nào gắn được vào ô nhập thì hiện ngay dưới ô đó (vd mã nơi nhận
      // trùng), banner chỉ giữ phần không thuộc ô nào — trước đây mọi lỗi đều
      // bị dồn vào banner nên người dùng chỉ thấy câu tổng chung chung.
      const { fieldErrors: serverFieldErrors, message } = resolveFormErrors(
        error,
        Object.keys(AGENCY_FORM_FIELDS),
      );
      setFieldErrors((current) => ({
        ...current,
        ...Object.fromEntries(
          Object.entries(serverFieldErrors).map(([field, msg]) => [
            AGENCY_FORM_FIELDS[field as keyof typeof AGENCY_FORM_FIELDS],
            msg,
          ]),
        ),
      }));
      // Form đã hiện lỗi ngay dưới ô hoặc banner trong dialog; toast thứ hai
      // chỉ lặp lại cùng một câu và che nội dung phía trên.
      setFormError(message ?? "");
    }
  };

  const perPageOptions = MVP_PAGE_SIZE_OPTIONS.includes(
    perPage as (typeof MVP_PAGE_SIZE_OPTIONS)[number],
  )
    ? MVP_PAGE_SIZE_OPTIONS
    : [...MVP_PAGE_SIZE_OPTIONS, perPage].sort((a, b) => a - b);

  return (
    <>
      <div
        className="hn-mvp-source-screen hn-agency-screen"
        data-mvp-screen="AGY-01"
      >
        {confirmDialog}
        <header className="agy-heading">
          <h1>{tUi("updatedUi.text_7ebd6aabc34b")}</h1>
          {canManage ? (
            <ActionButton kind="create" onClick={openCreate}>
              {t("masterData.recipient.create")}
            </ActionButton>
          ) : null}
        </header>
        <section
          className="agy-search-panel"
          aria-label={t("masterData.recipient.searchAria")}
        >
          <div className="agy-toolbar">
            <UiTextField
              value={keyword}
              onChange={(event) => {
                setKeyword(event.target.value);
                setPage(1);
              }}
              placeholder={t("masterData.recipient.searchPlaceholder")}
              fullWidth
              slotProps={{
                htmlInput: {
                  "aria-label": t("masterData.recipient.searchAria"),
                },
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchOutlined aria-hidden="true" />
                    </InputAdornment>
                  ),
                },
              }}
            />
            <UiSelect
              aria-label={t("masterData.recipient.typeFilterAria")}
              value={recipientType}
              onChange={(value) => {
                setRecipientType(value as RecipientType | "");
                setPage(1);
              }}
              placeholder={t("masterData.recipient.typeFilterPlaceholder")}
              fullWidth
              menuClassName="agy-select-menu"
              options={RECIPIENT_TYPES.map((value) => ({
                value,
                label: `${t("masterData.recipient.colType")}: ${RECIPIENT_TYPE_LABELS[value]}`,
              }))}
            />
            <UiSelect
              aria-label={t("masterData.status.filterAria")}
              value={status}
              onChange={(value) => {
                setStatus(value as MasterStatus | "");
                setPage(1);
              }}
              placeholder={t("masterData.status.allPlaceholder")}
              fullWidth
              menuClassName="agy-select-menu"
              options={statusOptions(t).map((option) => ({
                ...option,
                label: `${t("masterData.status.label")}: ${option.label}`,
              }))}
            />
          </div>
        </section>
        <section
          className="agy-list-card"
          aria-label={tUi("updatedUi.text_93ff84be91ec")}
        >
          <ApiErrorAlert
            error={query.error}
            fallback={t("masterData.recipient.errLoad")}
            onRetry={() => void query.refetch()}
          />

          <Box
            className="agy-table-wrap"
            role="region"
            aria-label={tUi("updatedUi.text_93ff84be91ec")}
            tabIndex={0}
            aria-busy={query.isLoading}
          >
            <table className="agy-table">
              <thead>
                <tr>
                  <th className="stt-col">#</th>
                  <SortableTh
                    label={t("masterData.recipient.colCode")}
                    sortKey="code"
                    sortState={sortState}
                    onSort={requestSort}
                  />
                  <SortableTh
                    label={t("masterData.recipient.colName")}
                    sortKey="name"
                    sortState={sortState}
                    onSort={requestSort}
                  />
                  <SortableTh
                    label={t("masterData.recipient.colType")}
                    sortKey="recipientType"
                    sortState={sortState}
                    onSort={requestSort}
                  />
                  <SortableTh
                    label={t("masterData.recipient.colMarket")}
                    sortKey="market"
                    sortState={sortState}
                    onSort={requestSort}
                  />
                  <SortableTh
                    label={t("masterData.recipient.colContact")}
                    sortKey="contact"
                    sortState={sortState}
                    onSort={requestSort}
                  />
                  <SortableTh
                    label={t("masterData.status.label")}
                    sortKey="status"
                    sortState={sortState}
                    onSort={requestSort}
                    sortType="value"
                  />
                  <th aria-label={t("masterData.common.actionsAria")} />
                </tr>
              </thead>
              <tbody>
                {query.isLoading ? (
                  <tr>
                    <td colSpan={8} className="muted">
                      {t("masterData.common.loadingData")}
                    </td>
                  </tr>
                ) : sortedRows.length > 0 ? (
                  sortedRows.map((record) => (
                    <tr
                      key={record.agency_id}
                      {...rowActivationProps(() => openEdit(record), canManage)}
                    >
                      <td className="stt-col">
                        {mvpRowNumber(page, perPage, originalIndexOf(record))}
                      </td>
                      <td>
                        <span
                          className="agy-code-cell"
                          title={record.agency_code}
                        >
                          {record.agency_code}
                        </span>
                      </td>
                      <td style={TRUNCATE_CELL_STYLE}>
                        <TruncatedText lines={2} maxWidth={220}>
                          {record.agency_name}
                        </TruncatedText>
                      </td>
                      <td>
                        {record.recipient_type ? (
                          <UiStatusBadge
                            tone="neutral"
                            label={recipientTypeLabel(record.recipient_type)}
                          />
                        ) : (
                          EMPTY_TEXT
                        )}
                      </td>
                      <td>
                        <TruncatedText lines={2} maxWidth="100%">
                          {agencyPlaceLabel(record.market) || EMPTY_TEXT}
                        </TruncatedText>
                      </td>
                      <td>
                        <TruncatedText lines={2} maxWidth="100%">
                          {record.contact_name || EMPTY_TEXT}
                        </TruncatedText>
                      </td>
                      <td
                        className={
                          record.status === "ACTIVE"
                            ? "agy-status-active"
                            : "agy-status-inactive"
                        }
                      >
                        <UiStatusBadge
                          tone={masterStatusTone(record.status)}
                          label={masterStatusLabel(record.status, t)}
                        />
                      </td>
                      <td className="agy-actions-col">
                        {canManage ? (
                          <button
                            type="button"
                            className="agy-detail-link"
                            aria-label={`${t("masterData.common.edit")}: ${record.agency_name}`}
                            onClick={() => openEdit(record)}
                          >
                            <svg
                              aria-hidden="true"
                              width="18"
                              height="18"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.8"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M5 12h14m-6-6 6 6-6 6" />
                            </svg>
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={8} className="muted">
                      {t("masterData.recipient.empty")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </Box>

          <div className="agy-footer-row">
            <div className="agy-page-info">
              <span>
                {copy("Hiển thị", "Showing")}{" "}
                {pagination.total ? (pagination.current - 1) * perPage + 1 : 0}–
                {Math.min(pagination.current * perPage, pagination.total)} /{" "}
                {pagination.total.toLocaleString(
                  language === "vi"
                    ? "vi-VN"
                    : language === "zh"
                      ? "zh-CN"
                      : "en-US",
                )}{" "}
                {t("masterData.recipient.itemLabel")}
              </span>
              <UiSelect
                kind="page-size"
                aria-label={t("masterData.common.pageSizeAria")}
                value={perPage}
                onChange={(value) => {
                  setPerPage(Number(value));
                  setPage(1);
                }}
                fullWidth
                menuClassName="agy-select-menu"
                options={perPageOptions.map((size) => ({
                  value: size,
                  label: t("shared.table.perPage", { size }),
                }))}
              />
            </div>
            <UiPagination
              page={pagination.current}
              pageSize={perPage}
              total={pagination.total}
              onPageChange={setPage}
              showTotal={false}
              disabled={query.isLoading}
            />
          </div>
        </section>
        <Drawer
          className="agy-drawer"
          anchor="right"
          open={modalOpen}
          onClose={guardBackdropClose(close)}
          slotProps={{
            paper: {
              "aria-label": editing
                ? t("masterData.recipient.dialogEdit")
                : t("masterData.recipient.dialogCreate"),
            },
          }}
        >
          <div className="agy-drawer-shell">
            <header className="agy-drawer-header">
              <strong>
                {editing
                  ? t("masterData.recipient.dialogEdit")
                  : t("masterData.recipient.dialogCreate")}
              </strong>
              <ActionIconButton
                kind="close"
                label={t("common.close")}
                onClick={close}
                disabled={isSaving}
              />
            </header>
            <div className="agy-drawer-body">
              <form id="agency-master-form" onSubmit={submit} noValidate>
                {formError ? (
                  <Box sx={{ mb: "14px" }}>
                    <UiAlert tone="error">{formError}</UiAlert>
                  </Box>
                ) : null}
                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <UiTextField
                      id="agency-code"
                      slotProps={{
                        htmlInput: { maxLength: AGENCY_TEXT_MAX.agency_code },
                      }}
                      label={t("masterData.recipient.fieldCode")}
                      required
                      fullWidth
                      value={form.agency_code}
                      onChange={(event) => {
                        const value = event.target.value;
                        setForm((current) => ({
                          ...current,
                          agency_code: value,
                        }));
                        setFieldErrors((current) =>
                          current.agency_code
                            ? { ...current, agency_code: "" }
                            : current,
                        );
                      }}
                      disabled={isSaving}
                      error={Boolean(fieldErrors.agency_code)}
                      helperText={fieldErrors.agency_code}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <UiTextField
                      id="agency-name"
                      slotProps={{
                        htmlInput: { maxLength: AGENCY_TEXT_MAX.agency_name },
                      }}
                      label={t("masterData.recipient.colName")}
                      required
                      fullWidth
                      value={form.agency_name}
                      onChange={(event) => {
                        const value = event.target.value;
                        setForm((current) => ({
                          ...current,
                          agency_name: value,
                        }));
                        setFieldErrors((current) =>
                          current.agency_name
                            ? { ...current, agency_name: "" }
                            : current,
                        );
                      }}
                      disabled={isSaving}
                      error={Boolean(fieldErrors.agency_name)}
                      helperText={fieldErrors.agency_name}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <UiTextField
                      id="agency-recipient-type"
                      select
                      label={t("masterData.recipient.colType")}
                      required
                      fullWidth
                      disabled={isSaving}
                      value={form.recipient_type}
                      onChange={(event) => {
                        const value = event.target.value as RecipientType | "";
                        setForm((current) => ({
                          ...current,
                          recipient_type: value,
                        }));
                        setFieldErrors((current) =>
                          current.recipient_type
                            ? { ...current, recipient_type: "" }
                            : current,
                        );
                      }}
                      error={Boolean(fieldErrors.recipient_type)}
                      helperText={fieldErrors.recipient_type}
                      slotProps={{
                        select: {
                          displayEmpty: true,
                          MenuProps: {
                            slotProps: {
                              paper: { className: "agy-select-menu" },
                            },
                          },
                        },
                        inputLabel: { shrink: true },
                      }}
                    >
                      <MenuItem value="">
                        {t("masterData.recipient.chooseType")}
                      </MenuItem>
                      {RECIPIENT_TYPES.map((value) => (
                        <MenuItem key={value} value={value}>
                          {RECIPIENT_TYPE_LABELS[value]}
                        </MenuItem>
                      ))}
                    </UiTextField>
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <UiTextField
                      id="agency-market"
                      slotProps={{
                        htmlInput: { maxLength: AGENCY_TEXT_MAX.market },
                      }}
                      label={t("masterData.recipient.colMarket")}
                      fullWidth
                      value={form.market ?? ""}
                      onChange={(event) => {
                        const value = event.target.value;
                        setForm((current) => ({ ...current, market: value }));
                        setFieldErrors((current) =>
                          current.market ? { ...current, market: "" } : current,
                        );
                      }}
                      disabled={isSaving}
                      error={Boolean(fieldErrors.market)}
                      helperText={fieldErrors.market}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <UiTextField
                      id="agency-region"
                      slotProps={{
                        htmlInput: { maxLength: AGENCY_TEXT_MAX.region },
                      }}
                      label={t("masterData.recipient.colRegion")}
                      fullWidth
                      value={form.region ?? ""}
                      onChange={(event) => {
                        const value = event.target.value;
                        setForm((current) => ({ ...current, region: value }));
                        setFieldErrors((current) =>
                          current.region ? { ...current, region: "" } : current,
                        );
                      }}
                      disabled={isSaving}
                      error={Boolean(fieldErrors.region)}
                      helperText={fieldErrors.region}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <UiTextField
                      id="agency-contact-name"
                      slotProps={{
                        htmlInput: { maxLength: AGENCY_TEXT_MAX.contact_name },
                      }}
                      label={t("masterData.recipient.colContact")}
                      fullWidth
                      value={form.contact_name ?? ""}
                      onChange={(event) => {
                        const value = event.target.value;
                        setForm((current) => ({
                          ...current,
                          contact_name: value,
                        }));
                        setFieldErrors((current) =>
                          current.contact_name
                            ? { ...current, contact_name: "" }
                            : current,
                        );
                      }}
                      disabled={isSaving}
                      error={Boolean(fieldErrors.contact_name)}
                      helperText={fieldErrors.contact_name}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <UiTextField
                      id="agency-phone"
                      label={t("masterData.recipient.colPhone")}
                      fullWidth
                      value={form.phone ?? ""}
                      onChange={(event) => {
                        const value = event.target.value
                          .replace(/\D/g, "")
                          .slice(0, 10);
                        setForm((current) => ({ ...current, phone: value }));
                        setFieldErrors((current) =>
                          current.phone ? { ...current, phone: "" } : current,
                        );
                      }}
                      disabled={isSaving}
                      error={Boolean(fieldErrors.phone)}
                      helperText={fieldErrors.phone}
                      slotProps={{
                        htmlInput: { inputMode: "numeric", maxLength: 10 },
                      }}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <UiTextField
                      id="agency-status"
                      slotProps={{
                        select: {
                          MenuProps: {
                            slotProps: {
                              paper: { className: "agy-select-menu" },
                            },
                          },
                        },
                      }}
                      select
                      label={t("masterData.status.label")}
                      fullWidth
                      disabled={isSaving}
                      value={form.status}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          status: event.target.value as MasterStatus,
                        }))
                      }
                    >
                      {statusOptions(t).map((option) => (
                        <MenuItem key={option.value} value={option.value}>
                          {option.label}
                        </MenuItem>
                      ))}
                    </UiTextField>
                  </Grid>
                  <Grid size={12}>
                    <UiAddressField
                      id="agency-address"
                      data-testid="agency-address"
                      label={t("masterData.recipient.colAddress")}
                      value={form.address ?? ""}
                      onChange={(value) => {
                        setForm((current) => ({ ...current, address: value }));
                        setFieldErrors((current) =>
                          current.address
                            ? { ...current, address: "" }
                            : current,
                        );
                      }}
                      disabled={isSaving}
                      error={Boolean(fieldErrors.address)}
                      helperText={fieldErrors.address}
                    />
                  </Grid>
                </Grid>
              </form>
            </div>
            <footer className="agy-drawer-footer">
              <ActionButton kind="cancel" onClick={close} disabled={isSaving}>
                {t("masterData.common.cancel")}
              </ActionButton>
              <ActionButton
                kind="save"
                disabled={isSaving}
                type="submit"
                form="agency-master-form"
              >
                {isSaving
                  ? t("masterData.common.saving")
                  : t("masterData.recipient.submit")}
              </ActionButton>
            </footer>
          </div>
        </Drawer>
      </div>
    </>
  );
}

// ===== Danh mục lỗi / bệnh =====

const EMPTY_DEFECT_FORM: DefectPayload = {
  defect_code: "",
  defect_name: "",
  description: "",
  status: "ACTIVE",
};

/**
 * Trần độ dài ô chữ lỗi/bệnh — khớp BE StoreDefectCatalogRequest (defect_code
 * 80, defect_name 200); `description` BE không chặn nên FE tự đặt 2000 (mức
 * chung cho mô tả tự do của dự án).
 */
const DEFECT_TEXT_MAX = {
  defect_code: 80,
  defect_name: 200,
  description: 2000,
} as const;

/**
 * Các ô nhập có chỗ hiển thị lỗi riêng (`error` + `helperText`) trong modal lỗi
 * / bệnh. Lỗi server thuộc field ngoài danh sách này rơi về banner tổng — xem
 * `resolveFormErrors`. Khoá bên trái là tên camelCase mà `extractFieldErrors`
 * trả về, giá trị bên phải là tên field snake_case mà `fieldErrors` của form
 * này đang dùng; thiếu bước map lại thì lỗi sẽ không khớp ô nào và biến mất.
 */
const DEFECT_FORM_FIELDS = {
  defectCode: "defect_code",
  defectName: "defect_name",
  description: "description",
} as const satisfies Record<string, keyof DefectPayload>;

export function DefectMasterScreen({ openCreateOnMount = false }: ScreenProps) {
  const t = useT();
  const [overviewOpen, setOverviewOpen] = useState(() => {
    try {
      return (
        window.sessionStorage.getItem("hn-defect-overview-open") === "true"
      );
    } catch {
      return false;
    }
  });
  const language = useLanguageStore((state) => state.language);
  const copy = (vi: string, en: string) =>
    language === "vi" ? vi : localizedEnglish(en);
  const [defectSearchParams] = useSearchParams();
  const openCreateRequested =
    openCreateOnMount || defectSearchParams.get("screen") === "DEF-02";
  const canManage = useCanManage("defect.manage");
  const { confirm: confirmAction, confirmDialog } = useUiConfirm();
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState<MasterStatus | "">("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DefectRecord | null>(null);
  const [form, setForm] = useState<DefectPayload>(EMPTY_DEFECT_FORM);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [refreshKey, setRefreshKey] = useState(0);
  const [offline, setOffline] = useState(() => !navigator.onLine);
  const [notice, setNotice] = useState<DefectMutationNoticeValue | null>(null);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [verificationCode, setVerificationCode] = useState<string | null>(null);
  const [reloadingRecord, setReloadingRecord] = useState(false);
  const recoverySession = useRef(0);
  const verificationRequest = useRef(0);
  const defectFormRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      recoverySession.current += 1;
      verificationRequest.current += 1;
    };
  }, []);

  const query = useMvpDefects({
    keyword: keyword.trim(),
    status,
    page,
    per_page: perPage,
  });
  const createMutation = useCreateMvpDefect();
  const updateMutation = useUpdateMvpDefect();
  const isSaving = createMutation.isPending || updateMutation.isPending;
  const rows = query.data?.data ?? [];
  const pagination = resolveApiPagination(query.data?.meta, {
    page,
    pageSize: perPage,
    rowCount: rows.length,
  });
  const { sortedRows, sortState, requestSort, originalIndexOf } = useClientSort(
    rows,
    {
      code: (r) => r.defect_code,
      name: (r) => r.defect_name,
      description: (r) => r.description,
      status: (r) => r.status,
    },
  );

  // Recovery responses belong to the form session that requested them.
  const resetRecovery = () => {
    recoverySession.current += 1;
    verificationRequest.current += 1;
    setReloadingRecord(false);
    setVerificationCode(null);
  };

  const openCreate = () => {
    setNotice(null);
    if (!canManage) return;
    resetRecovery();
    setEditing(null);
    setForm({ ...EMPTY_DEFECT_FORM });
    setFormError("");
    setFieldErrors({});
    setModalOpen(true);
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- State follows a changed external input or route.
    if (openCreateRequested && canManage) openCreate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canManage, openCreateRequested]);

  const openEdit = (record: DefectRecord) => {
    setNotice(null);
    if (!canManage) return;
    resetRecovery();
    setEditing(record);
    setForm({
      defect_code: record.defect_code,
      defect_name: record.defect_name,
      description: record.description ?? "",
      status: record.status,
    });
    setFormError("");
    setFieldErrors({});
    setModalOpen(true);
  };

  const closeNow = () => {
    if (isSaving) return;
    resetRecovery();
    setModalOpen(false);
    setEditing(null);
    setFormError("");
    setFieldErrors({});
    setNotice(null);
    setDiscardOpen(false);
  };
  const initialForm = editing
    ? {
        defect_code: editing.defect_code,
        defect_name: editing.defect_name,
        description: editing.description ?? "",
        status: editing.status,
      }
    : EMPTY_DEFECT_FORM;
  const dirty = (Object.keys(initialForm) as (keyof DefectPayload)[]).some(
    (key) => (form[key] ?? "") !== (initialForm[key] ?? ""),
  );
  const close = () => {
    if (isSaving) return;
    // Stop a late reload from replacing the draft while the exit prompt is open.
    if (reloadingRecord) {
      recoverySession.current += 1;
      setReloadingRecord(false);
    }
    if (dirty) setDiscardOpen(true);
    else closeNow();
  };
  const resetFilters = () => {
    setKeyword("");
    setStatus("");
    setPage(1);
  };
  const refresh = () => {
    setRefreshKey((key) => key + 1);
    void query.refetch();
  };
  const hasFilters = Boolean(keyword.trim() || status);
  const blockingError = rows.length === 0 && Boolean(query.error || offline);
  const busy = query.isLoading && !offline;
  const refreshing = Boolean(query.isFetching && !query.isLoading);
  const stale = rows.length > 0 && Boolean(query.error || offline);
  const mutationDisabled = busy || refreshing || stale || blockingError;
  const feedback = {
    error: query.error,
    loading: busy,
    refreshing,
    hasRows: rows.length > 0,
    hasFilters,
    offline,
    readonly: !canManage,
    onRetry: refresh,
    onReset: resetFilters,
    updatedAt: query.dataUpdatedAt,
  };
  const checkSavedResult = () => {
    // Verify the attempted code with an unfiltered, fresh read; never retry the write.
    const code = form.defect_code.trim();
    resetRecovery();
    setKeyword(code);
    setStatus("");
    setPage(1);
    setModalOpen(false);
    setVerificationCode(code);
  };
  const { refetch: refetchDefects } = query;
  useEffect(() => {
    if (
      verificationCode === null ||
      keyword !== verificationCode ||
      status !== "" ||
      page !== 1
    )
      return;
    const request = ++verificationRequest.current;
    const finish = () => {
      if (verificationRequest.current === request) setVerificationCode(null);
    };
    // A filter change does not cancel settlement of this pending verification.
    // A replaced/closed form or unmount invalidates its request token instead.
    void refetchDefects().then(finish, finish);
  }, [verificationCode, keyword, status, page, refetchDefects]);
  const reloadEditing = async () => {
    if (reloadingRecord || !editing || !modalOpen) return;
    const session = recoverySession.current;
    const recordId = editing.defect_id;
    setReloadingRecord(true);
    try {
      const result = await query.refetch();
      if (recoverySession.current !== session) return;
      if (result.isError || result.error) {
        setNotice(null);
        setFormError(
          copy(
            "Không thể tải dữ liệu mới. Vui lòng thử lại; bản đang nhập vẫn được giữ nguyên.",
            "Unable to load the latest data. Try again; your draft has been preserved.",
          ),
        );
        return;
      }
      const current = result.data?.data.find(
        (row) => row.defect_id === recordId,
      );
      if (current) openEdit(current);
      else {
        setNotice(null);
        setFormError(
          copy(
            "Hồ sơ không còn trong kết quả hiện tại. Đóng biểu mẫu và cập nhật danh sách để kiểm tra lại.",
            "This record is no longer in the current results. Close the form and refresh the list to check it.",
          ),
        );
      }
    } catch {
      if (recoverySession.current !== session) return;
      setNotice(null);
      setFormError(
        copy(
          "Không thể tải dữ liệu mới. Vui lòng thử lại.",
          "Unable to load the latest data. Please try again.",
        ),
      );
    } finally {
      if (recoverySession.current === session) setReloadingRecord(false);
    }
  };

  const validateDefectForm = (): boolean => {
    const errors: Record<string, string> = {};
    if (!form.defect_code.trim())
      errors.defect_code = t("masterData.defect.errCode");
    else {
      const codeError = codeFormatError(
        form.defect_code.trim(),
        editing?.defect_code,
      );
      if (codeError) errors.defect_code = codeError;
    }
    if (!form.defect_name.trim())
      errors.defect_name = t("masterData.defect.errName");
    for (const key of Object.keys(DEFECT_TEXT_MAX) as Array<
      keyof typeof DEFECT_TEXT_MAX
    >) {
      const max = DEFECT_TEXT_MAX[key];
      if (!errors[key] && (form[key] ?? "").trim().length > max) {
        errors[key] = t("shared.validation.textMaxLength", { max });
      }
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    if (
      isSaving ||
      !canManage ||
      notice?.kind === "unknown" ||
      notice?.kind === "conflict"
    )
      return;
    setNotice(null);
    if (!validateDefectForm()) {
      setNotice({ kind: "validation" });
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLInputElement>(
            '#defect-master-form [aria-invalid="true"]',
          )
          ?.focus(),
      );
      return;
    }
    const payload: DefectPayload = {
      defect_code: form.defect_code.trim(),
      defect_name: form.defect_name.trim(),
      description: form.description?.trim() || null,
      status: form.status,
    };
    if (form.status === "INACTIVE" && editing?.status === "ACTIVE") {
      const confirmed = await confirmAction({
        title: t("masterData.defect.deactivateTitle"),
        content: (
          <span className="hn-defect-confirm-content">
            {t("masterData.defect.deactivateBody")}
          </span>
        ),
        confirmText: t("masterData.sku.deactivateConfirm"),
      });
      if (!confirmed) return;
    }

    try {
      if (editing) {
        await updateMutation.mutateAsync({
          id: editing.defect_id,
          payload,
          version: editing.version,
        });
        toast.success(t("masterData.defect.updated"));
      } else {
        await createMutation.mutateAsync(payload);
        toast.success(t("masterData.defect.created"));
      }
      setModalOpen(false);
      setEditing(null);
    } catch (error) {
      // Lỗi nào gắn được vào ô nhập thì hiện ngay dưới ô đó (vd mã lỗi trùng),
      // banner chỉ giữ phần không thuộc ô nào — trước đây mọi lỗi đều bị dồn
      // vào banner nên người dùng chỉ thấy câu tổng chung chung.
      const { fieldErrors: serverFieldErrors, message } = resolveFormErrors(
        error,
        Object.keys(DEFECT_FORM_FIELDS),
      );
      setFieldErrors((current) => ({
        ...current,
        ...Object.fromEntries(
          Object.entries(serverFieldErrors).map(([field, msg]) => [
            DEFECT_FORM_FIELDS[field as keyof typeof DEFECT_FORM_FIELDS],
            msg,
          ]),
        ),
      }));
      const normalized = normalizeError(error);
      const transportCode =
        typeof error === "object" && error !== null && "code" in error
          ? String(error.code)
          : "";
      const unknown = ["ECONNABORTED", "ETIMEDOUT", "ERR_NETWORK"].includes(
        transportCode,
      );
      const conflict =
        normalized.status === 412 ||
        /STALE_VERSION|VERSION_CONFLICT|CONCURRENCY/i.test(
          normalized.code ?? "",
        );
      const duplicate =
        Boolean(serverFieldErrors.defectCode) ||
        /DUPLICATE|ALREADY_EXISTS/i.test(normalized.code ?? "");
      // Lỗi đã nằm gọn dưới ô nhập thì không dựng thêm banner chung cùng câu.
      if (Object.keys(serverFieldErrors).length > 0 && !message) {
        setNotice(null);
      } else {
        setNotice({
          kind: unknown
            ? "unknown"
            : conflict
              ? "conflict"
              : duplicate
                ? "duplicate"
                : normalized.status === 422
                  ? "validation"
                  : "failed",
          code: payload.defect_code,
          editing: Boolean(editing),
          // Một nguồn lỗi duy nhất ở đầu form: toast trước đây đè lên khối này,
          // còn formError lặp lại đúng câu đó thành khung thứ hai.
          message: message ?? undefined,
        });
      }
    }
  };

  const perPageOptions = MVP_PAGE_SIZE_OPTIONS.includes(
    perPage as (typeof MVP_PAGE_SIZE_OPTIONS)[number],
  )
    ? MVP_PAGE_SIZE_OPTIONS
    : [...MVP_PAGE_SIZE_OPTIONS, perPage].sort((a, b) => a - b);

  return (
    <div
      className="hn-mvp-source-screen hn-defect-screen"
      data-mvp-screen="DEF-01"
    >
      {confirmDialog}
      <header className="hn-defect-header">
        <div className="hn-defect-heading-copy">
          <div className="hn-defect-title-row">
            <h1>{copy("Danh mục bệnh / lỗi", "Defect catalog")}</h1>
            {!canManage && (
              <span className="hn-defect-readonly">
                <DefectSymbol name="eye" />
                {copy("Chỉ xem", "View only")}
              </span>
            )}
          </div>
          <p>
            {copy(
              "Quản lý hồ sơ bệnh/lỗi phục vụ nghiệp vụ bảo hành",
              "Manage defect records for warranty operations",
            )}
          </p>
        </div>
        <div className="hn-defect-header-actions">
          {!blockingError && (
            <button
              type="button"
              className="hn-defect-overview-toggle"
              aria-label={copy("Thống kê bệnh / lỗi", "Defect summary")}
              title={copy("Thống kê bệnh / lỗi", "Defect summary")}
              aria-expanded={overviewOpen}
              aria-controls="hn-defect-overview-content"
              onClick={() => {
                const nextOpen = !overviewOpen;
                setOverviewOpen(nextOpen);
                try {
                  window.sessionStorage.setItem(
                    "hn-defect-overview-open",
                    String(nextOpen),
                  );
                } catch {
                  // The toggle remains usable when browser storage is unavailable.
                }
              }}
            >
              <BarChartOutlined aria-hidden="true" />
            </button>
          )}
          {canManage && (
            <ActionButton
              kind="create"
              icon={<DefectSymbol name="plus" />}
              aria-label={t("masterData.defect.create")}
              className="hn-defect-primary"
              onClick={openCreate}
              disabled={mutationDisabled}
            >
              {copy("Thêm lỗi / bệnh", "Add defect")}
            </ActionButton>
          )}
        </div>
      </header>
      {!blockingError && (
        <>
          <section className="hn-defect-panel" hidden={!overviewOpen}>
            <div className="hn-defect-panel-heading">
              {copy("Thống kê bệnh / lỗi", "Defect summary")}
            </div>
            <div id="hn-defect-overview-content">
              <DefectOverview
                refreshKey={refreshKey}
                loading={busy}
                stale={stale}
              />
            </div>
          </section>
          <section
            className="hn-defect-search-panel"
            aria-label={copy(
              "Tìm kiếm và lọc bệnh / lỗi",
              "Search and filter defects",
            )}
          >
            <div className="hn-defect-search-bar">
              <UiTextField
                id="defect-list-search"
                value={keyword}
                onChange={(event) => {
                  setKeyword(event.target.value);
                  setPage(1);
                }}
                placeholder={copy(
                  "Tìm mã hoặc tên bệnh/lỗi...",
                  "Search defect code or name...",
                )}
                slotProps={{
                  htmlInput: {
                    "aria-label": t("masterData.defect.searchAria"),
                  },
                  input: {
                    startAdornment: (
                      <DefectSymbol
                        name="search"
                        className="hn-defect-search-icon"
                      />
                    ),
                    endAdornment: keyword ? (
                      <button
                        className="hn-defect-clear"
                        type="button"
                        onClick={() => {
                          setKeyword("");
                          setPage(1);
                        }}
                        aria-label={copy("Xóa từ khóa", "Clear keyword")}
                      >
                        <DefectSymbol name="close" />
                      </button>
                    ) : undefined,
                  },
                }}
                fullWidth
              />
              <UiSelect
                id="defect-list-status"
                aria-label={t("masterData.status.filterAria")}
                value={status}
                onChange={(value) => {
                  setStatus(value as MasterStatus | "");
                  setPage(1);
                }}
                fullWidth
                placeholder={copy("Trạng thái: Tất cả", "Status: All")}
                menuClassName="hn-defect-menu"
                options={statusOptions(t).map((option) => ({
                  ...option,
                  label: `${copy("Trạng thái", "Status")}: ${option.label}`,
                }))}
              />
              {hasFilters && (
                <button
                  type="button"
                  className="hn-defect-clear-filters"
                  onClick={resetFilters}
                >
                  {copy("Xóa lọc", "Clear filters")}
                </button>
              )}
            </div>
          </section>
          {!canManage && (
            <div className="hn-defect-readonly-note">
              <DefectSymbol name="info" />
              {copy(
                "Bạn có thể tra cứu danh mục; chức năng thêm và sửa không khả dụng với quyền hiện tại.",
                "You can browse the catalog; adding and editing are unavailable with your current permissions.",
              )}
            </div>
          )}
        </>
      )}
      {stale && <DefectNotice {...feedback} />}
      {!modalOpen && notice && (
        <DefectMutationNotice
          notice={notice}
          placement="list"
          busy={verificationCode !== null}
          onDismiss={() => setNotice(null)}
          onCheck={checkSavedResult}
          onRetry={() => setModalOpen(true)}
          onReload={() => void reloadEditing()}
        />
      )}
      {blockingError ? (
        <section className="hn-defect-blocking">
          <DefectEmptyState {...feedback} />
        </section>
      ) : (
        <section
          className="hn-defect-list-card"
          aria-label={copy("Danh sách bệnh / lỗi", "Defect list")}
        >
          <div
            className="hn-defect-table-scroll"
            role="region"
            aria-label={copy(
              "Bảng danh mục bệnh / lỗi",
              "Defect catalog table",
            )}
            tabIndex={0}
            aria-busy={busy || refreshing}
          >
            <table
              className="defect-table"
              data-empty={(!busy && sortedRows.length === 0) || undefined}
            >
              <thead>
                <tr>
                  <th className="stt-col">#</th>
                  <SortableTh
                    className="code-col"
                    label={t("masterData.defect.colCode")}
                    sortKey="code"
                    sortState={sortState}
                    onSort={requestSort}
                  />
                  <SortableTh
                    className="name-col"
                    label={t("masterData.defect.colName")}
                    sortKey="name"
                    sortState={sortState}
                    onSort={requestSort}
                  />
                  <SortableTh
                    className="description-col"
                    label={t("masterData.common.description")}
                    sortKey="description"
                    sortState={sortState}
                    onSort={requestSort}
                  />
                  <SortableTh
                    className="status-col"
                    label={t("masterData.status.label")}
                    sortKey="status"
                    sortState={sortState}
                    onSort={requestSort}
                    sortType="value"
                  />
                  <th
                    className="actions-col"
                    aria-label={t("masterData.common.actionsAria")}
                  />
                </tr>
              </thead>
              <tbody>
                {busy ? (
                  Array.from({ length: 7 }, (_, row) => (
                    <tr
                      key={row}
                      aria-hidden="true"
                      className="hn-defect-skeleton-row"
                    >
                      {[
                        "stt-col",
                        "code-col",
                        "name-col",
                        "description-col",
                        "status-col",
                        "actions-col",
                      ].map((col) => (
                        <td className={col} key={col}>
                          <span className="hn-defect-skeleton" />
                        </td>
                      ))}
                    </tr>
                  ))
                ) : sortedRows.length > 0 ? (
                  // eslint-disable-next-line react-hooks/refs -- row activation runs on click, not during render.
                  sortedRows.map((record) => (
                    <tr
                      key={record.defect_id}
                      data-status={record.status}
                      data-recently-saved={
                        (notice?.kind === "success" &&
                          notice.code === record.defect_code) ||
                        undefined
                      }
                      {...rowActivationProps(
                        () => openEdit(record),
                        canManage && !mutationDisabled,
                      )}
                    >
                      <td className="stt-col">
                        {mvpRowNumber(page, perPage, originalIndexOf(record))}
                      </td>
                      <td className="code-col">
                        <span className="hn-defect-code-cell">
                          <TruncatedText lines={1} maxWidth="100%">
                            {record.defect_code}
                          </TruncatedText>
                        </span>
                      </td>
                      <td className="name-col">
                        <TruncatedText lines={2} maxWidth="100%">
                          {record.defect_name}
                        </TruncatedText>
                      </td>
                      <td className="description-col">
                        <TruncatedText lines={2} maxWidth="100%">
                          {record.description || EMPTY_TEXT}
                        </TruncatedText>
                      </td>
                      <td className="status-col">
                        <UiStatusBadge
                          tone={masterStatusTone(record.status)}
                          label={masterStatusLabel(record.status, t)}
                        />
                      </td>
                      <td className="actions-col">
                        {canManage ? (
                          <button
                            type="button"
                            className="hn-defect-detail-link"
                            aria-label={`${t("masterData.common.edit")}: ${record.defect_code}`}
                            onClick={() => openEdit(record)}
                            disabled={mutationDisabled}
                          >
                            <svg
                              aria-hidden="true"
                              width="18"
                              height="18"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.8"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M5 12h14m-6-6 6 6-6 6" />
                            </svg>
                          </button>
                        ) : (
                          <span aria-label={copy("Chỉ xem", "View only")}>
                            —
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6}>
                      <DefectEmptyState {...feedback} />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {busy && (
            <span className="hn-defect-sr-only" role="status">
              {t("masterData.common.loadingData")}
            </span>
          )}
          <div className="hn-defect-pagination">
            <div className="hn-defect-page-info">
              <span>
                {copy("Hiển thị", "Showing")}{" "}
                {pagination.total === 0
                  ? 0
                  : (pagination.current - 1) * perPage + 1}
                {pagination.total > 0
                  ? "–" +
                    Math.min(pagination.current * perPage, pagination.total)
                  : ""}{" "}
                / {pagination.total}{" "}
                {hasFilters
                  ? copy("kết quả", "results")
                  : copy("hồ sơ", "records")}
              </span>
              <UiSelect
                kind="page-size"
                aria-label={t("masterData.common.pageSizeAria")}
                value={perPage}
                disabled={busy}
                onChange={(value) => {
                  setPerPage(Number(value));
                  setPage(1);
                }}
                menuClassName="hn-defect-menu"
                minWidth={FILTER_WIDTH.pageSize}
                options={perPageOptions.map((size) => ({
                  value: size,
                  label: t("shared.table.perPage", { size }),
                }))}
              />
            </div>
            <div className="hn-defect-page-controls">
              <UiPagination
                page={pagination.current}
                pageSize={perPage}
                total={pagination.total}
                showTotal={false}
                onPageChange={setPage}
              />
            </div>
          </div>
        </section>
      )}
      <Drawer
        className="hn-defect-form-drawer"
        anchor="right"
        open={modalOpen}
        onClose={() => close()}
        slotProps={{
          paper: {
            "aria-label": editing
              ? copy("Sửa lỗi / bệnh", "Edit defect")
              : copy("Thêm lỗi / bệnh", "Add defect"),
          },
        }}
      >
        <div className="hn-defect-form-shell">
          <header className="hn-defect-form-header">
            <span className="hn-defect-dialog-title">
              <span className="hn-defect-dialog-icon">
                <DefectSymbol name={editing ? "edit" : "clipboard"} />
              </span>
              <span>
                {editing
                  ? copy("Sửa lỗi / bệnh", "Edit defect")
                  : copy("Thêm lỗi / bệnh", "Add defect")}
                <small>
                  {copy(
                    "Các trường có dấu * là bắt buộc.",
                    "Fields marked * are required.",
                  )}
                </small>
              </span>
            </span>
            <ActionIconButton
              kind="close"
              label={t("common.close")}
              onClick={close}
              disabled={isSaving}
            />
          </header>
          <div className="hn-defect-form-body">
            <form
              ref={defectFormRef}
              id="defect-master-form"
              onSubmit={submit}
              noValidate
            >
              <DefectMutationNotice
                notice={notice}
                placement="form"
                onDismiss={() => setNotice(null)}
                onCheck={checkSavedResult}
                onReload={() => void reloadEditing()}
                onRetry={() => defectFormRef.current?.requestSubmit()}
                busy={isSaving || reloadingRecord || verificationCode !== null}
              />
              {formError && !notice ? (
                <UiAlert tone="error" onClose={() => setFormError("")}>
                  {formError}
                </UiAlert>
              ) : null}
              <div className="hn-defect-fields">
                <UiTextField
                  id="defect-code"
                  slotProps={{
                    inputLabel: { shrink: true },
                    htmlInput: { maxLength: DEFECT_TEXT_MAX.defect_code },
                  }}
                  label={t("masterData.defect.colCode")}
                  required
                  fullWidth
                  autoFocus={!editing}
                  value={form.defect_code}
                  placeholder={copy("Nhập mã lỗi", "Enter defect code")}
                  onChange={(event) => {
                    setForm((current) => ({
                      ...current,
                      defect_code: event.target.value,
                    }));
                    setFieldErrors((current) => ({
                      ...current,
                      defect_code: "",
                    }));
                  }}
                  disabled={
                    isSaving || reloadingRecord || notice?.kind === "unknown"
                  }
                  error={Boolean(fieldErrors.defect_code)}
                  helperText={fieldErrors.defect_code}
                />
                <UiTextField
                  id="defect-name"
                  slotProps={{
                    inputLabel: { shrink: true },
                    htmlInput: { maxLength: DEFECT_TEXT_MAX.defect_name },
                  }}
                  label={t("masterData.defect.colName")}
                  required
                  fullWidth
                  autoFocus={Boolean(editing)}
                  value={form.defect_name}
                  placeholder={copy("Nhập tên lỗi / bệnh", "Enter defect name")}
                  onChange={(event) => {
                    setForm((current) => ({
                      ...current,
                      defect_name: event.target.value,
                    }));
                    setFieldErrors((current) => ({
                      ...current,
                      defect_name: "",
                    }));
                  }}
                  disabled={
                    isSaving || reloadingRecord || notice?.kind === "unknown"
                  }
                  error={Boolean(fieldErrors.defect_name)}
                  helperText={fieldErrors.defect_name}
                />
                <UiTextField
                  id="defect-description"
                  slotProps={{
                    inputLabel: { shrink: true },
                    htmlInput: { maxLength: DEFECT_TEXT_MAX.description },
                  }}
                  label={t("masterData.common.description")}
                  fullWidth
                  multiline
                  minRows={3}
                  value={form.description ?? ""}
                  placeholder={copy("Nhập mô tả", "Enter description")}
                  onChange={(event) => {
                    setForm((current) => ({
                      ...current,
                      description: event.target.value,
                    }));
                    setFieldErrors((current) => ({
                      ...current,
                      description: "",
                    }));
                  }}
                  disabled={
                    isSaving || reloadingRecord || notice?.kind === "unknown"
                  }
                  error={Boolean(fieldErrors.description)}
                  helperText={fieldErrors.description}
                />
                <UiTextField
                  id="defect-status"
                  slotProps={{
                    inputLabel: { shrink: true },
                    select: {
                      MenuProps: {
                        slotProps: { paper: { className: "hn-defect-menu" } },
                      },
                    },
                  }}
                  select
                  label={t("masterData.status.label")}
                  fullWidth
                  disabled={
                    isSaving || reloadingRecord || notice?.kind === "unknown"
                  }
                  value={form.status}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      status: event.target.value as MasterStatus,
                    }))
                  }
                >
                  {statusOptions(t).map((option) => (
                    <MenuItem key={option.value} value={option.value}>
                      {option.label}
                    </MenuItem>
                  ))}
                </UiTextField>
              </div>
              {isSaving && (
                <div className="hn-defect-saving" role="status">
                  <span className="hn-defect-loader" />
                  {copy(
                    "Đang lưu thông tin lỗi/bệnh...",
                    "Saving defect information...",
                  )}
                </div>
              )}
            </form>
          </div>
          <footer className="hn-defect-form-footer">
            <ActionButton
              kind="cancel"
              icon={<span />}
              className="hn-defect-secondary"
              onClick={close}
              disabled={isSaving}
            >
              {t("masterData.common.cancel")}
            </ActionButton>
            <ActionButton
              kind="save"
              icon={<span />}
              aria-label={t("masterData.defect.submit")}
              className="hn-defect-primary"
              disabled={
                isSaving ||
                notice?.kind === "unknown" ||
                notice?.kind === "conflict"
              }
              loading={isSaving}
              type="submit"
              form="defect-master-form"
            >
              {isSaving
                ? copy("Đang lưu...", "Saving...")
                : copy("Lưu", "Save")}
            </ActionButton>
          </footer>
        </div>
      </Drawer>
      <UiDialog
        className="hn-defect-dialog hn-defect-discard"
        open={discardOpen}
        onClose={() => setDiscardOpen(false)}
        title={copy("Bạn có thay đổi chưa lưu", "You have unsaved changes")}
        actions={
          <>
            <ActionButton
              kind="confirm"
              icon={<span />}
              className="hn-defect-secondary"
              onClick={closeNow}
            >
              {copy("Bỏ thay đổi", "Discard changes")}
            </ActionButton>
            <ActionButton
              kind="back"
              icon={<span />}
              className="hn-defect-primary"
              autoFocus
              onClick={() => setDiscardOpen(false)}
            >
              {copy("Tiếp tục chỉnh sửa", "Continue editing")}
            </ActionButton>
          </>
        }
      >
        <p>
          {copy(
            "Rời khỏi biểu mẫu sẽ bỏ các thay đổi chưa lưu.",
            "Leaving the form will discard unsaved changes.",
          )}
        </p>
      </UiDialog>
    </div>
  );
}
