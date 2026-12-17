/**
 * Hai mục thu gọn của form SKU theo phương án C (GĐ3 kế hoạch MISA ở BE):
 * "Thông tin kế toán (MISA)" mở sẵn và "Thông tin ngầm định". Chỉ lưu ở WMS;
 * ô để trống thì khi đẩy sang MISA sẽ dùng mặc định của công ty.
 */
import { useMemo, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Grid,
  UiAutocomplete,
  UiNumberField,
  UiSelect,
  UiTextField,
} from "@/shared/ui";
import { useLanguageStore } from "@/shared/i18n/language.store";
import { localizedEnglish } from "@/shared/i18n/localized-english";
import { getCatalogMasters } from "@/modules/master-data/services/catalog-master.service";
import { useWarehouseDirectory } from "@/shared/data/reference-queries";
import {
  ITEM_TYPE_OPTIONS,
  PRICE_RULE,
  RATE_RULE,
  TAX_RATE_OPTIONS,
  defaultsFilledCount,
  type SkuAccountingForm,
} from "./sku-accounting-form";
import "./sku-misa.css";

type Copy = (vi: string, en: string) => string;

function useCopy(): Copy {
  const language = useLanguageStore((state) => state.language);
  return (vi, en) => (language === "vi" ? vi : localizedEnglish(en));
}

interface Props {
  form: SkuAccountingForm;
  onChange: (patch: Partial<SkuAccountingForm>) => void;
  errors: Record<string, string>;
  disabled?: boolean;
  accountOptions: string[];
  /** Nhóm đã chọn nhưng không còn ACTIVE (SKU cũ): vẫn hiện đúng tên. */
  knownCategories?: Array<{ id: string; code: string; name: string }>;
}

function Section({
  title,
  summary,
  defaultOpen = false,
  children,
}: {
  title: string;
  summary: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  return (
    <details className="hn-sku-form-section" open={defaultOpen}>
      <summary>
        <span className="hn-sku-form-section-title">{title}</span>
        <span className="hn-sku-form-section-summary">{summary}</span>
      </summary>
      <div className="hn-sku-form-section-body">{children}</div>
    </details>
  );
}

export function SkuAccountingSection({
  form,
  onChange,
  errors,
  disabled = false,
  accountOptions,
  knownCategories = [],
}: Props) {
  const copy = useCopy();
  const categoriesQuery = useQuery({
    queryKey: ["catalog-master", "ITEM_CATEGORY", "active-options"],
    queryFn: () =>
      getCatalogMasters("ITEM_CATEGORY", { status: "ACTIVE", per_page: 100 }),
    staleTime: 5 * 60_000,
  });
  const warehousesQuery = useWarehouseDirectory();

  const categoryOptions = useMemo(() => {
    const byId = new Map<string, string>();
    for (const item of knownCategories) {
      byId.set(item.id, `${item.code} · ${item.name}`);
    }
    for (const item of categoriesQuery.data?.data ?? []) {
      byId.set(item.id, `${item.code} · ${item.name}`);
    }
    return [...byId].map(([value, label]) => ({ value, label }));
  }, [categoriesQuery.data, knownCategories]);

  const warehouseOptions = useMemo(
    () =>
      (warehousesQuery.data ?? []).map((row) => ({
        value: String(row.id ?? row.warehouse_id ?? "").toLowerCase(),
        label: `${String(row.code ?? "")} · ${String(row.name ?? "")}`,
      })),
    [warehousesQuery.data],
  );

  const accountChoices = useMemo(() => {
    const values = new Set(accountOptions);
    // Giá trị đã lưu nhưng không còn trong cấu hình vẫn phải hiện ra.
    for (const field of [
      form.inventory_account,
      form.sale_account,
      form.discount_account,
      form.sale_off_account,
      form.return_account,
      form.cogs_account,
    ]) {
      if (field) values.add(field);
    }
    return [...values].map((value) => ({ value, label: value }));
  }, [accountOptions, form]);

  const error = (field: string) => errors[`accounting.${field}`] || undefined;
  const itemType =
    ITEM_TYPE_OPTIONS.find(
      (option) => option.value === form.inventoryItemType,
    ) ?? ITEM_TYPE_OPTIONS[0];
  const filled = defaultsFilledCount(form);

  const text = (
    field:
      | "guaranty_period"
      | "description"
      | "purchase_description"
      | "sale_description",
    label: string,
    multiline = false,
    max = 4000,
  ) => (
    <UiTextField
      id={`sku-accounting-${field}`}
      label={label}
      fullWidth
      multiline={multiline}
      minRows={multiline ? 2 : undefined}
      value={form[field]}
      onChange={(event) => onChange({ [field]: event.target.value })}
      disabled={disabled}
      error={Boolean(error(field))}
      helperText={error(field)}
      slotProps={{ htmlInput: { maxLength: max } }}
    />
  );

  const number = (
    field:
      | "purchase_discount_rate"
      | "fixed_unit_price"
      | "purchase_last_unit_price"
      | "sale_price1"
      | "import_tax_rate"
      | "export_tax_rate",
    label: string,
  ) => (
    <UiNumberField
      id={`sku-accounting-${field}`}
      label={label}
      fullWidth
      rule={field.endsWith("_rate") ? RATE_RULE : PRICE_RULE}
      value={form[field]}
      onChange={(next) => onChange({ [field]: next })}
      disabled={disabled}
      error={Boolean(error(field))}
      helperText={error(field)}
    />
  );

  const account = (
    field:
      | "inventory_account"
      | "sale_account"
      | "discount_account"
      | "sale_off_account"
      | "return_account"
      | "cogs_account",
    label: string,
  ) => (
    <UiSelect
      id={`sku-accounting-${field}`}
      label={label}
      value={form[field]}
      onChange={(value) => onChange({ [field]: value })}
      placeholder={copy("Mặc định MISA", "MISA default")}
      options={accountChoices}
      fullWidth
      disabled={disabled}
    />
  );

  return (
    <div className="hn-sku-accounting">
      <Section
        title={copy("Thông tin kế toán (MISA)", "Accounting (MISA)")}
        summary={[
          copy(itemType.vi, itemType.en),
          form.itemCategoryIds.length
            ? copy(
                `${form.itemCategoryIds.length} nhóm VTHH`,
                `${form.itemCategoryIds.length} item groups`,
              )
            : copy("chưa chọn nhóm VTHH", "no item group"),
        ].join(" · ")}
        defaultOpen
      >
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, md: 6 }}>
            <UiSelect
              id="sku-accounting-inventory_item_type"
              label={copy("Tính chất", "Item type")}
              value={form.inventoryItemType}
              onChange={(value) => onChange({ inventoryItemType: value })}
              options={ITEM_TYPE_OPTIONS.map((option) => ({
                value: option.value,
                label: copy(option.vi, option.en),
              }))}
              fullWidth
              disabled={disabled}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <UiAutocomplete
              multiple
              data-testid="sku-accounting-item-categories"
              label={copy("Nhóm VTHH", "Item groups")}
              options={categoryOptions}
              value={form.itemCategoryIds}
              onChange={(value) =>
                onChange({ itemCategoryIds: value.map(String) })
              }
              loading={categoriesQuery.isLoading}
              disabled={disabled}
              error={Boolean(error("item_category_ids"))}
              helperText={
                error("item_category_ids") ??
                (categoriesQuery.isSuccess && categoryOptions.length === 0
                  ? copy(
                      "Chưa có Nhóm VTHH. Đồng bộ ở Danh mục sản phẩm › Nhóm VTHH.",
                      "No item groups yet. Sync them in Product catalog › Item groups.",
                    )
                  : undefined)
              }
            />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            {text(
              "guaranty_period",
              copy("Thời hạn bảo hành", "Warranty period"),
              false,
              100,
            )}
          </Grid>
          <Grid size={{ xs: 12 }}>
            {text("description", copy("Mô tả", "Description"), true)}
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            {text(
              "purchase_description",
              copy("Diễn giải khi mua", "Purchase description"),
              true,
            )}
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            {text(
              "sale_description",
              copy("Diễn giải khi bán", "Sale description"),
              true,
            )}
          </Grid>
        </Grid>
      </Section>

      <Section
        title={copy("Thông tin ngầm định", "Defaults")}
        summary={
          filled
            ? copy(`${filled} ô đã nhập`, `${filled} fields set`)
            : copy("dùng mặc định của MISA", "MISA defaults")
        }
      >
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, md: 4 }}>
            <p className="hn-sku-form-section-group">
              {copy("Kho & tài khoản", "Warehouse & accounts")}
            </p>
            <div className="hn-sku-form-section-stack">
              <UiSelect
                id="sku-accounting-default_warehouse_id"
                label={copy("Kho ngầm định", "Default warehouse")}
                value={form.defaultWarehouseId}
                onChange={(value) => onChange({ defaultWarehouseId: value })}
                placeholder={copy("Không chọn", "None")}
                options={warehouseOptions}
                fullWidth
                disabled={disabled}
              />
              {account(
                "inventory_account",
                copy("TK kho", "Inventory account"),
              )}
              {account("sale_account", copy("TK doanh thu", "Revenue account"))}
              {account(
                "discount_account",
                copy("TK chiết khấu", "Discount account"),
              )}
              {account(
                "sale_off_account",
                copy("TK giảm giá", "Sales allowance account"),
              )}
              {account(
                "return_account",
                copy("TK trả lại", "Sales return account"),
              )}
              {account("cogs_account", copy("TK chi phí", "Cost account"))}
            </div>
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <p className="hn-sku-form-section-group">{copy("Giá", "Prices")}</p>
            <div className="hn-sku-form-section-stack">
              {number(
                "purchase_discount_rate",
                copy("Tỷ lệ CKMH (%)", "Purchase discount (%)"),
              )}
              {number(
                "fixed_unit_price",
                copy("Đơn giá mua cố định", "Fixed purchase price"),
              )}
              {number(
                "purchase_last_unit_price",
                copy("Đơn giá mua gần nhất", "Last purchase price"),
              )}
              {number("sale_price1", copy("Đơn giá bán", "Sale price"))}
            </div>
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <p className="hn-sku-form-section-group">{copy("Thuế", "Taxes")}</p>
            <div className="hn-sku-form-section-stack">
              <UiSelect
                id="sku-accounting-tax_rate"
                label={copy("Thuế suất GTGT", "VAT rate")}
                value={form.taxRate}
                onChange={(value) => onChange({ taxRate: value })}
                placeholder={copy("Mặc định MISA", "MISA default")}
                options={TAX_RATE_OPTIONS.map((option) => ({
                  value: option.value,
                  label: copy(option.vi, option.en),
                }))}
                fullWidth
                disabled={disabled}
              />
              {error("tax_rate") ? (
                <span className="hn-sku-form-section-error" role="alert">
                  {error("tax_rate")}
                </span>
              ) : null}
              {number(
                "import_tax_rate",
                copy("Thuế suất thuế NK (%)", "Import duty (%)"),
              )}
              {number(
                "export_tax_rate",
                copy("Thuế suất thuế XK (%)", "Export duty (%)"),
              )}
            </div>
          </Grid>
        </Grid>
      </Section>
    </div>
  );
}
