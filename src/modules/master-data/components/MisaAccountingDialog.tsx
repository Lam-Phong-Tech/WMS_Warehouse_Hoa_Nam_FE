import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Grid,
  Stack,
  UiAlert,
  UiDialog,
  UiFormField,
  UiSelect,
  UiTabs,
} from "@/shared/ui";
import { ActionButton } from "@/shared/components/actions";
import { getApiErrorMessage } from "@/shared/api/api-error";
import { useT } from "@/shared/i18n/useT";
import { MisaAccountInput } from "@/modules/inbound/components/MisaAccountInput";
import { usePromotionCopy } from "@/modules/master-data/components/promotion-copy";
import { saveInboundMisaSettings } from "@/modules/inbound/services/inboundMisaService";
import {
  SALES_MISA_ACCOUNT_FIELDS,
  saveSalesMisaSettings,
  type SalesMisaAccountField,
} from "@/modules/sales/services/sales-invoice.service";
import {
  INBOUND_ACCOUNT_FIELDS,
  inboundPayload,
  isUnusableAccount,
  salesPayload,
  type MisaConnection,
  type MisaDocumentKind,
} from "./misa-connection";

type Tab = "shared" | MisaDocumentKind;

/** Form "Cài đặt kế toán" của một công ty MISA: phần dùng chung, phiếu nhập kho và bán hàng. */
export function MisaAccountingDialog({
  connection,
  purposes,
  vatRates,
  onClose,
}: {
  connection: MisaConnection;
  purposes: { id: string; name: string }[];
  vatRates: number[];
  onClose: () => void;
}) {
  const t = useT();
  const copy = usePromotionCopy();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>("shared");
  const [branch, setBranch] = useState(connection.branchId ?? "");
  // Chép một lần lúc mở: người khác sửa giữa chừng thì máy chủ báo sai phiên bản.
  const [saved, setSaved] = useState(() => ({
    inbound: connection.inbound && inboundPayload(connection.inbound),
    sales: connection.sales && salesPayload(connection.sales),
  }));
  const [inbound, setInbound] = useState(saved.inbound);
  const [sales, setSales] = useState(saved.sales);

  const save = useMutation({
    mutationFn: async () => {
      const branch_id = branch || null;
      // Chỉ gửi phần có đổi. Phần đã lưu được thì nhận phiên bản mới để bấm lưu lại không lỗi.
      if (inbound && connection.inbound?.can_edit) {
        const next = { ...inbound, branch_id };
        if (JSON.stringify(next) !== JSON.stringify(saved.inbound)) {
          try {
            const { version } = await saveInboundMisaSettings(
              connection.key,
              next,
            );
            const stored = { ...next, version };
            setInbound(stored);
            setSaved((current) => ({ ...current, inbound: stored }));
          } catch (error) {
            setTab(branch ? "inbound" : "shared");
            throw error;
          }
        }
      }
      if (sales && connection.sales?.can_edit) {
        const next = { ...sales, branch_id };
        if (JSON.stringify(next) !== JSON.stringify(saved.sales)) {
          try {
            const { version } = await saveSalesMisaSettings(
              connection.key,
              next,
            );
            const stored = { ...next, version };
            setSales(stored);
            setSaved((current) => ({ ...current, sales: stored }));
          } catch (error) {
            setTab(branch ? "sales" : "shared");
            throw error;
          }
        }
      }
    },
    onSuccess: () => {
      toast.success(t("inbound.misa.config.saved"));
      onClose();
    },
    // Lỗi hiện cạnh form.
    onError: () => {},
    onSettled: () =>
      Promise.all(
        [
          ["inbound-misa", "settings"],
          ["inbound"],
          ["sales-misa-settings"],
          ["sales-misa-accounts"],
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      ),
  });

  const { accounts } = connection;
  const id = (name: string) => `misa-${connection.key}-${name}`;
  const choose = { value: "", label: t("inbound.misa.config.choose") };
  const inboundLocked = save.isPending || !connection.inbound?.can_edit;
  const salesLocked = save.isPending || !connection.sales?.can_edit;
  const salesLabels: Record<SalesMisaAccountField, string> = {
    receivable_account: copy("TK công nợ", "Receivable account"),
    revenue_account: copy("TK doanh thu", "Revenue account"),
    vat_account: copy("TK thuế GTGT", "VAT account"),
    discount_account: copy("TK chiết khấu", "Discount account"),
    cost_account: copy("TK giá vốn", "COGS account"),
    stock_account: copy("TK kho", "Stock account"),
  };
  const inboundLabels = {
    debit_account: t("inbound.misa.config.debit"),
    credit_account: t("inbound.misa.config.credit"),
    vat_account: t("inbound.misa.config.vat"),
  };
  const accountField = (
    fieldId: string,
    label: string,
    value: string,
    disabled: boolean,
    onChange: (value: string) => void,
    help?: string,
  ) => {
    const unusable = isUnusableAccount(accounts, value);
    return (
      <Grid key={fieldId} size={{ xs: 12, sm: 6 }}>
        <UiFormField
          label={label}
          htmlFor={fieldId}
          required
          error={unusable}
          helperText={
            unusable
              ? `${value}: ${copy("không dùng được trên MISA, chọn lại", "not usable in MISA, choose another")}`
              : help
          }
        >
          <MisaAccountInput
            id={fieldId}
            label={label}
            accounts={accounts}
            value={value}
            disabled={disabled}
            onChange={onChange}
          />
        </UiFormField>
      </Grid>
    );
  };
  const autoNote = (
    <p className="hn-misa-meta">
      {copy(
        "Tài khoản tự lấy từ MISA, chỉ sửa khi kế toán yêu cầu.",
        "Accounts are taken from MISA. Change them only if accounting asks.",
      )}
    </p>
  );
  const close = () => {
    if (!save.isPending) onClose();
  };

  return (
    <UiDialog
      open
      contentReady
      maxWidth="md"
      className="hn-settings-dialog"
      onClose={close}
      closeButton={{
        label: copy("Đóng", "Close"),
        onClick: close,
        disabled: save.isPending,
      }}
      title={`${copy("Cài đặt kế toán", "Accounting settings")} · ${connection.name}`}
      actions={
        <>
          <ActionButton kind="cancel" disabled={save.isPending} onClick={close}>
            {connection.canEdit ? copy("Hủy", "Cancel") : copy("Đóng", "Close")}
          </ActionButton>
          {connection.canEdit ? (
            <ActionButton
              kind="save"
              loading={save.isPending}
              disabled={save.isPending}
              onClick={() => save.mutate()}
            >
              {t("inbound.misa.config.save")}
            </ActionButton>
          ) : null}
        </>
      }
    >
      <Stack spacing={2}>
        <UiTabs
          aria-label={copy("Cài đặt kế toán", "Accounting settings")}
          value={tab}
          onChange={(key) => setTab(key as Tab)}
          items={[
            { key: "shared", label: copy("Dùng chung", "Shared") },
            ...(inbound
              ? [
                  {
                    key: "inbound",
                    label: copy("Phiếu nhập kho", "Goods receipts"),
                  },
                ]
              : []),
            ...(sales
              ? [{ key: "sales", label: copy("Bán hàng", "Sales") }]
              : []),
          ]}
        />
        {connection.inbound?.accounts_error ? (
          <UiAlert tone="warning">
            {t("inbound.misa.config.accountsError", {
              message: connection.inbound.accounts_error,
            })}
          </UiAlert>
        ) : null}
        {tab === "shared" ? (
          <>
            <UiFormField
              label={t("inbound.misa.config.branch")}
              htmlFor={id("branch")}
              required
              helperText={
                connection.branches.length
                  ? undefined
                  : copy(
                      "Chưa có danh mục chi nhánh: bấm “Kiểm tra kết nối” trên thẻ công ty.",
                      "No branches yet: use “Check connection” on the company card.",
                    )
              }
            >
              <UiSelect
                id={id("branch")}
                fullWidth
                aria-label={t("inbound.misa.config.branch")}
                value={branch}
                disabled={save.isPending || !connection.canEdit}
                options={[
                  choose,
                  ...connection.branches.map((row) => ({
                    value: row.id,
                    label: row.name,
                  })),
                ]}
                onChange={setBranch}
              />
            </UiFormField>
            {inbound && connection.inbound
              ? connection.inbound.warehouses.map((row) => (
                  <UiFormField
                    key={row.id}
                    label={`${t("inbound.misa.config.mapMisa")} · ${row.code} · ${row.name}`}
                    htmlFor={id(`stock-${row.id}`)}
                    helperText={t("inbound.misa.config.mapHelp")}
                  >
                    <UiSelect
                      id={id(`stock-${row.id}`)}
                      fullWidth
                      aria-label={`${t("inbound.misa.config.mapMisa")} ${row.name}`}
                      value={
                        inbound.warehouse_stocks.find(
                          (stock) => stock.warehouse_id === row.id,
                        )?.stock_code ?? ""
                      }
                      disabled={inboundLocked}
                      options={[
                        choose,
                        ...(connection.inbound?.stocks ?? []).map((stock) => ({
                          value: stock.code,
                          label: `${stock.code} · ${stock.name}`,
                        })),
                      ]}
                      onChange={(value) =>
                        setInbound({
                          ...inbound,
                          warehouse_stocks: inbound.warehouse_stocks.map(
                            (stock) =>
                              stock.warehouse_id === row.id
                                ? { ...stock, stock_code: value || null }
                                : stock,
                          ),
                        })
                      }
                    />
                  </UiFormField>
                ))
              : null}
          </>
        ) : null}
        {tab === "inbound" && inbound ? (
          <>
            {autoNote}
            <Grid container spacing={2}>
              {INBOUND_ACCOUNT_FIELDS.map((field) =>
                accountField(
                  id(`inbound-${field}`),
                  inboundLabels[field],
                  inbound[field],
                  inboundLocked,
                  (value) => setInbound({ ...inbound, [field]: value }),
                  field === "debit_account"
                    ? t("inbound.misa.config.debitHelp")
                    : undefined,
                ),
              )}
              <Grid size={{ xs: 12, sm: 6 }}>
                <UiFormField
                  label={t("inbound.misa.config.vatRate")}
                  htmlFor={id("rate")}
                  helperText={t("inbound.misa.config.vatRateHelp")}
                >
                  <UiSelect
                    id={id("rate")}
                    fullWidth
                    aria-label={t("inbound.misa.config.vatRate")}
                    value={
                      inbound.default_vat_rate === null
                        ? ""
                        : String(inbound.default_vat_rate)
                    }
                    disabled={inboundLocked}
                    options={[
                      {
                        value: "",
                        label: t("inbound.misa.config.vatRateNone"),
                      },
                      ...vatRates.map((rate) => ({
                        value: String(rate),
                        label: `${rate}%`,
                      })),
                    ]}
                    onChange={(value) =>
                      setInbound({
                        ...inbound,
                        default_vat_rate: value === "" ? null : Number(value),
                      })
                    }
                  />
                </UiFormField>
              </Grid>
            </Grid>
            <UiFormField
              label={t("inbound.misa.config.purpose")}
              htmlFor={id("purpose")}
              required
            >
              <UiSelect
                id={id("purpose")}
                fullWidth
                aria-label={t("inbound.misa.config.purpose")}
                value={inbound.purchase_purpose_id ?? ""}
                disabled={inboundLocked}
                options={[
                  choose,
                  ...purposes.map((row) => ({
                    value: row.id,
                    label: row.name,
                  })),
                ]}
                onChange={(value) =>
                  setInbound({ ...inbound, purchase_purpose_id: value || null })
                }
              />
            </UiFormField>
          </>
        ) : null}
        {tab === "sales" && sales ? (
          <>
            {autoNote}
            <Grid container spacing={2}>
              {SALES_MISA_ACCOUNT_FIELDS.map((field) =>
                accountField(
                  id(`sales-${field}`),
                  salesLabels[field],
                  sales[field],
                  salesLocked,
                  (value) => setSales({ ...sales, [field]: value }),
                ),
              )}
            </Grid>
          </>
        ) : null}
        {save.error ? (
          <UiAlert tone="error">
            {getApiErrorMessage(save.error, t("inbound.misa.config.saveError"))}
          </UiAlert>
        ) : null}
      </Stack>
    </UiDialog>
  );
}
