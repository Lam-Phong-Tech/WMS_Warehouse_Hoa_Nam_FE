/**
 * MST-PV-01 — DANH MỤC SẢN PHẨM APP PV.
 *
 * Vì sao đứng riêng khỏi SCR-PV-ADM-01 (`/pv-admin`): màn kia là bàn quản trị
 * master (ngành nghề / thẻ / quy tắc gợi ý) và trình bày hồ sơ sản phẩm dưới
 * dạng BẢNG. Ở đây người dùng cần nhìn đúng thứ App PV cho khách xem — lưới thẻ
 * có ẢNH — và cần thêm một sản phẩm lên ứng dụng ngay tại chỗ. Hai nhu cầu đó
 * không nhồi chung một màn được, nên tách trang và đặt dưới nhóm "Danh mục".
 *
 * "Thêm sản phẩm" chọn SKU đang ẩn để duyệt lên App PV. Hồ sơ có sẵn được
 * nạp vào biểu mẫu; Lưu cập nhật thông tin và bật hiển thị trong một giao dịch.
 * Tạo SKU vẫn thuộc MST-01; hồ sơ ẩn trong trang quản trị chưa xuất hiện ở
 * mặt công khai cho đến khi người có quyền xuất bản bật hiển thị.
 *
 * Ảnh được tải qua API của hệ thống; danh sách URL và ảnh đại diện tiếp tục
 * đi cùng payload hồ sơ (xem PvProductImageField).
 */
import { useContext, useMemo, useState, type CSSProperties } from "react";
import { useNavigate } from "react-router-dom";
import { useLanguageStore } from "@/shared/i18n/language.store";
import { localizedEnglish } from "@/shared/i18n/localized-english";
import { ROUTES } from "@/shared/constants/routes";
import { PinnedSidebarContext } from "@/shared/ui/layout/pinned-sidebar-context";
import { PvCatalogSymbol } from "./PvCatalogSymbol";
import { PvCatalogOverviewInfo } from "./PvCatalogOverviewInfo";
import "./pv-product-catalog.css";
import { toast } from "sonner";
import {
  Box,
  Grid,
  UiAutocomplete,
  UiButton,
  Drawer,
  UiPagination,
  UiSelect,
  UiStatusBadge,
  UiTextField,
  useMediaQuery,
} from "@/shared/ui";
import { RADIUS, SEMANTIC_LIGHT as S } from "@/shared/ui/tokens";
import { SearchInput } from "@/shared/components";
import {
  ActionButton,
  ActionIconButton,
  RowActionButton,
} from "@/shared/components/actions";
import {
  AppstoreOutlined,
  CameraOutlined,
  FilterOutlined,
  EyeOutlined,
  UnorderedListOutlined,
} from "@/shared/components/icons";
import {
  ResponsiveDataTable,
  type ResponsiveTableColumn,
} from "@/shared/components/data-display/ResponsiveDataTable";
import { rowActivationProps } from "@/shared/components/data-display/row-activation";
import { LoadingState } from "@/shared/components/data-display/LoadingState";
import { UiStateSurface } from "@/shared/ui";
import { UI_STATE, uiStateProps } from "@/shared/constants/ui-state";
import { SkuLink } from "@/shared/components/data-display/SkuLink";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { useT, type TranslateFn } from "@/shared/i18n/useT";
import { guardBackdropClose } from "@/shared/utils/dialogGuard";
import {
  getMutationErrorMessage,
  normalizeError,
  resolveFormErrors,
} from "@/shared/api/api-error";
import {
  MVP_PAGE_SIZE_OPTIONS,
  resolveApiPagination,
} from "@/shared/components/mvp/mvp-pagination";
import {
  WMS_PERMISSION_CATALOG as P,
  hasAnyWmsPermission,
} from "@/shared/constants/wms-permissions";
import { useAuthStore } from "@/shared/store/auth.store";
import { PvSwitch } from "@/modules/pv/components/PvSwitch";
import { PvProductImageField } from "@/modules/pv/components/PvProductImageField";
import {
  usePvAdminIndustries,
  useApprovePvProfile,
  usePvAdminProfiles,
  usePvAdminTags,
  useSavePvProfile,
  useSetPvPublished,
} from "@/modules/pv/hooks/use-pv";
import type {
  PvAdminProfile,
  PvAdminSimpleMaster,
  PvImage,
} from "@/modules/pv/types/pv.types";

/** Trần mô tả — BE không chặn nên FE tự đặt theo mức chung của dự án. */
const DESCRIPTION_MAX = 500;

/** Cỡ danh sách master đổ vào ô chọn: đủ phủ danh mục của kho, không phân trang. */
const OPTION_PAGE_SIZE = 100;

/**
 * Sentinel "không lọc" của các ô lọc — CHUỖI "ALL" chứ không phải "".
 *
 * `UiSelect` chỉ bật `displayEmpty` khi có `placeholder`; với `value=""` và
 * không placeholder, MUI vẽ một ô TRỐNG TRƠN thay vì nhãn "Tất cả…". Dùng
 * sentinel là đúng quy ước sẵn có của SCR-PV-ADM-01 và các thanh lọc khác.
 */
const FILTER_ALL = "ALL";

/**
 * Field 422 của BE được phép gắn vào ô nào. Giữ nguyên tên field của BE vì form
 * này đặt state theo đúng payload; lỗi thuộc field ngoài danh sách rơi về toast
 * tổng (xem `resolveFormErrors`). `images` nằm trong danh sách để lỗi "quá 8
 * ảnh" / "hai ảnh đại diện" hiện ngay dưới ô ảnh.
 */
const FORM_FIELDS = [
  "sku_id",
  "display_name",
  "description",
  "app_price",
  "images",
] as const;

interface ProfileFormState {
  sku_id: string;
  display_name: string;
  description: string;
  /**
   * KHÔNG có ô nhập trên form (phản hồi người dùng 06/09/2026: người quản kho
   * không xếp tay thứ tự sản phẩm). Vẫn giữ trong state vì `updatePvProfile`
   * gửi cả object: bỏ hẳn field thì mọi lần sửa sẽ nén sort_order của hồ sơ cũ
   * về 0 và xáo lại thứ tự hiển thị trên App PV. Tạo mới thì để 0.
   */
  sort_order: number;
  industry_ids: string[];
  tag_ids: string[];
  images: PvImage[];
  /** Chỉ chữ số (chưa định dạng); "" = chưa công bố giá trên App PV. */
  app_price: string;
}

const EMPTY_FORM: ProfileFormState = {
  sku_id: "",
  display_name: "",
  description: "",
  sort_order: 0,
  industry_ids: [],
  tag_ids: [],
  images: [],
  app_price: "",
};

function priceDigits(value: number | null | undefined): string {
  return value === null || value === undefined ? "" : String(Math.round(value));
}

function formatPrice(digits: string, language: string): string {
  if (digits === "") return "";
  const locale =
    language === "en" ? "en-US" : language === "zh" ? "zh-CN" : "vi-VN";
  return Number(digits).toLocaleString(locale);
}

function masterOptions(rows: PvAdminSimpleMaster[] | undefined) {
  return (rows ?? [])
    .filter((row) => row.status === "ACTIVE")
    .map((row) => ({ value: row.id, label: row.name || row.code }));
}

function primaryImage(profile: PvAdminProfile): PvImage | undefined {
  return (
    profile.images?.find((image) => image.is_primary) ?? profile.images?.[0]
  );
}

/**
 * Kiểu hiển thị danh sách: "ngang" = bảng một dòng một sản phẩm, "hộp" = lưới
 * thẻ có ảnh (đúng thứ App PV cho khách xem).
 *
 * Mặc định là NGANG (yêu cầu người dùng 07/09/2026): việc thường ngày ở màn này
 * là rà nhiều sản phẩm — mã, ngành, trạng thái công bố — nên một dòng một sản
 * phẩm cho nhiều thông tin hơn trong một tầm nhìn. Dạng hộp vẫn là cách xem
 * đúng thứ khách thấy, chỉ đổi thứ tự ưu tiên chứ không bỏ.
 */
type PvCatalogView = "card" | "table";

/**
 * Ảnh đại diện của một hồ sơ, dùng chung cho THẺ và DÒNG.
 *
 * URL ảnh nằm trên CDN ngoài, nên nó CHẾT ĐƯỢC mà DB không hề biết (ảnh bị xoá
 * trên Cloudinary, host cũ ngừng chạy). Không bắt `onError` thì trình duyệt vẽ
 * icon ảnh vỡ + chuỗi alt tràn ra giữa thẻ. Rơi về đúng ô "Chưa có ảnh" để lưới
 * vẫn đọc được và người quản trị thấy ngay sản phẩm nào cần thay ảnh.
 *
 * `compact` = ô nhỏ trong bảng: chỗ đó không đủ cho câu chữ nên trạng thái
 * thiếu/hỏng ảnh nói bằng icon + tooltip, vẫn phân biệt được bằng màu.
 */
function PvCatalogImage({
  profile,
  t,
  compact = false,
}: {
  profile: PvAdminProfile;
  t: TranslateFn;
  compact?: boolean;
}) {
  const image = primaryImage(profile);
  const [broken, setBroken] = useState(false);
  const showImage = Boolean(image) && !broken;
  const fallbackText = broken
    ? t("pv.productCatalog.cardImageBroken")
    : t("pv.productCatalog.cardNoImage");

  return (
    <Box
      className={`pv-catalog-image${compact ? " pv-catalog-image-compact" : ""}`}
      sx={{
        // `position: relative` để ảnh bên trong định vị TUYỆT ĐỐI theo ô này.
        // `height: 100%` trên grid item KHÔNG giải được khi hàng grid tự co
        // (phần trăm chiều cao đối chiếu với hàng, mà hàng lại co theo nội
        // dung): ảnh dọc 502x940 vẫn tràn ra 348px rồi bị `overflow:hidden`
        // cắt, đúng triệu chứng ban đầu. `inset: 0` trên phần tử absolute thì
        // đối chiếu với padding-box — mà `aspect-ratio` đã định nghĩa nó rõ ràng.
        position: "relative",
        aspectRatio: "4 / 3",
        width: compact ? 60 : "100%",
        flex: "none",
        backgroundColor: S.bgSubtle,
        display: "grid",
        placeItems: "center",
        overflow: "hidden",
        borderRadius: compact ? `${RADIUS.control}px` : 0,
      }}
    >
      {showImage && image ? (
        <Box
          component="img"
          src={image.url}
          alt={image.alt_text ?? profile.display_name}
          loading="lazy"
          onError={() => setBroken(true)}
          sx={{
            // `contain` chứ KHÔNG phải `cover`: ảnh sản phẩm do người dùng tự
            // tải lên nên tỉ lệ tuỳ ý — ảnh dọc 502x940 nhét vào khung 4:3 bằng
            // `cover` sẽ bị phóng to rồi cắt cụt trên/dưới, chỉ còn một lát giữa
            // (phản hồi người dùng 06/09/2026). `contain` giữ trọn khung hình,
            // phần thừa để lộ nền `bgSubtle` của ô.
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "contain",
          }}
        />
      ) : compact ? (
        <Box
          component="span"
          title={fallbackText}
          aria-label={fallbackText}
          role="img"
          sx={{
            fontSize: 16,
            lineHeight: 1,
            color: broken ? S.errorText : S.textDisabled,
          }}
          data-testid="pv-catalog-row-no-image"
          data-image-broken={broken || undefined}
        >
          <CameraOutlined />
        </Box>
      ) : (
        <Box
          component="span"
          sx={{
            fontSize: 12,
            color: broken ? S.errorText : S.textDisabled,
            px: 1,
            textAlign: "center",
          }}
          data-testid="pv-catalog-card-no-image"
          data-image-broken={broken || undefined}
        >
          {fallbackText}
        </Box>
      )}
    </Box>
  );
}

function useCanManagePv() {
  const isSuperAdmin = useAuthStore((state) => state.isSuperAdmin);
  const permissionCodes = useAuthStore((state) => state.permissionCodes);
  return {
    canManage: hasAnyWmsPermission(
      permissionCodes,
      [P.PV_MASTER_MANAGE],
      isSuperAdmin,
    ),
    canPublish: hasAnyWmsPermission(
      permissionCodes,
      [P.PV_PUBLISH],
      isSuperAdmin,
    ),
  };
}

/**
 * Thẻ sản phẩm của lưới. Đây là bản NỘI BỘ của `PvProductCard` (mặt công khai):
 * cùng bố cục ảnh + tên + mã để người quản trị thấy đúng thứ khách sẽ thấy,
 * nhưng thêm công tắc hiển thị và nút sửa — hai thứ không bao giờ được lọt sang
 * mặt công khai, nên hai component cố ý không dùng chung.
 */
function PvCatalogCard({
  profile,
  industryNameById,
  canManage,
  canPublish,
  onEdit,
  t,
}: {
  profile: PvAdminProfile;
  industryNameById: Map<string, string>;
  canManage: boolean;
  canPublish: boolean;
  onEdit: () => void;
  t: TranslateFn;
}) {
  const industries = profile.industry_ids
    .map((id) => industryNameById.get(id))
    .filter((name): name is string => Boolean(name));

  return (
    <Box
      className="pv-catalog-card"
      data-testid="pv-catalog-card"
      data-sku-code={profile.sku_code}
      sx={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        backgroundColor: S.bgSurface,
        border: `1px solid ${S.border}`,
        borderRadius: `${RADIUS.card}px`,
        boxShadow: S.shadowCard,
        overflow: "hidden",
      }}
    >
      <PvCatalogImage
        key={primaryImage(profile)?.url ?? profile.id}
        profile={profile}
        t={t}
      />

      <Box
        sx={{
          p: 1.5,
          display: "grid",
          gap: "6px",
          flex: 1,
          minWidth: 0,
        }}
      >
        <Box
          className="pv-catalog-card-name"
          title={profile.display_name}
          sx={{
            minWidth: 0,
            fontWeight: 700,
            fontSize: 14,
            lineHeight: 1.35,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            color: S.textHigh,
          }}
        >
          {profile.display_name}
        </Box>
        <Box sx={{ fontSize: 12, color: S.textMedium }}>
          <SkuLink code={profile.sku_code} />
        </Box>
        <Box component="span" sx={{ fontSize: 12, color: S.textMedium }}>
          {industries.length > 0 ? industries.join(", ") : EMPTY_TEXT}
        </Box>

        <Box
          className="pv-catalog-card-footer"
          sx={{
            marginTop: "auto",
            pt: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 1,
            minWidth: 0,
          }}
        >
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 0.75,
              minWidth: 0,
              flex: "1 1 auto",
            }}
          >
            <UiStatusBadge
              tone={profile.published ? "success" : "neutral"}
              label={
                profile.published
                  ? t("pv.admin.publishedShown")
                  : t("pv.admin.publishedHidden")
              }
            />
          </Box>
          <RowActionButton
            className="pv-catalog-card-action"
            kind="edit"
            label={t("pv.productCatalog.editAction")}
            disabled={!canManage && !canPublish}
            onClick={onEdit}
            data-testid="pv-catalog-edit"
            sx={{ ml: "auto", flex: "0 0 auto" }}
          />
        </Box>
      </Box>
    </Box>
  );
}

export function PvProductCatalogPage() {
  const navigate = useNavigate();
  const t = useT();
  const { canManage, canPublish } = useCanManagePv();
  const language = useLanguageStore((state) => state.language);
  const copy = (vi: string, en: string) =>
    language === "vi" ? vi : localizedEnglish(en);
  // Sidebar mở + ghim làm vùng nội dung hẹp lại; cột trạng thái chỉ cần nhãn
  // ngắn để không xuống dòng. Tablet cũng dùng nhãn ngắn vì sidebar luôn ở
  // dạng drawer; desktop thu gọn sidebar vẫn giữ nhãn đầy đủ.
  const sidebarPinned = useContext(PinnedSidebarContext);
  const isTablet = useMediaQuery("(max-width: 979.98px)");
  const compactStatusHeader = sidebarPinned || isTablet;
  const [overviewOpen, setOverviewOpen] = useState(() => {
    try {
      return (
        window.sessionStorage.getItem("hn-pv-catalog-overview-open") === "true"
      );
    } catch {
      return false;
    }
  });
  const [filtersOpen, setFiltersOpen] = useState(false);
  // Đổi cách xem không làm mất trang và các điều kiện lọc đang chọn.
  const [view, setView] = useState<PvCatalogView>("table");
  const [keyword, setKeyword] = useState("");
  const [industryFilter, setIndustryFilter] = useState(FILTER_ALL);
  const [publishedFilter, setPublishedFilter] = useState(FILTER_ALL);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(MVP_PAGE_SIZE_OPTIONS[1]);

  const industries = usePvAdminIndustries({
    status: "ACTIVE",
    per_page: String(OPTION_PAGE_SIZE),
  });
  const tags = usePvAdminTags({
    status: "ACTIVE",
    per_page: String(OPTION_PAGE_SIZE),
  });
  const profiles = usePvAdminProfiles({
    keyword,
    ...(publishedFilter === FILTER_ALL ? {} : { published: publishedFilter }),
    page: String(page),
    per_page: String(pageSize),
  });

  const saveProfile = useSavePvProfile();
  const approveProfile = useApprovePvProfile();
  const setPublished = useSetPvPublished();

  const industryOptions = useMemo(
    () => masterOptions(industries.data?.data),
    [industries.data],
  );
  const tagOptions = useMemo(() => masterOptions(tags.data?.data), [tags.data]);
  const industryNameById = useMemo(
    () =>
      new Map(industryOptions.map((option) => [option.value, option.label])),
    [industryOptions],
  );

  const rows = useMemo(() => profiles.data?.data ?? [], [profiles.data]);
  // Chuỗi rỗng cũng là "không lọc": nhánh Autocomplete của UiSelect từng trả
  // "" khi bấm ×, và nếu coi đó là một industry_id thật thì mọi dòng đều bị loại.
  const activeIndustry =
    industryFilter === FILTER_ALL || industryFilter === ""
      ? ""
      : industryFilter;
  // Ngành nghề lọc phía CLIENT: `GET /pv-admin/resources/product-profiles`
  // không nhận industry_id, và mapping ngành nằm ở bảng phụ nên không thể suy ra
  // từ tham số hiện có. Lọc trên trang hiện tại là đúng phạm vi người dùng đang
  // nhìn; đừng dựng phân trang riêng cho nó.
  const visibleRows = useMemo(
    () =>
      activeIndustry
        ? rows.filter((row) => row.industry_ids.includes(activeIndustry))
        : rows,
    [rows, activeIndustry],
  );

  // `PvPageMeta` khai tường minh từng khoá (không có index signature) nên không
  // khớp `ApiMeta`; hai type mô tả CÙNG một meta phân trang của BE, chỉ khác
  // mức chặt. Ép sang Record ở đúng một chỗ này thay vì nới lỏng PvPageMeta —
  // nới lỏng nó là mở đường cho khoá lạ lọt vào hợp đồng App PV.
  const pagination = resolveApiPagination(
    profiles.data?.meta as Record<string, unknown> | undefined,
    { page, pageSize, rowCount: rows.length },
  );

  /**
   * Đổi điều kiện lọc mà vẫn đứng ở trang 7 thì danh sách rỗng một cách khó
   * hiểu, nên mọi thay đổi lọc đều kéo về trang 1.
   *
   * Đặt ở HÀM XỬ LÝ chứ không phải `useEffect([keyword, ...])`: effect chạy SAU
   * khi đã render (và đã fetch) một lượt với cặp lọc-mới + trang-cũ, tức là
   * thêm một vòng render và một request thừa mỗi lần gõ vào ô tìm.
   */
  function applyFilter(patch: () => void) {
    patch();
    setPage(1);
  }

  // ---- hộp thoại thêm / sửa -------------------------------------------------
  const [dialogMode, setDialogMode] = useState<"create" | "edit" | null>(null);
  const [editing, setEditing] = useState<PvAdminProfile | null>(null);
  const [form, setForm] = useState<ProfileFormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [imagesBusy, setImagesBusy] = useState(false);
  const [skuKeyword, setSkuKeyword] = useState("");

  // A hidden profile is eligible even when it already appears in the table.
  const skuQuery = usePvAdminProfiles(
    {
      keyword: skuKeyword,
      sku_status: "ACTIVE",
      published: "0",
      per_page: "20",
    },
    { enabled: dialogMode === "create", fresh: true },
  );
  const skuOptions = useMemo(() => {
    if (dialogMode !== "create" || skuQuery.isFetching) return [];
    return (skuQuery.data?.data ?? [])
      .filter((sku) => !sku.published && sku.sku_status === "ACTIVE")
      .map((sku) => ({
        value: sku.sku_id,
        label: `${sku.sku_code} — ${sku.sku_name}`,
      }));
  }, [dialogMode, skuQuery.data, skuQuery.isFetching]);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setErrors({});
    setSkuKeyword("");
    setDialogMode("create");
  }

  function openEdit(row: PvAdminProfile) {
    setEditing(row);
    setForm({
      sku_id: row.sku_id,
      display_name: row.display_name,
      description: row.description ?? "",
      sort_order: row.sort_order ?? 0,
      industry_ids: row.industry_ids,
      tag_ids: row.tag_ids,
      images: row.images ?? [],
      app_price: priceDigits(row.app_price),
    });
    setErrors({});
    setDialogMode("edit");
  }

  function closeDialog() {
    setDialogMode(null);
    setEditing(null);
  }

  function patchForm(patch: Partial<ProfileFormState>, clearKey?: string) {
    setForm((current) => ({ ...current, ...patch }));
    if (clearKey) {
      setErrors((current) =>
        current[clearKey] ? { ...current, [clearKey]: "" } : current,
      );
    }
  }

  async function submit() {
    if (imagesBusy) return;
    const nextErrors: Record<string, string> = {};
    const displayName = form.display_name.trim();
    const description = form.description.trim();

    if (dialogMode === "create" && !form.sku_id) {
      nextErrors.sku_id = t("pv.productCatalog.errSku");
    }
    if (!displayName) nextErrors.display_name = t("pv.admin.errDisplayName");
    else if (displayName.length > 255) {
      nextErrors.display_name = t("shared.validation.textMaxLength", {
        max: 255,
      });
    }
    if (description.length > DESCRIPTION_MAX) {
      nextErrors.description = t("shared.validation.textMaxLength", {
        max: DESCRIPTION_MAX,
      });
    }
    if (form.app_price !== "" && !/^\d{1,12}$/.test(form.app_price)) {
      nextErrors.app_price = t("pv.productCatalog.errAppPrice");
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        sku_id: dialogMode === "create" ? form.sku_id : undefined,
        display_name: displayName,
        description: description || null,
        sort_order: form.sort_order,
        industry_ids: form.industry_ids,
        tag_ids: form.tag_ids,
        images: form.images,
        app_price: form.app_price === "" ? null : Number(form.app_price),
      };
      if (dialogMode === "create") {
        if (!editing || !canPublish) {
          setErrors({ sku_id: t("pv.productCatalog.errSku") });
          return;
        }
        await approveProfile.mutateAsync({
          skuId: form.sku_id,
          version: editing.version,
          payload,
        });
      } else {
        await saveProfile.mutateAsync({
          id: editing?.id,
          version: editing?.version,
          payload,
        });
      }
      toast.success(
        dialogMode === "create"
          ? t("pv.productCatalog.created")
          : t("pv.productCatalog.updated"),
      );
      closeDialog();
    } catch (error) {
      // A concurrently published candidate is no longer eligible for approval.
      const normalized = normalizeError(error);
      if (normalized.status === 409) {
        setErrors({
          sku_id: copy(
            "SKU đã hiển thị trên App PV. Vui lòng chọn lại sản phẩm đang ẩn.",
            "This SKU is already visible on App PV. Select a hidden product again.",
          ),
        });
        void skuQuery.refetch();
        return;
      }
      // Lỗi thuộc một ô cụ thể thì hiện ngay dưới ô đó; toast chỉ báo phần còn
      // lại để không lặp cùng một câu ở hai nơi.
      const { fieldErrors, message } = resolveFormErrors(error, FORM_FIELDS);
      setErrors((current) => ({ ...current, ...fieldErrors }));
      if (message) toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  async function togglePublish(row: PvAdminProfile, next: boolean) {
    try {
      const result = await setPublished.mutateAsync({
        skuId: row.sku_id,
        published: next,
        profileVersion: row.version,
      });
      setEditing((current) =>
        current?.id === row.id
          ? { ...current, published: next, version: result.pv_profile_version }
          : current,
      );
      toast.success(next ? t("pv.admin.publishOn") : t("pv.admin.publishOff"));
    } catch (error) {
      const normalized = normalizeError(error);
      if (normalized.status === 412 || normalized.status === 428) {
        await profiles.refetch();
        closeDialog();
        toast.error(t("pv.admin.publishStale"));
        return;
      }
      toast.error(getMutationErrorMessage(error));
    }
  }

  /**
   * Cột của DẠNG NGANG — cùng bộ thông tin với thẻ, chỉ đổi cách xếp: ảnh thu
   * nhỏ, tên + mã, trạng thái hiển thị. Nút mũi tên đi qua
   * `renderRowActions` để nó hiện ở cả bảng desktop lẫn card mobile của
   * ResponsiveDataTable.
   *
   * Sắp xếp là client-side trên ĐÚNG trang đang xem (`sortAccessor`), cùng cách
   * bảng hồ sơ ở SCR-PV-ADM-01 làm — endpoint hồ sơ không nhận tham số sort.
   */
  const tableColumns: ResponsiveTableColumn<PvAdminProfile>[] = [
    {
      key: "row_number",
      header: "#",
      width: "5%",
      align: "center",
      hideOnMobile: true,
      render: () => <span className="pv-catalog-row-number" />,
    },
    {
      key: "display_name",
      header: copy("Sản phẩm", "Product"),
      width: "44%",
      sortAccessor: (row) => row.display_name,
      truncate: 0,
      render: (row) => (
        <div className="pv-catalog-product">
          <PvCatalogImage
            key={primaryImage(row)?.url ?? row.id}
            profile={row}
            t={t}
            compact
          />
          <div className="pv-catalog-product-text">
            <span className="pv-catalog-product-name" title={row.display_name}>
              {row.display_name}
            </span>
            <span className="pv-catalog-product-sku">{row.sku_code}</span>
          </div>
        </div>
      ),
    },
    {
      key: "sku_code",
      header: copy("Mã sản phẩm / SKU", "Product code / SKU"),
      width: "26%",
      sortAccessor: (row) => row.sku_code,
      render: (row) => (
        <span onClick={(event) => event.stopPropagation()}>
          <SkuLink id={row.sku_id} code={row.sku_code} />
        </span>
      ),
    },
    {
      key: "published",
      header: compactStatusHeader
        ? copy("Trạng thái", "Status")
        : copy("Trạng thái hiển thị", "Visibility"),
      width: "15%",
      sortType: "value",
      sortAccessor: (row) => Number(row.published),
      truncate: 0,
      render: (row) => (
        <span
          className="pv-catalog-status"
          data-tone={row.published ? "success" : "neutral"}
        >
          {row.published
            ? t("pv.admin.publishedShown")
            : t("pv.admin.publishedHidden")}
        </span>
      ),
    },
  ];

  const isFilterActive =
    keyword.trim() !== "" ||
    Boolean(activeIndustry) ||
    publishedFilter !== FILTER_ALL;
  const withoutImage = visibleRows.filter(
    (row) => (row.images?.length ?? 0) === 0,
  ).length;

  const statReady = profiles.data !== undefined;
  const shown = visibleRows.filter((row) => row.published).length;
  const stats = [
    {
      icon: "grid",
      tone: "blue",
      value: pagination.total,
      label: copy("Tổng sản phẩm", "Total products"),
      detail: copy(
        "Tổng kết quả theo từ khóa và trạng thái; nhóm sản phẩm lọc trong trang hiện tại",
        "Total matches for search and visibility; product group filters the current page",
      ),
    },
    {
      icon: "eye",
      tone: "success",
      value: shown,
      label: t("pv.admin.publishedShown"),
      detail: copy("Trong trang hiện tại", "On the current page"),
    },
    {
      icon: "eye-off",
      tone: "neutral",
      value: visibleRows.length - shown,
      label: t("pv.admin.publishedHidden"),
      detail: copy("Trong trang hiện tại", "On the current page"),
    },
    {
      icon: "image",
      tone: "warning",
      value: withoutImage,
      label: copy("Chưa có ảnh", "No image"),
      detail: copy("Trong trang hiện tại", "On the current page"),
    },
  ] as const;

  const industryFilterControl = (
    <UiSelect
      value={industryFilter}
      onChange={(next) => applyFilter(() => setIndustryFilter(next))}
      // "Tất cả" là mặc định: không hiện nút × khi đang chọn nó.
      // Nếu người dùng xoá một nhóm đã chọn, trả về đúng sentinel
      // ALL thay vì "" — nếu không danh sách sẽ lọc theo chuỗi rỗng
      // và rơi vào trạng thái "Không có kết quả phù hợp".
      clearValue={FILTER_ALL}
      aria-label={t("pv.admin.industryFilterAria")}
      minWidth={0}
      fullWidth
      menuClassName="pv-catalog-menu"
      placeholder={copy("Nhóm sản phẩm: Tất cả", "Product group: All")}
      options={[
        {
          value: FILTER_ALL,
          label: copy("Nhóm sản phẩm: Tất cả", "Product group: All"),
        },
        ...industryOptions.map((option) => ({
          ...option,
          label: `${copy("Nhóm sản phẩm", "Product group")}: ${option.label}`,
        })),
      ]}
      data-testid="pv-catalog-industry-filter"
    />
  );

  return (
    <Box className="pv-catalog-page" data-testid="pv-product-catalog-page">
      <header className="pv-catalog-heading">
        <div>
          <h1 id="pv-catalog-title">
            {copy("Sản phẩm trên App PV", "App PV products")}
          </h1>
        </div>
        <div className="pv-catalog-heading-actions">
          <button
            type="button"
            className="pv-catalog-overview-header-toggle"
            aria-label={copy("Tổng quan danh mục", "Catalog overview")}
            title={copy("Tổng quan danh mục", "Catalog overview")}
            aria-expanded={overviewOpen}
            aria-controls="pv-catalog-overview-content"
            onClick={() => {
              const nextOpen = !overviewOpen;
              setOverviewOpen(nextOpen);
              try {
                window.sessionStorage.setItem(
                  "hn-pv-catalog-overview-open",
                  String(nextOpen),
                );
              } catch {
                // The toggle remains usable when browser storage is unavailable.
              }
            }}
          >
            <AppstoreOutlined aria-hidden="true" />
          </button>
          <UiButton
            onClick={() => navigate(ROUTES.PV_CATALOG)}
            appearance="outlined"
            startIcon={<EyeOutlined />}
          >
            {copy("Xem trước App PV", "Preview App PV")}
          </UiButton>
          <ActionButton
            kind="create"
            disabled={!canManage || !canPublish}
            onClick={openCreate}
            data-testid="pv-catalog-add"
          >
            {t("pv.productCatalog.addAction")}
          </ActionButton>
        </div>
      </header>

      <section
        className={`pv-catalog-panel${overviewOpen ? "" : " is-collapsed"}`}
        aria-labelledby="pv-catalog-overview-title"
        hidden={!overviewOpen}
      >
        <div className="pv-catalog-panel-heading">
          <h2 id="pv-catalog-overview-title">
            {copy("Tổng quan danh mục", "Catalog overview")}
          </h2>
          <PvCatalogOverviewInfo
            label={copy(
              "Thông tin tổng quan danh mục",
              "Catalog overview information",
            )}
            scopeText={copy(
              "Theo trạng thái hiển thị trên App PV · Thống kê trạng thái trong trang hiện tại",
              "App PV visibility · Status counts on the current page",
            )}
            stockText={copy(
              "Trạng thái hiển thị trên App PV không làm thay đổi số lượng tồn kho.",
              "App PV visibility does not change stock quantities.",
            )}
          />
        </div>
        <div id="pv-catalog-overview-content" hidden={!overviewOpen}>
          <div className="pv-catalog-stats" aria-busy={profiles.isFetching}>
            {stats.map((stat) => (
              <div
                key={stat.icon}
                className="pv-catalog-stat"
                data-tone={stat.tone}
                title={stat.detail}
              >
                <span className="pv-catalog-stat-icon">
                  <PvCatalogSymbol name={stat.icon} />
                </span>
                <div>
                  <strong>
                    {statReady
                      ? stat.value.toLocaleString(
                          language === "vi"
                            ? "vi-VN"
                            : language === "zh"
                              ? "zh-CN"
                              : "en-US",
                        )
                      : "—"}
                  </strong>
                  <span>{stat.label}</span>
                </div>
              </div>
            ))}
          </div>
          {!canPublish ? (
            <p className="pv-catalog-permission-note">
              {t("pv.admin.leadNoPublish")}
            </p>
          ) : null}
        </div>
      </section>

      <section
        className="pv-catalog-filter-panel"
        aria-label={copy("Bộ lọc tìm kiếm", "Search filters")}
      >
        <div className="pv-catalog-filters">
          <div className="pv-catalog-search">
            <SearchInput
              id="pv-catalog-search-input"
              width="100%"
              value={keyword}
              onChange={(next) => applyFilter(() => setKeyword(next))}
              placeholder={copy(
                "Tên sản phẩm, mã sản phẩm hoặc SKU...",
                "Product name, product code or SKU...",
              )}
              data-testid="pv-catalog-search"
            />
          </div>
          {isTablet ? null : (
            <div className="pv-catalog-filter">{industryFilterControl}</div>
          )}
          <div className="pv-catalog-filter">
            <UiSelect
              value={publishedFilter}
              onChange={(next) => applyFilter(() => setPublishedFilter(next))}
              aria-label={t("pv.admin.publishedFilterAria")}
              minWidth={0}
              fullWidth
              menuClassName="pv-catalog-menu"
              placeholder={copy("Trạng thái: Tất cả", "Status: All")}
              options={[
                {
                  value: FILTER_ALL,
                  label: copy("Trạng thái: Tất cả", "Status: All"),
                },
                {
                  value: "true",
                  label: `${copy("Trạng thái", "Status")}: ${t("pv.admin.publishedShown")}`,
                },
                {
                  value: "false",
                  label: `${copy("Trạng thái", "Status")}: ${t("pv.admin.publishedHidden")}`,
                },
              ]}
              data-testid="pv-catalog-published-filter"
            />
          </div>
          <button
            type="button"
            className="pv-catalog-filter-toggle"
            aria-expanded={filtersOpen}
            aria-controls="pv-catalog-filters-content"
            onClick={() => setFiltersOpen((current) => !current)}
          >
            <FilterOutlined aria-hidden="true" />
            {copy("Bộ lọc", "Filters")}
          </button>
        </div>
        <div
          id="pv-catalog-filters-content"
          className="pv-catalog-extra-filters"
          hidden={!filtersOpen}
        >
          {isTablet ? (
            <div className="pv-catalog-filter">{industryFilterControl}</div>
          ) : null}
          <div className="pv-catalog-view-filter">
            <span>{copy("Cách hiển thị", "View")}</span>
            <div
              className="pv-catalog-view-tabs"
              role="group"
              aria-label={t("pv.productCatalog.viewTablistAria")}
            >
              <button
                type="button"
                aria-pressed={view === "table"}
                data-testid="pv-catalog-view-table"
                onClick={() => setView("table")}
              >
                <UnorderedListOutlined aria-hidden="true" />{" "}
                {t("pv.productCatalog.viewTable")}
              </button>
              <button
                type="button"
                aria-pressed={view === "card"}
                data-testid="pv-catalog-view-card"
                onClick={() => setView("card")}
              >
                <AppstoreOutlined aria-hidden="true" />{" "}
                {t("pv.productCatalog.viewCard")}
              </button>
            </div>
          </div>
        </div>
      </section>

      <section
        className="pv-catalog-panel pv-catalog-list-panel"
        aria-label={copy("Danh sách sản phẩm", "Product list")}
      >
        <div className="pv-catalog-results" aria-busy={profiles.isFetching}>
          {profiles.isLoading ? (
            <LoadingState tip={t("pv.common.loading")} />
          ) : profiles.isError ? (
            <UiStateSurface
              kind="error"
              description={getMutationErrorMessage(profiles.error)}
              action={
                <ActionButton
                  kind="refresh"
                  onClick={() => void profiles.refetch()}
                >
                  {t("common.retry")}
                </ActionButton>
              }
            />
          ) : visibleRows.length === 0 ? (
            <Box {...uiStateProps(UI_STATE.EMPTY)}>
              <UiStateSurface
                kind="empty"
                title={
                  isFilterActive
                    ? t("pv.common.noMatch")
                    : t("pv.productCatalog.emptyTitle")
                }
                description={
                  isFilterActive ? undefined : t("pv.productCatalog.emptyHint")
                }
                action={
                  isFilterActive ? null : (
                    <ActionButton
                      kind="create"
                      disabled={!canManage}
                      onClick={openCreate}
                    >
                      {t("pv.productCatalog.addAction")}
                    </ActionButton>
                  )
                }
              />
            </Box>
          ) : view === "table" ? (
            <Box
              className="pv-catalog-table"
              data-testid="pv-catalog-table"
              style={
                {
                  "--pv-row-start":
                    (pagination.current - 1) * pagination.pageSize,
                } as CSSProperties
              }
            >
              <ResponsiveDataTable<PvAdminProfile>
                columns={tableColumns}
                rows={visibleRows}
                rowKey={(row) => row.id}
                onRowClick={canManage || canPublish ? openEdit : undefined}
                mobileBreakpoint="sm"
                actionColumnWidth={96}
                hideActionHeader
                headerCellStyle={{
                  backgroundColor: "var(--ops-table-header)",
                  backgroundImage: "none",
                  color: "var(--ops-heading)",
                  fontSize: 16,
                  lineHeight: "24px",
                  fontWeight: 800,
                  letterSpacing: "0.02em",
                  textTransform: "uppercase",
                  padding: "12px 18px",
                  borderBottom: "1px solid var(--pv-line)",
                }}
                renderRowActions={(row) => (
                  <button
                    type="button"
                    className="pv-catalog-detail-link"
                    aria-label={`${t("pv.productCatalog.editAction")}: ${row.display_name}`}
                    disabled={!canManage && !canPublish}
                    onClick={() => openEdit(row)}
                    data-testid="pv-catalog-edit"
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
                )}
              />
            </Box>
          ) : (
            <Grid
              className="pv-catalog-grid"
              container
              spacing={2}
              data-testid="pv-catalog-grid"
            >
              {visibleRows.map((row) => (
                <Grid
                  key={row.id}
                  size={{ xs: 12, sm: 6, md: 4, lg: 3 }}
                  {...rowActivationProps<HTMLDivElement>(
                    () => openEdit(row),
                    canManage || canPublish,
                  )}
                >
                  <PvCatalogCard
                    profile={row}
                    industryNameById={industryNameById}
                    canManage={canManage}
                    canPublish={canPublish}
                    onEdit={() => openEdit(row)}
                    t={t}
                  />
                </Grid>
              ))}
            </Grid>
          )}
        </div>
        {pagination.total > 0 ? (
          <div className="pv-catalog-pagination">
            <span>
              {copy("Hiển thị", "Showing")}{" "}
              {!activeIndustry
                ? `${(pagination.current - 1) * pagination.pageSize + 1} – ${Math.min(pagination.current * pagination.pageSize, pagination.total)}`
                : `${visibleRows.length} ${copy("kết quả trong trang", "matches on this page")}`}{" "}
              /{" "}
              {pagination.total.toLocaleString(
                language === "vi"
                  ? "vi-VN"
                  : language === "zh"
                    ? "zh-CN"
                    : "en-US",
              )}{" "}
              {copy("sản phẩm", "products")}
            </span>
            <UiPagination
              showTotal={false}
              page={pagination.current}
              pageSize={pagination.pageSize}
              total={pagination.total}
              onPageChange={setPage}
              onPageSizeChange={(size) => applyFilter(() => setPageSize(size))}
              pageSizeOptions={[...MVP_PAGE_SIZE_OPTIONS]}
              disabled={profiles.isFetching}
            />
          </div>
        ) : null}
      </section>
      <Drawer
        className="pv-catalog-dialog pv-catalog-form-drawer"
        anchor="right"
        open={dialogMode !== null}
        onClose={guardBackdropClose(closeDialog)}
        slotProps={{
          paper: {
            "aria-label":
              dialogMode === "create"
                ? t("pv.productCatalog.dialogCreateTitle")
                : t("pv.productCatalog.dialogEditTitle"),
          },
        }}
      >
        <div className="pv-catalog-form-shell">
          <header className="pv-catalog-form-header">
            {dialogMode === "create" ? (
              <strong>{t("pv.productCatalog.dialogCreateTitle")}</strong>
            ) : (
              <Box
                className="pv-catalog-form-sku"
                role="group"
                aria-label={t("pv.productCatalog.skuField")}
              >
                <span>{t("pv.productCatalog.skuField")}</span>
                <strong>{editing?.sku_code}</strong>
                {editing?.sku_name && editing.sku_name !== editing.sku_code ? (
                  <span className="pv-catalog-form-sku-name">
                    {editing.sku_name}
                  </span>
                ) : null}
              </Box>
            )}
            <ActionIconButton
              kind="close"
              label={t("common.close")}
              onClick={closeDialog}
              disabled={saving}
            />
          </header>
          <div className="pv-catalog-form-body">
            <Grid container spacing={1.5} sx={{ pt: 0.5 }}>
              {dialogMode === "create" ? (
                <Grid size={{ xs: 12, sm: 6 }}>
                  <UiAutocomplete
                    filterMode="server"
                    required
                    disabled={saving || !canManage}
                    label={t("pv.productCatalog.skuField")}
                    value={form.sku_id || null}
                    options={skuOptions}
                    loading={skuQuery.isFetching}
                    onInputChange={setSkuKeyword}
                    noOptionsText={t("pv.productCatalog.skuNoOption")}
                    onChange={(next) => {
                      const skuId = next ? String(next) : "";
                      const picked = (skuQuery.data?.data ?? []).find(
                        (sku) => sku.sku_id === skuId,
                      );
                      setEditing(picked ?? null);
                      setForm(
                        picked
                          ? {
                              sku_id: skuId,
                              display_name:
                                picked.display_name || picked.sku_name,
                              description: picked.description ?? "",
                              sort_order: picked.sort_order ?? 0,
                              industry_ids: picked.industry_ids,
                              tag_ids: picked.tag_ids,
                              images: picked.images ?? [],
                              app_price: priceDigits(picked.app_price),
                            }
                          : EMPTY_FORM,
                      );
                      setErrors({});
                    }}
                    error={Boolean(errors.sku_id)}
                    helperText={
                      errors.sku_id ||
                      (skuQuery.isError
                        ? copy(
                            "Không tải được danh sách SKU đang ẩn. Đóng và mở lại để thử lại.",
                            "Could not load hidden SKUs. Close and reopen to retry.",
                          )
                        : copy(
                            "Chọn SKU đang ẩn. Bấm Lưu để hiển thị sản phẩm trên App PV.",
                            "Select a hidden SKU. Save to make it visible on App PV.",
                          ))
                    }
                    data-testid="pv-catalog-sku-picker"
                  />
                </Grid>
              ) : null}

              {/* Không có ô "Thứ tự hiển thị": xem chú thích của `sort_order` trong
              ProfileFormState. */}
              <Grid size={{ xs: 12, sm: dialogMode === "edit" ? 12 : 6 }}>
                <UiTextField
                  required
                  disabled={saving || !canManage}
                  fullWidth
                  label={t("pv.admin.displayName")}
                  value={form.display_name}
                  onChange={(event) =>
                    patchForm(
                      { display_name: event.target.value },
                      "display_name",
                    )
                  }
                  error={Boolean(errors.display_name)}
                  helperText={errors.display_name}
                  slotProps={{ htmlInput: { maxLength: 255 } }}
                />
              </Grid>

              <Grid size={12}>
                <UiTextField
                  fullWidth
                  disabled={saving || !canManage}
                  multiline
                  minRows={2}
                  label={t("pv.admin.description")}
                  value={form.description}
                  onChange={(event) =>
                    patchForm(
                      { description: event.target.value },
                      "description",
                    )
                  }
                  error={Boolean(errors.description)}
                  helperText={errors.description}
                  slotProps={{ htmlInput: { maxLength: DESCRIPTION_MAX } }}
                />
              </Grid>

              <Grid size={{ xs: 12, sm: 6 }}>
                <UiAutocomplete
                  multiple
                  disabled={saving || !canManage}
                  label={t("pv.admin.industry")}
                  value={form.industry_ids}
                  onChange={(next) =>
                    patchForm({ industry_ids: next.map(String) })
                  }
                  options={industryOptions}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <UiAutocomplete
                  multiple
                  disabled={saving || !canManage}
                  label={t("pv.admin.tags")}
                  value={form.tag_ids}
                  onChange={(next) => patchForm({ tag_ids: next.map(String) })}
                  options={tagOptions}
                />
              </Grid>

              {editing ? (
                <>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <UiTextField
                      fullWidth
                      disabled
                      label={t("pv.productCatalog.warehousePrice")}
                      value={
                        editing.warehouse_price === null ||
                        editing.warehouse_price === undefined
                          ? t("pv.productCatalog.noWarehousePrice")
                          : `${formatPrice(priceDigits(editing.warehouse_price), language)} ${t("pv.productCatalog.currencySuffix")}`
                      }
                      helperText={t("pv.productCatalog.warehousePriceHint")}
                      data-testid="pv-catalog-warehouse-price"
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <UiTextField
                      fullWidth
                      disabled={saving || !canManage}
                      label={t("pv.productCatalog.appPrice")}
                      value={formatPrice(form.app_price, language)}
                      onChange={(event) =>
                        patchForm(
                          {
                            app_price: event.target.value
                              .replace(/\D/g, "")
                              .replace(/^0+(?=\d)/, "")
                              .slice(0, 12),
                          },
                          "app_price",
                        )
                      }
                      error={Boolean(errors.app_price)}
                      helperText={
                        errors.app_price || t("pv.productCatalog.appPriceHint")
                      }
                      slotProps={{
                        htmlInput: {
                          inputMode: "numeric",
                          "data-testid": "pv-catalog-app-price",
                        },
                        input: {
                          endAdornment: (
                            <span className="pv-catalog-price-suffix">
                              {t("pv.productCatalog.currencySuffix")}
                            </span>
                          ),
                        },
                      }}
                    />
                    {editing.warehouse_price !== null &&
                    editing.warehouse_price !== undefined &&
                    canManage &&
                    form.app_price !== priceDigits(editing.warehouse_price) ? (
                      <UiButton
                        appearance="text"
                        size="small"
                        disabled={saving}
                        onClick={() =>
                          patchForm(
                            { app_price: priceDigits(editing.warehouse_price) },
                            "app_price",
                          )
                        }
                        data-testid="pv-catalog-use-warehouse-price"
                      >
                        {t("pv.productCatalog.useWarehousePrice")}
                      </UiButton>
                    ) : null}
                  </Grid>
                </>
              ) : null}

              {dialogMode === "edit" && editing && (
                <Grid size={12}>
                  <Box className="pv-catalog-publish-field">
                    <span>
                      {copy("Hiển thị trên App PV", "Visible on the PV App")}
                    </span>
                    <PvSwitch
                      checked={editing.published}
                      onChange={(next) => void togglePublish(editing, next)}
                      disabled={!canPublish || saving || setPublished.isPending}
                      aria-label={t("pv.admin.publishSwitchAria")}
                      data-testid="pv-catalog-publish-switch"
                    />
                    <span>
                      {editing.published
                        ? t("pv.admin.publishedShown")
                        : t("pv.admin.publishedHidden")}
                    </span>
                  </Box>
                </Grid>
              )}

              <Grid size={12}>
                {dialogMode !== null && (
                  <PvProductImageField
                    key={editing?.id ?? "create"}
                    value={form.images}
                    onChange={(images) => patchForm({ images }, "images")}
                    onBusyChange={setImagesBusy}
                    disabled={saving || !canManage}
                    error={errors.images}
                  />
                )}
              </Grid>
            </Grid>
          </div>
          <footer className="pv-catalog-form-footer">
            <ActionButton kind="cancel" onClick={closeDialog} disabled={saving}>
              {t("pv.common.cancel")}
            </ActionButton>
            <ActionButton
              kind="save"
              onClick={() => void submit()}
              disabled={
                saving ||
                imagesBusy ||
                !canManage ||
                setPublished.isPending ||
                (dialogMode === "create" && !canPublish)
              }
              data-testid="pv-catalog-submit"
            >
              {saving ? t("pv.common.saving") : t("pv.common.save")}
            </ActionButton>
          </footer>
        </div>
      </Drawer>
    </Box>
  );
}

export default PvProductCatalogPage;
