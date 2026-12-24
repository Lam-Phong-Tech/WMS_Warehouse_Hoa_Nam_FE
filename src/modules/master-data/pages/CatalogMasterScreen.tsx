import { useEffect, useMemo, useState, type ReactElement } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { invalidateMasterDerived } from "@/shared/cache/invalidation";
import { useLanguageStore } from "@/shared/i18n/language.store";
import { localizedEnglish } from "@/shared/i18n/localized-english";
import { CatalogFeedback, CatalogNotice } from "../components/CatalogFeedback";
import "./catalog-master.css";
import {
  AppstoreOutlined,
  ApartmentOutlined,
  SearchOutlined,
  FileTextOutlined,
  InboxOutlined,
  ShopOutlined,
  TagOutlined,
  ThunderboltOutlined,
} from "@/shared/components/icons";
import { TruncatedText } from "@/shared/components/data-display/TruncatedText";
import { mvpRowNumber } from "@/shared/components/mvp/MvpSelectionCell";
import { ResponsiveDataTable } from "@/shared/components";
import type { ResponsiveTableColumn } from "@/shared/components";
import {
  catalogMasterSupportsBrand,
  createCatalogMaster,
  getActiveBrandOptions,
  getActiveItemCategoryOptions,
  getCatalogMasters,
  catalogMasterHasMisa,
  catalogMasterIsCreateOnly,
  getItemCategoryMisaStatus,
  getUnitMisaStatus,
  pushItemCategoryToMisa,
  pushUnitToMisa,
  syncItemCategoriesFromMisa,
  syncUnitsFromMisa,
  updateCatalogMaster,
  type CatalogMasterKind,
  type CatalogMasterPayload,
  type CatalogMasterRecord,
} from "@/modules/master-data/services/catalog-master.service";
import {
  isMisaPendingOverdue,
  misaPendingRefetch,
} from "@/modules/master-data/services/misa-pending";
import type { MasterStatus } from "@/modules/master-data/types/mvp-master.types";
import {
  getApiErrorMessage,
  normalizeError,
  resolveFormErrors,
} from "@/shared/api/api-error";
import { useT, type TranslateFn } from "@/shared/i18n/useT";
import {
  MVP_PAGE_SIZE_OPTIONS,
  resolveApiPagination,
} from "@/shared/components/mvp/mvp-pagination";
import { useCan } from "@/shared/components/permission";
import { WMS_PERMISSION_CATALOG as P } from "@/shared/constants/wms-permissions";
import { formatDateTime } from "@/shared/utils/format-date";
import { guardBackdropClose } from "@/shared/utils/dialogGuard";
import {
  MASTER_STATUS_LABELS,
  businessLabel,
} from "@/shared/constants/business-labels";
import {
  ActionButton,
  ActionIconButton,
  RowActionButton,
} from "@/shared/components/actions";
import {
  Box,
  Grid,
  MenuItem,
  UiAlert,
  UiAutocomplete,
  UiCard,
  UiDialog,
  UiPagination,
  UiSelect,
  UiTabs,
  UiTextField,
  UiNumberField,
  useUiConfirm,
} from "@/shared/ui";
import { NUMBER_RULES, checkNumber } from "@/shared/validation/number-rules";
import { codeFormatError } from "@/shared/validation/text-rules";
import { rowIndexOf } from "@/shared/components/data-display/row-index";

interface CatalogTabMeta {
  kind: CatalogMasterKind;
  label: string;
  icon: ReactElement;
  itemLabel: string;
  codeLabel: string;
  nameLabel: string;
  codePlaceholder: string;
  namePlaceholder: string;
}

const catalogTabs = (t: TranslateFn): CatalogTabMeta[] => [
  {
    kind: "BRAND",
    label: t("masterData.catalog.brand"),
    icon: <ShopOutlined style={{ fontSize: 15 }} />,
    itemLabel: t("masterData.catalog.brandItem"),
    codeLabel: t("masterData.catalog.brandCode"),
    nameLabel: t("masterData.catalog.brandName"),
    codePlaceholder: "DONGCHENG",
    namePlaceholder: "Dongcheng",
  },
  {
    kind: "CATEGORY",
    label: t("masterData.catalog.category"),
    icon: <AppstoreOutlined style={{ fontSize: 15 }} />,
    itemLabel: t("masterData.catalog.categoryItem"),
    codeLabel: t("masterData.catalog.categoryCode"),
    nameLabel: t("masterData.catalog.categoryName"),
    codePlaceholder: "DRILL",
    namePlaceholder: t("masterData.catalog.categoryPlaceholder"),
  },
  {
    kind: "MODEL",
    label: t("masterData.catalog.model"),
    icon: <FileTextOutlined style={{ fontSize: 15 }} />,
    itemLabel: t("masterData.catalog.modelItem"),
    codeLabel: t("masterData.catalog.modelCode"),
    nameLabel: t("masterData.catalog.modelName"),
    codePlaceholder: "DJZ10A",
    namePlaceholder: t("masterData.catalog.modelPlaceholder"),
  },
  {
    kind: "POWER_SOURCE",
    label: t("masterData.catalog.powerSource"),
    icon: <ThunderboltOutlined style={{ fontSize: 15 }} />,
    itemLabel: t("masterData.catalog.powerSourceItem"),
    codeLabel: t("masterData.catalog.powerSourceCode"),
    nameLabel: t("masterData.catalog.powerSourceName"),
    codePlaceholder: "MAINS_DIRECT",
    namePlaceholder: t("masterData.catalog.powerSourcePlaceholder"),
  },
  {
    kind: "PACKAGE",
    label: t("masterData.catalog.packaging"),
    icon: <InboxOutlined style={{ fontSize: 15 }} />,
    itemLabel: t("masterData.catalog.packagingItem"),
    codeLabel: t("masterData.catalog.packagingCode"),
    nameLabel: t("masterData.catalog.packagingName"),
    codePlaceholder: "BOX-STD",
    namePlaceholder: t("masterData.catalog.packagingPlaceholder"),
  },
  {
    kind: "UNIT",
    label: t("masterData.catalog.unit"),
    icon: <TagOutlined style={{ fontSize: 15 }} />,
    itemLabel: t("masterData.catalog.unitItem"),
    codeLabel: t("masterData.catalog.unitName"),
    nameLabel: t("masterData.catalog.unitName"),
    codePlaceholder: "",
    namePlaceholder: t("masterData.catalog.unitPlaceholder"),
  },
  {
    kind: "ITEM_CATEGORY",
    label: t("masterData.catalog.itemCategory"),
    icon: <ApartmentOutlined style={{ fontSize: 15 }} />,
    itemLabel: t("masterData.catalog.itemCategoryItem"),
    codeLabel: t("masterData.catalog.itemCategoryCode"),
    nameLabel: t("masterData.catalog.itemCategoryName"),
    codePlaceholder: "LK",
    namePlaceholder: t("masterData.catalog.itemCategoryPlaceholder"),
  },
];

const MISA_STATE_LABELS = {
  LINKED: "masterData.catalog.misaLinked",
  PENDING: "masterData.catalog.misaPending",
  MISSING: "masterData.catalog.misaMissing",
} as const;

const statusOptions = (
  t: TranslateFn,
): Array<{ value: MasterStatus; label: string }> => [
  { value: "ACTIVE", label: t("masterData.status.inUse") },
  { value: "INACTIVE", label: t("masterData.status.notInUse") },
];

interface CatalogFormValues {
  code: string;
  name: string;
  brand_id?: string;
  parent_id?: string;
  description?: string;
  // Giữ CHUỖI đang gõ để "1e5"/"-1" bị báo lỗi thay vì bị ép về 0 âm thầm.
  sort_order: string;
  status: MasterStatus;
}

const EMPTY_FORM: CatalogFormValues = {
  code: "",
  name: "",
  brand_id: undefined,
  parent_id: undefined,
  description: "",
  sort_order: "0",
  status: "ACTIVE",
};

/**
 * Các ô nhập có chỗ hiển thị lỗi riêng (`error` + `helperText`) trong modal.
 * Lỗi server thuộc field ngoài danh sách này rơi về banner tổng — xem
 * `resolveFormErrors`. Khoá bên trái là tên camelCase mà `extractFieldErrors`
 * trả về, giá trị bên phải là tên field mà `fieldErrors` của form này đang
 * dùng; thiếu bước map lại thì lỗi sẽ không khớp ô nào và biến mất.
 */
const CATALOG_FORM_FIELDS = {
  code: "code",
  name: "name",
  unitName: "name",
  categoryCode: "code",
  categoryName: "name",
  brandId: "brand_id",
  parentId: "parent_id",
  description: "description",
  sortOrder: "sort_order",
  status: "status",
} as const satisfies Record<string, keyof CatalogFormValues>;

function saveErrorMessage(error: unknown, t: TranslateFn): string {
  const normalized = normalizeError(error);
  if (normalized.code === "MASTER_CODE_IMMUTABLE_AFTER_USE") {
    return t("masterData.catalog.errCodeInUse");
  }
  if (normalized.code === "STALE_VERSION") {
    return t("masterData.catalog.errStale");
  }
  if (normalized.code === "UNIT_NAME_IN_USE") {
    return t("masterData.catalog.errUnitInUse");
  }
  if (normalized.code === "UNIT_NAME_MANAGED_BY_MISA") {
    return t("masterData.catalog.unitNameLockedHint");
  }
  if (normalized.code === "BRAND_NOT_ACTIVE") {
    return t("masterData.catalog.errBrandInactive");
  }
  return getApiErrorMessage(error, t("masterData.catalog.errSave"));
}

/**
 * Tiêu đề cột gọn: "sản phẩm" viết tắt "SP" để không bị cắt "…"; rê chuột
 * hiện tên đầy đủ, trình đọc màn hình vẫn đọc tên đầy đủ.
 */
function ShortHeader({ label }: { label: string }) {
  const short = label.replace(/sản phẩm/gi, "SP");
  if (short === label) return <>{label}</>;
  return (
    <span title={label} aria-label={label}>
      {short}
    </span>
  );
}

export function CatalogMasterScreen() {
  const t = useT();
  const language = useLanguageStore((state) => state.language);
  const english = language !== "vi";
  const text = (vi: string, en: string) =>
    english ? localizedEnglish(en) : vi;
  const tabs = useMemo(() => catalogTabs(t), [t]);
  const queryClient = useQueryClient();
  const canManage = useCan(P.CATALOG_MANAGE);

  const [activeKind, setActiveKind] = useState<CatalogMasterKind>("BRAND");
  const [tabsOpen, setTabsOpen] = useState(true);
  const [keyword, setKeyword] = useState("");
  const [debouncedKeyword, setDebouncedKeyword] = useState("");
  const [statusFilter, setStatusFilter] = useState<MasterStatus | "">("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] =
    useState<CatalogMasterRecord | null>(null);
  const [formValues, setFormValues] = useState<CatalogFormValues>(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [offline, setOffline] = useState(() => !navigator.onLine);
  const [dismissedOffline, setDismissedOffline] = useState(false);
  const [dismissedNotice, setDismissedNotice] = useState<unknown>(null);
  useEffect(() => {
    const normalized = keyword.trim();
    if (!normalized) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- State follows a changed external input or route.
      setDebouncedKeyword("");
      return;
    }

    const timer = window.setTimeout(() => setDebouncedKeyword(normalized), 300);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  useEffect(() => {
    const update = () => {
      setOffline(!navigator.onLine);
      if (navigator.onLine) setDismissedOffline(false);
    };
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  const activeTab = tabs.find((tab) => tab.kind === activeKind) ?? tabs[0];
  const supportsBrand = catalogMasterSupportsBrand(activeKind);
  const isUnit = activeKind === "UNIT";
  // Đơn vị tính và Nhóm VTHH đồng bộ MISA; Nhóm VTHH chỉ thêm được, sửa thì làm trên MISA.
  const hasMisa = catalogMasterHasMisa(activeKind);
  const isItemCategory = catalogMasterIsCreateOnly(activeKind);
  const canEdit = canManage && !isItemCategory;
  const codeMaxLength = activeKind === "BRAND" || isItemCategory ? 50 : 80;
  // Đơn vị tính tối đa 30 ký tự như ô đơn vị của SKU; tên dài hơn lấy từ MISA vẫn giữ được.
  const nameMaxLength = isUnit
    ? Math.max(30, editingRecord?.name.length ?? 0)
    : activeKind === "BRAND"
      ? 150
      : 200;
  const descriptionMaxLength =
    activeKind === "BRAND" || isUnit ? 500 : isItemCategory ? 1000 : 2000;
  const nameLockedByMisa =
    isUnit &&
    Boolean(editingRecord?.misa?.some((link) => link.state !== "MISSING"));

  const listParams = {
    keyword: keyword.trim() ? debouncedKeyword : "",
    status: statusFilter,
    page,
    per_page: perPage,
  };

  const listQuery = useQuery({
    queryKey: ["catalog-master", activeKind, listParams],
    queryFn: () => getCatalogMasters(activeKind, listParams),
    enabled: !keyword.trim() || keyword.trim() === debouncedKeyword,
    refetchInterval: ({ state }) =>
      misaPendingRefetch(
        state.data?.data.flatMap((row) => row.misa ?? []) ?? [],
      ),
  });

  const brandQuery = useQuery({
    queryKey: ["catalog-master", "brand-options"],
    queryFn: getActiveBrandOptions,
    enabled: supportsBrand,
  });

  const parentQuery = useQuery({
    queryKey: ["catalog-master", "item-category-options"],
    queryFn: getActiveItemCategoryOptions,
    enabled: isItemCategory && isModalOpen,
  });

  const misaQuery = useQuery({
    queryKey: ["catalog-master", "misa-status", activeKind],
    queryFn: isItemCategory ? getItemCategoryMisaStatus : getUnitMisaStatus,
    enabled: hasMisa,
  });
  const misaConnections = misaQuery.data?.connections ?? [];
  // Vừa hết mục chờ MISA tạo: đọc lại giờ đồng bộ gần nhất.
  const misaWaiting = Boolean(
    listQuery.data?.data.some((row) =>
      row.misa?.some((link) => link.state === "PENDING"),
    ),
  );
  useEffect(() => {
    if (!misaWaiting) return;
    return () => {
      void queryClient.invalidateQueries({
        queryKey: ["catalog-master", "misa-status"],
      });
    };
  }, [misaWaiting, queryClient]);
  const { confirm, confirmDialog } = useUiConfirm();

  const syncMutation = useMutation({
    mutationFn: () =>
      isItemCategory ? syncItemCategoriesFromMisa() : syncUnitsFromMisa(),
    onSuccess: (results) => {
      results.forEach((result) => {
        if (result.error) {
          toast.error(
            t("masterData.catalog.misaSyncFailed", {
              connection: result.connection,
              message: result.error.message,
            }),
          );
          return;
        }
        toast.success(
          t("masterData.catalog.misaSynced", {
            connection: result.connection,
            created: result.created ?? 0,
            linked: result.linked ?? 0,
            renamed: result.renamed ?? 0,
            statusChanged: result.status_changed ?? 0,
            missing: result.missing ?? 0,
          }),
        );
      });
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, t("masterData.catalog.misaErr")));
    },
    // Form SKU chọn đơn vị từ danh mục này nên cũng phải nạp lại.
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["catalog-master"] }),
        invalidateMasterDerived(queryClient),
      ]),
  });

  const pushMutation = useMutation({
    mutationFn: ({ id, connection }: { id: string; connection: string }) =>
      isItemCategory
        ? pushItemCategoryToMisa(id, connection)
        : pushUnitToMisa(id, connection),
    onSuccess: (record, { connection }) => {
      const linked = record.misa?.some(
        (link) => link.connection === connection && link.state === "LINKED",
      );
      toast.success(
        linked
          ? t(
              isItemCategory
                ? "masterData.catalog.itemCategoryPushExists"
                : "masterData.catalog.misaPushExists",
            )
          : t("masterData.catalog.misaPushQueued"),
      );
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, t("masterData.catalog.misaErr")));
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: ["catalog-master"] }),
  });

  const requestPush = async (
    record: CatalogMasterRecord,
    connection: string,
  ) => {
    const accepted = await confirm({
      title: t("masterData.catalog.misaPushTitle", {
        name: record.name,
        connection,
      }),
      content: t(
        isItemCategory
          ? "masterData.catalog.itemCategoryPushBody"
          : "masterData.catalog.misaPushBody",
      ),
      confirmText: t("masterData.catalog.misaPushConfirm"),
    });
    if (accepted) pushMutation.mutate({ id: record.id, connection });
  };

  /** Các kết nối MISA chưa có bản ghi này và chưa có yêu cầu đang chờ (chờ quá lâu thì gửi lại được). */
  const pushTargets = (record: CatalogMasterRecord) =>
    misaQuery.data?.write_enabled && record.status === "ACTIVE"
      ? misaConnections.filter(
          ({ key }) =>
            !record.misa?.some(
              (link) =>
                link.connection === key &&
                link.state !== "MISSING" &&
                !isMisaPendingOverdue(link),
            ),
        )
      : [];

  const misaSummary = () => {
    if (!misaQuery.data) return "";
    if (misaConnections.length === 0)
      return t("masterData.catalog.misaNotConfigured");
    const failed = misaConnections.find((item) => item.last_failed);
    if (failed)
      return t("masterData.catalog.misaLastFailed", { connection: failed.key });
    const times = misaConnections
      .map((item) => item.last_success_at)
      .filter((value): value is string => Boolean(value))
      .sort();
    return times.length
      ? t("masterData.catalog.misaLastSync", {
          time: formatDateTime(times[times.length - 1]),
        })
      : t("masterData.catalog.misaNeverSynced");
  };

  const rows = listQuery.data?.data ?? [];
  const pagination = resolveApiPagination(listQuery.data?.meta, {
    page,
    pageSize: perPage,
    rowCount: rows.length,
  });

  const brandOptions = useMemo(
    () =>
      (brandQuery.data ?? []).map((brand) => ({
        value: brand.id,
        label: `${brand.code} · ${brand.name}`,
      })),
    [brandQuery.data],
  );
  const brandNameById = useMemo(() => {
    const map = new Map<string, string>();
    (brandQuery.data ?? []).forEach((brand) => map.set(brand.id, brand.name));
    return map;
  }, [brandQuery.data]);

  const saveMutation = useMutation({
    mutationFn: ({
      values,
      sortOrder,
    }: {
      values: CatalogFormValues;
      /** Đã parse bằng checkNumber ở handleSubmit — không parse lại. */
      sortOrder: number | null;
    }) => {
      const payload: CatalogMasterPayload = {
        code: values.code,
        name: values.name,
        description: values.description ?? null,
        sort_order: sortOrder ?? 0,
        status: values.status,
        brand_id: supportsBrand ? (values.brand_id ?? null) : null,
        ...(isItemCategory ? { parent_id: values.parent_id ?? null } : {}),
      };
      return editingRecord
        ? updateCatalogMaster(
            activeKind,
            editingRecord.id,
            payload,
            editingRecord.version,
          )
        : createCatalogMaster(activeKind, payload);
    },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["catalog-master"] }),
        invalidateMasterDerived(queryClient),
      ]),
    // Rỗng có chủ đích: màn này chủ ý chỉ hiện banner lỗi dưới form
    // (setFormError), không toast. Thiếu onError thì global MutationCache
    // (query-client.ts) vẫn tự bắn thêm 1 toast ngoài ý muốn, chồng lên banner.
    onError: () => {},
  });

  const changeTab = (kind: CatalogMasterKind) => {
    setActiveKind(kind);
    setKeyword("");
    setStatusFilter("");
    setPage(1);
  };

  const openCreate = () => {
    setEditingRecord(null);
    setFormError("");
    setFieldErrors({});
    setFormValues({ ...EMPTY_FORM });
    setIsModalOpen(true);
  };

  const openEdit = (record: CatalogMasterRecord) => {
    setEditingRecord(record);
    setFormError("");
    setFieldErrors({});
    setFormValues({
      code: record.code,
      name: record.name,
      brand_id: record.brand_id ?? undefined,
      description: record.description ?? "",
      sort_order: record.sort_order != null ? String(record.sort_order) : "0",
      status: record.status,
    });
    setIsModalOpen(true);
  };

  const closeModal = () => {
    if (saveMutation.isPending) return;
    setIsModalOpen(false);
    setEditingRecord(null);
    setFormError("");
    setFieldErrors({});
  };

  const validateForm = (values: CatalogFormValues): Record<string, string> => {
    const errors: Record<string, string> = {};
    const code = values.code.trim();
    const name = values.name.trim();
    // Đơn vị tính không có mã: chỉ kiểm tra tên, được phép có dấu ("Thùng", "m²").
    if (isUnit) {
      // Không kiểm tra mã.
    } else if (!code)
      errors.code = t("masterData.catalog.errCodeRequired", {
        label: activeTab.codeLabel,
      });
    else if (
      code.length > codeMaxLength &&
      !(activeKind === "BRAND" && editingRecord?.code === code)
    )
      errors.code = t("masterData.catalog.errCodeLength", {
        max: codeMaxLength,
      });
    else {
      // Mã danh mục cũng đi vào mã SKU/nhãn in — cùng bộ ký tự với mọi mã khác.
      const codeError = codeFormatError(code, editingRecord?.code);
      if (codeError) errors.code = codeError;
    }
    if (!name)
      errors.name = t("masterData.catalog.errNameRequired", {
        label: activeTab.nameLabel,
      });
    else if (name.length > nameMaxLength)
      errors.name = t("masterData.catalog.errNameLength", {
        max: nameMaxLength,
      });
    if ((values.description ?? "").length > descriptionMaxLength)
      errors.description = t("masterData.catalog.errDescriptionLength", {
        max: descriptionMaxLength,
      });
    // Thứ tự hiển thị: nguyên 0…9999 (BE chỉ có integer|min:0 — trần lấy từ
    // NUMBER_RULES để không nhận số vô nghĩa).
    const sortOrderCheck = checkNumber(
      values.sort_order,
      NUMBER_RULES.sortOrder,
    );
    if (!sortOrderCheck.ok) errors.sort_order = sortOrderCheck.message;
    if (!values.status) errors.status = t("masterData.status.chooseStatus");
    return errors;
  };

  const handleSubmit = async () => {
    setFormError("");
    const values: CatalogFormValues = {
      ...formValues,
      code:
        activeKind === "BRAND" && !editingRecord
          ? formValues.code.trim().toUpperCase().replace(/\s+/g, "_")
          : formValues.code.trim(),
      name: formValues.name.trim(),
    };
    const errors = validateForm(values);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    const sortOrderCheck = checkNumber(
      values.sort_order,
      NUMBER_RULES.sortOrder,
    );
    try {
      await saveMutation.mutateAsync({
        values,
        sortOrder: sortOrderCheck.ok ? sortOrderCheck.value : null,
      });
      toast.success(
        editingRecord
          ? t("masterData.catalog.updated", { item: activeTab.itemLabel })
          : t("masterData.catalog.created", { item: activeTab.itemLabel }),
      );
      setIsModalOpen(false);
      setEditingRecord(null);
    } catch (error) {
      // Lỗi nào gắn được vào ô nhập thì hiện ngay dưới ô đó (vd mã danh mục
      // trùng), banner chỉ giữ phần không thuộc ô nào — trước đây mọi lỗi đều
      // bị dồn vào banner nên người dùng chỉ thấy câu tổng chung chung.
      const { fieldErrors: serverFieldErrors, message } = resolveFormErrors(
        error,
        Object.keys(CATALOG_FORM_FIELDS),
      );
      if (Object.keys(serverFieldErrors).length === 0) {
        // Không có lỗi nào theo trường: giữ nguyên các thông điệp nghiệp vụ
        // riêng của màn này (mã bất biến, STALE_VERSION, hãng ngừng dùng...).
        setFormError(saveErrorMessage(error, t));
        return;
      }
      setFieldErrors((current) => ({
        ...current,
        ...Object.fromEntries(
          Object.entries(serverFieldErrors).map(([field, msg]) => [
            CATALOG_FORM_FIELDS[field as keyof typeof CATALOG_FORM_FIELDS],
            msg,
          ]),
        ),
      }));
      setFormError(message ?? "");
    }
  };

  const columns: ResponsiveTableColumn<CatalogMasterRecord>[] = [
    {
      key: "stt",
      header: "#",
      align: "center",
      width: 64,
      hideOnMobile: true,
      // Số lấy theo VỊ TRÍ GỐC trong trang (trước khi bảng tự sắp xếp) nên nó
      // đi theo dòng khi bấm sắp xếp cột, không thành thang 1..n đứng yên.
      render: (record) => mvpRowNumber(page, perPage, rowIndexOf(rows, record)),
    },
    {
      key: "code",
      header: <ShortHeader label={activeTab.codeLabel} />,
      width: isUnit ? 240 : 200,
      render: (record) => (
        <span className="hn-catalog-code">
          <strong>{record.code}</strong>
        </span>
      ),
    },
    ...(isUnit
      ? []
      : [
          {
            key: "name",
            header: <ShortHeader label={activeTab.nameLabel} />,
            width: 240,
            render: (record) => record.name,
          } satisfies ResponsiveTableColumn<CatalogMasterRecord>,
        ]),
    ...(supportsBrand
      ? [
          {
            key: "brand",
            header: t("masterData.catalog.brand"),
            width: 180,
            // KHÔNG rơi xuống brand_id (UUID) khi chưa tra ra tên hãng.
            render: (record) => {
              const brandName = record.brand_id
                ? brandNameById.get(record.brand_id)
                : undefined;
              return brandName ? (
                brandName
              ) : (
                <Box component="span" sx={{ color: "text.secondary" }}>
                  —
                </Box>
              );
            },
          } satisfies ResponsiveTableColumn<CatalogMasterRecord>,
        ]
      : []),
    {
      key: "description",
      header: t("masterData.common.description"),
      // Cột co giãn: nhận phần rộng còn lại, cuộn ngang khi màn hình hẹp.
      width: "auto",
      // Mô tả được phép xuống tối đa hai dòng; phần dư cắt "…" và xem đủ ở
      // tooltip, tránh hàng cao vô hạn như trước.
      render: (record) =>
        record.description ? (
          <TruncatedText lines={2} maxWidth={280}>
            {record.description}
          </TruncatedText>
        ) : (
          <Box component="span" sx={{ color: "text.secondary" }}>
            —
          </Box>
        ),
    },
    ...(hasMisa
      ? [
          {
            key: "misa",
            header: t("masterData.catalog.misaColumn"),
            width: 220,
            render: (record) =>
              record.misa?.length ? (
                <span className="hn-catalog-misa">
                  {record.misa.map((link) => (
                    <span
                      key={link.connection}
                      className="hn-catalog-status"
                      data-active={link.state === "LINKED"}
                      title={
                        isMisaPendingOverdue(link)
                          ? t("masterData.catalog.misaOverdueHint")
                          : undefined
                      }
                    >
                      <span aria-hidden="true" />
                      {link.connection} ·{" "}
                      {t(
                        isMisaPendingOverdue(link)
                          ? "masterData.catalog.misaOverdue"
                          : MISA_STATE_LABELS[link.state],
                      )}
                    </span>
                  ))}
                </span>
              ) : (
                <Box component="span" sx={{ color: "text.secondary" }}>
                  {t("masterData.catalog.misaNone")}
                </Box>
              ),
          } satisfies ResponsiveTableColumn<CatalogMasterRecord>,
        ]
      : []),
    {
      key: "status",
      header: t("masterData.status.label"),
      width: 180,
      render: (record) => (
        <span
          className="hn-catalog-status"
          data-active={record.status === "ACTIVE"}
        >
          <span aria-hidden="true" />
          {businessLabel(
            MASTER_STATUS_LABELS,
            record.status,
            t("masterData.status.other"),
          )}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      isAction: true,
      width: isUnit ? 140 : 96,
      // Cột nút: không bọc lớp cắt chữ, tránh xén mất nút.
      truncate: 0,
      render: (record) =>
        canManage ? (
          <span className="hn-catalog-row-actions">
            {hasMisa &&
              pushTargets(record).map(({ key }) => (
                <RowActionButton
                  key={key}
                  kind="send"
                  disabled={pushMutation.isPending}
                  aria-label={t("masterData.catalog.misaPushAria", {
                    name: record.name,
                    connection: key,
                  })}
                  onClick={(event) => {
                    event.stopPropagation();
                    void requestPush(record, key);
                  }}
                />
              ))}
            {canEdit && (
              <RowActionButton
                kind="edit"
                aria-label={t("masterData.catalog.editAria", {
                  code: record.code,
                })}
                onClick={(event) => {
                  event.stopPropagation();
                  openEdit(record);
                }}
              >
                {t("masterData.common.edit")}
              </RowActionButton>
            )}
          </span>
        ) : null,
    },
  ];

  const hasFilters = Boolean(keyword.trim() || statusFilter);
  const resetFilters = () => {
    setKeyword("");
    setStatusFilter("");
    setPage(1);
  };
  const feedback = {
    error: listQuery.error,
    loading: listQuery.isLoading && !offline,
    refreshing: listQuery.isFetching && !listQuery.isLoading,
    hasRows: rows.length > 0,
    hasFilters,
    offline,
    onRetry: () => {
      void listQuery.refetch();
    },
    onReset: resetFilters,
    updatedAt: listQuery.dataUpdatedAt,
  };
  const blockingError = !rows.length && (Boolean(listQuery.error) || offline);
  const displayedFrom = rows.length
    ? (pagination.current - 1) * perPage + 1
    : 0;
  const displayedTo = rows.length ? displayedFrom + rows.length - 1 : 0;

  return (
    <div className="hn-catalog-screen" data-screen="MST-CAT-01">
      <header className="hn-catalog-header">
        <div>
          <h1>{text("Danh mục sản phẩm", "Product catalog")}</h1>
        </div>
        <div className="hn-catalog-header-actions">
          {!tabsOpen && (
            <span className="hn-catalog-active-tab">
              {activeTab.icon}
              {activeTab.label}
            </span>
          )}
          <button
            type="button"
            className="hn-catalog-tabs-toggle"
            aria-label={text(
              "Hiện/ẩn nhóm danh mục",
              "Show or hide catalog groups",
            )}
            title={text("Hiện/ẩn nhóm danh mục", "Show or hide catalog groups")}
            aria-expanded={tabsOpen}
            aria-controls="hn-catalog-tabs"
            onClick={() => setTabsOpen((open) => !open)}
          >
            <AppstoreOutlined aria-hidden="true" />
          </button>
          {hasMisa && (
            <span className="hn-catalog-misa-summary" role="status">
              {misaSummary()}
            </span>
          )}
          {hasMisa && canManage && misaConnections.length > 0 && (
            <ActionButton
              kind="sync"
              loading={syncMutation.isPending}
              disabled={syncMutation.isPending || offline}
              onClick={() => syncMutation.mutate()}
            >
              {t("masterData.catalog.misaSync")}
            </ActionButton>
          )}
          {isItemCategory && canManage && (
            <span className="hn-catalog-readonly">
              {t("masterData.catalog.itemCategoryManaged")}
            </span>
          )}
          {canManage ? (
            <ActionButton
              className="hn-catalog-primary"
              kind="create"
              onClick={openCreate}
            >
              {t("masterData.catalog.create", { item: activeTab.itemLabel })}
            </ActionButton>
          ) : (
            <span className="hn-catalog-readonly">
              {text("Chỉ xem", "Read only")}
            </span>
          )}
        </div>
      </header>

      <div className="hn-catalog-tabs" id="hn-catalog-tabs" hidden={!tabsOpen}>
        <UiTabs
          value={activeKind}
          onChange={(key) => changeTab(key as CatalogMasterKind)}
          aria-label={t("masterData.catalog.typeAria")}
          items={tabs.map((tab) => ({
            key: tab.kind,
            label: (
              <Box
                component="span"
                sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}
              >
                {tab.icon}
                {tab.label}
              </Box>
            ),
          }))}
        />
      </div>

      {(!blockingError || hasFilters) && (
        <section
          className="hn-catalog-filters"
          aria-label={text("Tìm kiếm và lọc", "Search and filters")}
        >
          <div className="hn-catalog-filter-grid">
            <div className="hn-catalog-search">
              <UiTextField
                id="catalog-search"
                value={keyword}
                fullWidth
                placeholder={
                  isUnit
                    ? t("masterData.catalog.unitSearchPlaceholder")
                    : t("masterData.catalog.searchPlaceholder", {
                        item: activeTab.itemLabel,
                      })
                }
                slotProps={{
                  htmlInput: {
                    "aria-label": t("masterData.catalog.searchAria", {
                      item: activeTab.itemLabel,
                    }),
                  },
                  input: {
                    startAdornment: (
                      <span className="hn-catalog-input-icon">
                        <SearchOutlined />
                      </span>
                    ),
                  },
                }}
                onChange={(event) => {
                  setKeyword(event.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div className="hn-catalog-field">
              <UiSelect
                aria-label={t("masterData.status.filterAria")}
                value={statusFilter}
                fullWidth
                menuClassName="hn-catalog-menu"
                onChange={(value) => {
                  setStatusFilter(value as MasterStatus | "");
                  setPage(1);
                }}
                placeholder={text("Trạng thái: Tất cả", "Status: All")}
                options={statusOptions(t).map((option) => ({
                  ...option,
                  label: `${text("Trạng thái", "Status")}: ${option.label}`,
                }))}
              />
            </div>
            {hasFilters && (
              <button
                type="button"
                className="hn-catalog-reset-filters"
                onClick={resetFilters}
              >
                {text("Xóa lọc", "Clear filters")}
              </button>
            )}
          </div>
        </section>
      )}
      {(dismissedNotice !== listQuery.error ||
        (offline && !dismissedOffline)) && (
        <CatalogNotice
          {...feedback}
          onDismiss={() => {
            setDismissedNotice(listQuery.error);
            setDismissedOffline(offline);
          }}
        />
      )}
      {blockingError ? (
        <CatalogFeedback {...feedback} />
      ) : (
        <UiCard disablePadding className="hn-catalog-table-card">
          <div
            className="hn-catalog-table-wrap"
            data-sticky-name={isUnit ? undefined : ""}
            data-sticky-brand={supportsBrand ? "" : undefined}
          >
            {listQuery.isLoading && !offline ? (
              <div
                className="hn-catalog-skeleton"
                role="status"
                aria-label={text(
                  "Đang tải danh mục sản phẩm",
                  "Loading product catalog",
                )}
              >
                {Array.from({ length: 7 }, (_, index) => (
                  <div key={index}>
                    <span />
                    <span />
                    <span />
                    <span />
                  </div>
                ))}
              </div>
            ) : rows.length ? (
              <ResponsiveDataTable<CatalogMasterRecord>
                columns={columns}
                rows={rows}
                rowKey={(record) => record.id}
                onRowClick={canEdit ? openEdit : undefined}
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
                  borderBottom: "1px solid var(--catalog-line)",
                }}
                loading={false}
                emptyText={t("masterData.catalog.empty", {
                  item: activeTab.itemLabel,
                })}
              />
            ) : (
              <CatalogFeedback {...feedback} />
            )}
          </div>
          <div className="hn-catalog-pagination">
            <div className="hn-catalog-page-info">
              <span>
                {text("Hiển thị", "Showing")} {displayedFrom}–{displayedTo} /{" "}
                {t("masterData.catalog.total", {
                  count: pagination.total,
                  item: activeTab.itemLabel,
                })}
              </span>
              <UiSelect
                kind="page-size"
                aria-label={t("masterData.common.pageSizeAria")}
                value={perPage}
                menuClassName="hn-catalog-menu"
                onChange={(value) => {
                  setPerPage(Number(value));
                  setPage(1);
                }}
                options={MVP_PAGE_SIZE_OPTIONS.map((size) => ({
                  value: size,
                  label: t("shared.table.perPage", { size }),
                }))}
              />
            </div>
            <UiPagination
              page={pagination.current}
              pageSize={perPage}
              total={pagination.total}
              showTotal={false}
              onPageChange={setPage}
            />
          </div>
        </UiCard>
      )}

      <UiDialog
        className="hn-catalog-dialog"
        open={isModalOpen}
        onClose={guardBackdropClose(closeModal)}
        maxWidth="sm"
        fullWidth
        title={
          <>
            {editingRecord
              ? t("masterData.catalog.dialogEdit", {
                  item: activeTab.itemLabel,
                })
              : t("masterData.catalog.dialogCreate", {
                  item: activeTab.itemLabel,
                })}
            <ActionIconButton
              kind="close"
              label={t("common.close")}
              onClick={closeModal}
              disabled={saveMutation.isPending}
              sx={{ position: "absolute", right: 10, top: 8 }}
            />
          </>
        }
        actions={
          <>
            <ActionButton
              kind="cancel"
              onClick={closeModal}
              disabled={saveMutation.isPending}
            >
              {t("masterData.common.cancel")}
            </ActionButton>
            <ActionButton
              className="hn-catalog-primary"
              loading={saveMutation.isPending}
              kind="save"
              onClick={() => void handleSubmit()}
              disabled={saveMutation.isPending}
            >
              {saveMutation.isPending
                ? t("masterData.common.saving")
                : t("masterData.common.save")}
            </ActionButton>
          </>
        }
      >
        {formError ? (
          <Box sx={{ mb: "14px" }}>
            <UiAlert tone="error">{formError}</UiAlert>
          </Box>
        ) : null}
        <Grid container spacing={2}>
          {!isUnit && (
            <Grid size={{ xs: 12, sm: 6 }}>
              <UiTextField
                id="catalog-code"
                label={activeTab.codeLabel}
                required
                fullWidth
                placeholder={activeTab.codePlaceholder}
                value={formValues.code}
                onChange={(event) => {
                  const value =
                    activeKind === "BRAND" && !editingRecord
                      ? event.target.value.toUpperCase()
                      : event.target.value;
                  setFormValues((current) => ({ ...current, code: value }));
                  setFieldErrors((current) =>
                    current.code ? { ...current, code: "" } : current,
                  );
                }}
                disabled={saveMutation.isPending}
                error={Boolean(fieldErrors.code)}
                helperText={
                  fieldErrors.code ||
                  (editingRecord
                    ? t("masterData.catalog.codeLockedHint")
                    : undefined)
                }
                slotProps={{ htmlInput: { maxLength: codeMaxLength } }}
              />
            </Grid>
          )}
          <Grid size={isUnit ? 12 : { xs: 12, sm: 6 }}>
            <UiTextField
              id="catalog-name"
              label={activeTab.nameLabel}
              required
              fullWidth
              placeholder={activeTab.namePlaceholder}
              value={formValues.name}
              onChange={(event) => {
                const value = event.target.value;
                setFormValues((current) => ({ ...current, name: value }));
                setFieldErrors((current) =>
                  current.name ? { ...current, name: "" } : current,
                );
              }}
              disabled={saveMutation.isPending || nameLockedByMisa}
              error={Boolean(fieldErrors.name)}
              helperText={
                fieldErrors.name ||
                (nameLockedByMisa
                  ? t("masterData.catalog.unitNameLockedHint")
                  : undefined)
              }
              slotProps={{ htmlInput: { maxLength: nameMaxLength } }}
            />
          </Grid>
          {supportsBrand ? (
            <Grid size={12}>
              <UiAutocomplete
                data-testid="catalog-brand"
                label={t("masterData.catalog.brand")}
                value={formValues.brand_id ?? null}
                onChange={(next) => {
                  const value = next == null ? "" : String(next);
                  setFormValues((current) => ({
                    ...current,
                    brand_id: value || undefined,
                  }));
                  setFieldErrors((current) =>
                    current.brand_id ? { ...current, brand_id: "" } : current,
                  );
                }}
                disabled={saveMutation.isPending}
                error={Boolean(fieldErrors.brand_id)}
                helperText={
                  fieldErrors.brand_id || t("masterData.catalog.brandHelper")
                }
                placeholder={t("masterData.catalog.brandOptional")}
                options={brandOptions.map((option) => ({
                  value: option.value,
                  label: option.label,
                }))}
              />
            </Grid>
          ) : null}
          {isItemCategory ? (
            <Grid size={12}>
              <UiAutocomplete
                data-testid="catalog-parent"
                label={t("masterData.catalog.itemCategoryParent")}
                value={formValues.parent_id ?? null}
                onChange={(next) => {
                  const value = next == null ? "" : String(next);
                  setFormValues((current) => ({
                    ...current,
                    parent_id: value || undefined,
                  }));
                  setFieldErrors((current) =>
                    current.parent_id ? { ...current, parent_id: "" } : current,
                  );
                }}
                disabled={saveMutation.isPending}
                error={Boolean(fieldErrors.parent_id)}
                helperText={
                  fieldErrors.parent_id ||
                  t("masterData.catalog.itemCategoryParentHelper")
                }
                placeholder={t("masterData.catalog.itemCategoryParentOptional")}
                options={(parentQuery.data ?? []).map((category) => ({
                  value: category.id,
                  label: `${category.code} · ${category.name}`,
                }))}
              />
            </Grid>
          ) : null}
          <Grid size={12}>
            <UiTextField
              id="catalog-description"
              label={t("masterData.common.description")}
              fullWidth
              multiline
              minRows={3}
              value={formValues.description ?? ""}
              onChange={(event) => {
                const value = event.target.value;
                setFormValues((current) => ({
                  ...current,
                  description: value,
                }));
                setFieldErrors((current) =>
                  current.description
                    ? { ...current, description: "" }
                    : current,
                );
              }}
              disabled={saveMutation.isPending}
              error={Boolean(fieldErrors.description)}
              helperText={fieldErrors.description}
              slotProps={{ htmlInput: { maxLength: descriptionMaxLength } }}
            />
          </Grid>
          {!isItemCategory && (
            <>
              <Grid size={{ xs: 12, sm: 6 }}>
                <UiNumberField
                  id="catalog-sort-order"
                  label={t("masterData.catalog.displayOrder")}
                  fullWidth
                  value={formValues.sort_order}
                  rule={NUMBER_RULES.sortOrder}
                  onChange={(next) => {
                    setFormValues((current) => ({
                      ...current,
                      sort_order: next,
                    }));
                    setFieldErrors((current) =>
                      current.sort_order
                        ? { ...current, sort_order: "" }
                        : current,
                    );
                  }}
                  disabled={saveMutation.isPending}
                  error={Boolean(fieldErrors.sort_order)}
                  helperText={fieldErrors.sort_order}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <UiTextField
                  id="catalog-status"
                  slotProps={{
                    select: {
                      MenuProps: {
                        slotProps: { paper: { className: "hn-catalog-menu" } },
                      },
                    },
                  }}
                  select
                  label={t("masterData.status.label")}
                  required
                  fullWidth
                  value={formValues.status}
                  onChange={(event) => {
                    const value = event.target.value as MasterStatus;
                    setFormValues((current) => ({
                      ...current,
                      status: value,
                    }));
                    setFieldErrors((current) =>
                      current.status ? { ...current, status: "" } : current,
                    );
                  }}
                  disabled={saveMutation.isPending}
                  error={Boolean(fieldErrors.status)}
                  helperText={fieldErrors.status}
                >
                  {statusOptions(t).map((option) => (
                    <MenuItem key={option.value} value={option.value}>
                      {option.label}
                    </MenuItem>
                  ))}
                </UiTextField>
              </Grid>
            </>
          )}
        </Grid>
      </UiDialog>
      {confirmDialog}
    </div>
  );
}
