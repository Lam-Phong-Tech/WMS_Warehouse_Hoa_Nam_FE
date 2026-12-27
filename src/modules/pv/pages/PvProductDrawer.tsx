/**
 * Ngăn sửa sản phẩm App PV và thêm sản phẩm (chọn một sản phẩm đang ẩn, điền thông tin,
 * lưu là hiển thị ngay). Dùng khung ngăn chi tiết chung của nhóm Zalo mini app PV.
 *
 * Sửa đi qua hai API khác quyền: thông tin cần pv.master.manage, công tắc hiển thị cần
 * pv.publish. Thêm mới dùng một API duyệt duy nhất nên cần cả hai quyền.
 */
import { useState } from "react";
import { toast } from "sonner";
import { UiAutocomplete, UiButton, UiIcon, UiTextField } from "@/shared/ui";
import { ActionIconButton } from "@/shared/components/actions";
import { ApiErrorAlert } from "@/shared/components/feedback/ApiErrorAlert";
import { normalizeError, resolveFormErrors } from "@/shared/api/api-error";
import { useT } from "@/shared/i18n/useT";
import { PvCatalogImage } from "@/modules/pv/components/PvCatalogImage";
import { PvProductImageField } from "@/modules/pv/components/PvProductImageField";
import { PvSwitch } from "@/modules/pv/components/PvSwitch";
import {
  useApprovePvProfile,
  usePvAdminProfiles,
  useSavePvProfile,
  useSetPvPublished,
} from "@/modules/pv/hooks/use-pv";
import type { PvAdminProfile } from "@/modules/pv/types/pv.types";
import { PvDetailDrawer } from "@/modules/pv-orders/pages/PvDetailDrawer";
import { LabeledField } from "@/modules/pv-orders/pages/PvFulfillmentFields";
import { PointStatusChip } from "@/modules/pv-orders/pages/pv-orders-ui";
import {
  useDebounced,
  useFormatters,
} from "@/modules/pv-orders/pages/pv-orders-utils";
import {
  detailsChanged,
  priceDigits,
  priceText,
  toForm,
  toPayload,
  type PvProductForm,
} from "./pv-product-form";
import "@/modules/pv-orders/pages/pv-fulfillment.css";

/** Trường mà lỗi 422 của BE hiện ngay dưới ô; lỗi khác hiện bằng thông báo. */
const FORM_FIELDS = [
  "display_name",
  "description",
  "app_price",
  "images",
] as const;

export type PvProductTarget = PvAdminProfile | "new";
export interface PvMasterOption {
  value: string;
  label: string;
}

interface DrawerContext {
  groups: PvMasterOption[];
  tags: PvMasterOption[];
  canManage: boolean;
  canPublish: boolean;
  /** Báo bản ghi mới nhất sau khi lưu để trang giữ đúng phiên bản. */
  onSaved: (profile: PvAdminProfile) => void;
  onStale: () => void;
  onClose: () => void;
}

export function PvProductDrawer({
  target,
  ...context
}: DrawerContext & { target: PvProductTarget | null }) {
  // Giữ sản phẩm vừa xem trong lúc ngăn trượt đóng để nội dung không chớp trống.
  const [shown, setShown] = useState(target);
  if (target !== null && target !== shown) setShown(target);
  const openId =
    target === null ? null : target === "new" ? "new" : target.sku_id;

  return (
    <PvDetailDrawer openId={openId} onClose={context.onClose}>
      {(shownId, titleId) => {
        const key = `${shownId}-${openId === null}`;
        if (shown === "new") {
          return <AddProduct key={key} titleId={titleId} {...context} />;
        }
        return shown ? (
          <ProductForm
            key={key}
            profile={shown}
            titleId={titleId}
            {...context}
          />
        ) : null;
      }}
    </PvDetailDrawer>
  );
}

function AddProduct({
  titleId,
  ...context
}: DrawerContext & { titleId: string }) {
  const [picked, setPicked] = useState<PvAdminProfile | null>(null);
  return picked ? (
    <ProductForm
      profile={picked}
      titleId={titleId}
      onPickAgain={() => setPicked(null)}
      {...context}
    />
  ) : (
    <ProductPicker
      titleId={titleId}
      onPick={setPicked}
      onClose={context.onClose}
    />
  );
}

function ProductPicker({
  titleId,
  onPick,
  onClose,
}: {
  titleId: string;
  onPick: (profile: PvAdminProfile) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [search, setSearch] = useState("");
  const query = usePvAdminProfiles(
    {
      keyword: useDebounced(search.trim()),
      sku_status: "ACTIVE",
      published: "0",
      per_page: "20",
    },
    { fresh: true },
  );
  const rows = (query.data?.data ?? []).filter((row) => !row.published);
  const total = query.data?.meta?.total ?? rows.length;

  return (
    <div className="hn-inbound-scan-shell">
      <header className="hn-inbound-scan-header">
        <h2>
          <span id={titleId}>{t("pv.productCatalog.addAction")}</span>
        </h2>
        <div className="hn-inbound-scan-header-actions">
          <ActionIconButton
            kind="close"
            label={t("pvOrders.common.close")}
            onClick={onClose}
          />
        </div>
      </header>
      <div className="hn-inbound-scan-body">
        <div className="hn-inbound-tab-panel pv-catalog-picker">
          <div className="pv-catalog-picker__search">
            <UiIcon name="search" />
            <UiTextField
              autoFocus
              fullWidth
              value={search}
              placeholder={t("pv.productCatalog.pickSearch")}
              slotProps={{
                htmlInput: { "aria-label": t("pv.productCatalog.pickSearch") },
              }}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <p>{t("pv.productCatalog.pickHint")}</p>
          {query.isError ? (
            <ApiErrorAlert
              error={query.error}
              title={t("pv.productCatalog.loadError")}
              hideDetails
              onRetry={() => query.refetch()}
            />
          ) : query.isFetching ? (
            <p role="status">{t("pv.productCatalog.loading")}</p>
          ) : rows.length === 0 ? (
            <p role="status">{t("pv.productCatalog.pickEmpty")}</p>
          ) : (
            <>
              <ul data-testid="pv-catalog-picker">
                {rows.map((row) => (
                  <li key={row.id}>
                    <button type="button" onClick={() => onPick(row)}>
                      <PvCatalogImage profile={row} />
                      <span>
                        <strong>{row.display_name || row.sku_name}</strong>
                        <small>{row.sku_code}</small>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {total > rows.length ? (
                <p>
                  {t("pv.productCatalog.pickMore", {
                    shown: rows.length,
                    total,
                  })}
                </p>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function ProductForm({
  profile,
  titleId,
  onPickAgain,
  groups,
  tags,
  canManage,
  canPublish,
  onSaved,
  onStale,
  onClose,
}: DrawerContext & {
  profile: PvAdminProfile;
  titleId: string;
  /** Có khi đang thêm mới: quay lại danh sách sản phẩm đang ẩn. */
  onPickAgain?: () => void;
}) {
  const t = useT();
  const fmt = useFormatters();
  const adding = Boolean(onPickAgain);
  const save = useSavePvProfile();
  const approve = useApprovePvProfile();
  const setPublished = useSetPvPublished();
  // Bản đã lưu gần nhất: mốc để biết còn gì chưa lưu và phiên bản phải gửi kèm.
  const [base, setBase] = useState(() => ({
    profile,
    form: toForm(profile),
  }));
  const [form, setForm] = useState<PvProductForm>(base.form);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [imagesBusy, setImagesBusy] = useState(false);
  const set = <K extends keyof PvProductForm>(
    field: K,
    value: PvProductForm[K],
  ) => {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors(({ [field]: _fixed, ...rest }) => rest);
  };

  const editedDetails = detailsChanged(form, base.form);
  const editedPublished = form.published !== base.form.published;
  const locked = saving || !canManage;

  const submit = async () => {
    if (!form.display_name.trim()) {
      setErrors({ display_name: t("pv.admin.errDisplayName") });
      return;
    }
    setSaving(true);
    let latest = base.profile;
    let savedDetails = false;
    try {
      const payload = toPayload(form, latest);
      if (adding) {
        latest = await approve.mutateAsync({
          skuId: latest.sku_id,
          version: latest.version,
          payload,
        });
      } else {
        if (editedDetails) {
          latest = await save.mutateAsync({
            id: latest.id,
            version: latest.version,
            payload,
          });
          savedDetails = true;
          setBase({
            profile: latest,
            form: { ...form, published: base.form.published },
          });
          onSaved(latest);
        }
        if (editedPublished) {
          const result = await setPublished.mutateAsync({
            skuId: latest.sku_id,
            published: form.published,
            profileVersion: latest.version,
          });
          latest = {
            ...latest,
            published: form.published,
            version: result.pv_profile_version,
          };
        }
      }
      onSaved(latest);
      toast.success(
        t(adding ? "pv.productCatalog.created" : "pv.productCatalog.updated"),
      );
      onClose();
    } catch (error) {
      const status = normalizeError(error).status;
      if (savedDetails) toast.warning(t("pv.productCatalog.detailsOnly"));
      if (status === 412 || status === 428) {
        toast.error(t("pv.productCatalog.staleDrawer"));
        onStale();
        return;
      }
      if (adding && status === 409) {
        toast.error(t("pv.productCatalog.alreadyShown"));
        onPickAgain?.();
        return;
      }
      const { fieldErrors, message } = resolveFormErrors(error, FORM_FIELDS);
      setErrors(fieldErrors);
      if (message) toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const warehousePrice = priceText(profile.warehouse_price);

  return (
    <div className="hn-inbound-scan-shell">
      <header className="hn-inbound-scan-header">
        <h2>
          <span id={titleId}>{profile.display_name || profile.sku_name}</span>
          <small>{profile.sku_code}</small>
        </h2>
        <div className="hn-inbound-scan-header-actions">
          <PointStatusChip visible={base.form.published} />
          <ActionIconButton
            kind="close"
            label={t("pvOrders.common.close")}
            disabled={saving}
            onClick={onClose}
          />
        </div>
      </header>
      <div className="hn-inbound-scan-body">
        <div className="hn-inbound-tab-panel hn-pvo-form pv-catalog-form">
          {adding ? null : (
            <section>
              <h3>{t("pv.productCatalog.sectionVisible")}</h3>
              <label className="pv-catalog-visible">
                <PvSwitch
                  checked={form.published}
                  disabled={saving || !canPublish}
                  aria-label={t("pv.admin.publishSwitchAria")}
                  data-testid="pv-catalog-publish-switch"
                  onChange={(value) => set("published", value)}
                />
                <span>
                  {t(
                    form.published
                      ? "pv.productCatalog.visibleOn"
                      : "pv.productCatalog.visibleOff",
                  )}
                </span>
              </label>
            </section>
          )}
          <section>
            <h3>{t("pv.productCatalog.sectionInfo")}</h3>
            <div className="hn-pvo-form__fields">
              <LabeledField label={t("pv.admin.displayName")} required>
                {(id) => (
                  <UiTextField
                    id={id}
                    fullWidth
                    disabled={locked}
                    value={form.display_name}
                    error={Boolean(errors.display_name)}
                    helperText={errors.display_name}
                    slotProps={{ htmlInput: { maxLength: 255 } }}
                    onChange={(event) =>
                      set("display_name", event.target.value)
                    }
                  />
                )}
              </LabeledField>
              <LabeledField label={t("pv.admin.description")}>
                {(id) => (
                  <UiTextField
                    id={id}
                    fullWidth
                    multiline
                    minRows={2}
                    disabled={locked}
                    value={form.description}
                    error={Boolean(errors.description)}
                    helperText={errors.description}
                    slotProps={{ htmlInput: { maxLength: 500 } }}
                    onChange={(event) => set("description", event.target.value)}
                  />
                )}
              </LabeledField>
            </div>
          </section>
          <section>
            <h3>{t("pv.productCatalog.sectionPrice")}</h3>
            <div className="hn-pvo-form__fields hn-pvo-form__pair">
              <LabeledField label={t("pv.productCatalog.customerPrice")}>
                {(id) => (
                  <UiTextField
                    id={id}
                    fullWidth
                    disabled={locked}
                    value={form.app_price && fmt.number(Number(form.app_price))}
                    placeholder={t("pv.productCatalog.contactPrice")}
                    error={Boolean(errors.app_price)}
                    helperText={
                      errors.app_price ||
                      t("pv.productCatalog.customerPriceHint")
                    }
                    slotProps={{
                      htmlInput: {
                        inputMode: "numeric",
                        "data-testid": "pv-catalog-app-price",
                      },
                      input: {
                        endAdornment: (
                          <span className="hn-pvo-unit">
                            {t("pv.productCatalog.currencySuffix")}
                          </span>
                        ),
                      },
                    }}
                    onChange={(event) =>
                      set("app_price", priceDigits(event.target.value))
                    }
                  />
                )}
              </LabeledField>
              <div className="pv-catalog-stock-price">
                <span>{t("pv.productCatalog.stockPrice")}</span>
                <div data-testid="pv-catalog-warehouse-price">
                  <strong>
                    {warehousePrice
                      ? fmt.money(Number(warehousePrice))
                      : t("pv.productCatalog.noWarehousePrice")}
                  </strong>
                  {warehousePrice &&
                  canManage &&
                  form.app_price !== warehousePrice ? (
                    <UiButton
                      appearance="text"
                      size="small"
                      disabled={saving}
                      data-testid="pv-catalog-use-warehouse-price"
                      onClick={() => set("app_price", warehousePrice)}
                    >
                      {t("pv.productCatalog.useStockPrice")}
                    </UiButton>
                  ) : null}
                </div>
              </div>
            </div>
          </section>
          <section>
            <h3>{t("pv.productCatalog.sectionClass")}</h3>
            <div className="hn-pvo-form__fields">
              <LabeledField label={t("pv.productCatalog.colGroup")}>
                {(id) => (
                  <UiAutocomplete
                    id={id}
                    multiple
                    disabled={locked}
                    value={form.industry_ids}
                    options={groups}
                    onChange={(next) => set("industry_ids", next.map(String))}
                  />
                )}
              </LabeledField>
              <LabeledField label={t("pv.admin.tags")}>
                {(id) => (
                  <UiAutocomplete
                    id={id}
                    multiple
                    disabled={locked}
                    value={form.tag_ids}
                    options={tags}
                    onChange={(next) => set("tag_ids", next.map(String))}
                  />
                )}
              </LabeledField>
            </div>
          </section>
          <section>
            <h3>{t("pv.productCatalog.imagesLabel")}</h3>
            <PvProductImageField
              value={form.images}
              onChange={(images) => set("images", images)}
              onBusyChange={setImagesBusy}
              disabled={locked}
              error={errors.images}
            />
          </section>
        </div>
      </div>
      <footer className="hn-inbound-scan-footer">
        {onPickAgain ? (
          <UiButton
            className="hn-pvo-footer-lead"
            appearance="text"
            disabled={saving}
            onClick={onPickAgain}
          >
            {t("pv.productCatalog.pickAgain")}
          </UiButton>
        ) : null}
        <UiButton appearance="outlined" disabled={saving} onClick={onClose}>
          {t("pvOrders.common.cancel")}
        </UiButton>
        <UiButton
          appearance="filled"
          loading={saving}
          disabled={
            saving ||
            imagesBusy ||
            (adding
              ? !canManage || !canPublish
              : !editedDetails && !editedPublished)
          }
          data-testid="pv-catalog-submit"
          onClick={() => void submit()}
        >
          {t(adding ? "pv.productCatalog.saveAndShow" : "pvOrders.common.save")}
        </UiButton>
      </footer>
    </div>
  );
}
