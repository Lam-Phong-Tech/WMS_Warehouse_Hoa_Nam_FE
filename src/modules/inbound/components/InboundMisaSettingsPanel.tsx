import { useState } from "react";
import dayjs from "dayjs";
import { toast } from "sonner";
import {
  Grid,
  Skeleton,
  Stack,
  UiAlert,
  UiCard,
  UiFormField,
  UiSelect,
  UiStatusBadge,
  UiText,
  UiTextField,
  UiVuexyDateField,
} from "@/shared/ui";
import { getApiErrorMessage } from "@/shared/api/api-error";
import { ActionButton } from "@/shared/components/actions";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { useT } from "@/shared/i18n/useT";
import { formatDateTime } from "@/shared/utils/format-date";
import {
  useInboundMisaSettings,
  useSaveInboundMisaSettings,
  useSyncInboundMisaCatalogs,
} from "@/modules/inbound/hooks/use-inbound-misa";
import type {
  InboundMisaAccount,
  InboundMisaConnectionSettings,
  InboundMisaSettings,
} from "@/modules/inbound/services/inboundMisaService";

/** Tab "Kết nối MISA" của Cấu hình kho: mỗi dữ liệu kế toán MISA một thẻ. */
export function InboundMisaSettingsPanel() {
  const t = useT();
  const query = useInboundMisaSettings(true);
  if (query.isLoading) return <Skeleton variant="rounded" height={320} />;
  if (query.error || !query.data)
    return (
      <UiAlert tone="error">
        {getApiErrorMessage(query.error, t("inbound.misa.config.loadError"))}
      </UiAlert>
    );
  return (
    <Stack spacing={2}>
      {query.data.write_enabled ? null : (
        <UiAlert tone="warning" title={t("inbound.misa.config.writeOffTitle")}>
          {t("inbound.misa.config.writeOffBody")}
        </UiAlert>
      )}
      <Grid container spacing={2}>
        {query.data.connections.map((connection) => (
          <Grid key={connection.key} size={{ xs: 12, lg: 6 }}>
            {/* Đổi phiên bản = đã lưu ở đâu đó: dựng lại form theo dữ liệu mới. */}
            <ConnectionCard
              key={connection.version}
              connection={connection}
              settings={query.data}
            />
          </Grid>
        ))}
      </Grid>
    </Stack>
  );
}

/** Chọn trong danh mục tài khoản MISA; chưa đọc được danh mục thì gõ số tài khoản. */
function AccountInput({
  id,
  label,
  accounts,
  value,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  accounts: InboundMisaAccount[];
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  if (accounts.length === 0) {
    return (
      <UiTextField
        id={id}
        fullWidth
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  }
  const options = accounts.map((row) => ({
    value: row.number,
    label: `${row.number} · ${row.name}`,
  }));
  return (
    <UiSelect
      id={id}
      fullWidth
      searchable
      // Tài khoản bắt buộc: xóa ô thì giữ nguyên giá trị đang có.
      clearValue={value}
      aria-label={label}
      value={value}
      disabled={disabled}
      options={
        accounts.some((row) => row.number === value)
          ? options
          : [{ value, label: value }, ...options]
      }
      onChange={onChange}
    />
  );
}

function ConnectionCard({
  connection,
  settings,
}: {
  connection: InboundMisaConnectionSettings;
  settings: InboundMisaSettings;
}) {
  const t = useT();
  const saveMutation = useSaveInboundMisaSettings();
  const syncMutation = useSyncInboundMisaCatalogs();
  const [form, setForm] = useState(() => ({
    enabled: connection.enabled,
    startDate: connection.start_date ?? "",
    debit: connection.debit_account,
    credit: connection.credit_account,
    vat: connection.vat_account,
    vatRate:
      connection.default_vat_rate === null
        ? ""
        : String(connection.default_vat_rate),
    branch: connection.branch_id ?? "",
    purpose: connection.purchase_purpose_id ?? "",
    stocks: Object.fromEntries(
      connection.warehouses.map((row) => [row.id, row.stock_code ?? ""]),
    ) as Record<string, string>,
  }));
  const [error, setError] = useState("");
  const patch = (next: Partial<typeof form>) =>
    setForm((current) => ({ ...current, ...next }));
  const busy = saveMutation.isPending || syncMutation.isPending;
  const disabled = busy || !connection.can_edit;
  const fieldId = (name: string) => `misa-${connection.key}-${name}`;
  const choose = { value: "", label: t("inbound.misa.config.choose") };

  const accounts = connection.accounts ?? [];

  const save = async () => {
    setError("");
    try {
      await saveMutation.mutateAsync({
        connection: connection.key,
        payload: {
          version: connection.version,
          enabled: form.enabled,
          start_date: form.startDate || null,
          debit_account: form.debit.trim(),
          credit_account: form.credit.trim(),
          vat_account: form.vat.trim(),
          default_vat_rate: form.vatRate === "" ? null : Number(form.vatRate),
          branch_id: form.branch || null,
          purchase_purpose_id: form.purpose || null,
          warehouse_stocks: connection.warehouses.map((row) => ({
            warehouse_id: row.id,
            stock_code: form.stocks[row.id] || null,
          })),
        },
      });
      toast.success(t("inbound.misa.config.saved"));
    } catch (cause) {
      setError(getApiErrorMessage(cause, t("inbound.misa.config.saveError")));
    }
  };

  const check = async () => {
    setError("");
    try {
      await syncMutation.mutateAsync(connection.key);
      toast.success(t("inbound.misa.config.checked"));
    } catch (cause) {
      setError(getApiErrorMessage(cause, t("inbound.misa.config.checkError")));
    }
  };

  return (
    <UiCard
      className="hn-settings-card"
      title={connection.name}
      action={
        <UiStatusBadge
          tone={connection.configured ? "success" : "neutral"}
          label={t(
            connection.configured
              ? "inbound.misa.config.connected"
              : "inbound.misa.config.notConfigured",
          )}
        />
      }
    >
      {connection.configured ? (
        <Stack spacing={2}>
          <UiText variant="secondary">
            {t("inbound.misa.config.meta", {
              warehouses:
                connection.warehouses.map((row) => row.name).join(", ") ||
                EMPTY_TEXT,
              at: connection.last_synced_at
                ? formatDateTime(connection.last_synced_at)
                : EMPTY_TEXT,
            })}
          </UiText>
          <UiFormField
            label={t("inbound.misa.config.enabled")}
            htmlFor={fieldId("enabled")}
          >
            <UiSelect
              id={fieldId("enabled")}
              fullWidth
              aria-label={t("inbound.misa.config.enabled")}
              value={form.enabled ? "1" : "0"}
              disabled={disabled}
              options={[
                { value: "1", label: t("inbound.misa.config.on") },
                { value: "0", label: t("inbound.misa.config.off") },
              ]}
              onChange={(value) => patch({ enabled: value === "1" })}
            />
          </UiFormField>
          <UiFormField
            label={t("inbound.misa.config.startDate")}
            htmlFor={fieldId("start")}
            required={form.enabled}
            helperText={t("inbound.misa.config.startDateHelp")}
          >
            <UiVuexyDateField
              id={fieldId("start")}
              field={fieldId("start")}
              aria-label={t("inbound.misa.config.startDate")}
              value={form.startDate ? dayjs(form.startDate) : null}
              disabled={disabled}
              onChange={(next) =>
                patch({ startDate: next ? next.format("YYYY-MM-DD") : "" })
              }
              showToday
            />
          </UiFormField>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 6 }}>
              <UiFormField
                label={t("inbound.misa.config.debit")}
                htmlFor={fieldId("debit")}
                helperText={t("inbound.misa.config.debitHelp")}
              >
                <AccountInput
                  id={fieldId("debit")}
                  label={t("inbound.misa.config.debit")}
                  accounts={accounts}
                  value={form.debit}
                  disabled={disabled}
                  onChange={(value) => patch({ debit: value })}
                />
              </UiFormField>
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <UiFormField
                label={t("inbound.misa.config.credit")}
                htmlFor={fieldId("credit")}
                required
              >
                <AccountInput
                  id={fieldId("credit")}
                  label={t("inbound.misa.config.credit")}
                  accounts={accounts}
                  value={form.credit}
                  disabled={disabled}
                  onChange={(value) => patch({ credit: value })}
                />
              </UiFormField>
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <UiFormField
                label={t("inbound.misa.config.vat")}
                htmlFor={fieldId("vat")}
                required
              >
                <AccountInput
                  id={fieldId("vat")}
                  label={t("inbound.misa.config.vat")}
                  accounts={accounts}
                  value={form.vat}
                  disabled={disabled}
                  onChange={(value) => patch({ vat: value })}
                />
              </UiFormField>
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <UiFormField
                label={t("inbound.misa.config.vatRate")}
                htmlFor={fieldId("rate")}
                helperText={t("inbound.misa.config.vatRateHelp")}
              >
                <UiSelect
                  id={fieldId("rate")}
                  fullWidth
                  aria-label={t("inbound.misa.config.vatRate")}
                  value={form.vatRate}
                  disabled={disabled}
                  options={[
                    { value: "", label: t("inbound.misa.config.vatRateNone") },
                    ...settings.vat_rates.map((rate) => ({
                      value: String(rate),
                      label: `${rate}%`,
                    })),
                  ]}
                  onChange={(value) => patch({ vatRate: value })}
                />
              </UiFormField>
            </Grid>
          </Grid>
          <UiFormField
            label={t("inbound.misa.config.branch")}
            htmlFor={fieldId("branch")}
            required
          >
            <UiSelect
              id={fieldId("branch")}
              fullWidth
              aria-label={t("inbound.misa.config.branch")}
              value={form.branch}
              disabled={disabled}
              options={[
                choose,
                ...connection.branches.map((row) => ({
                  value: row.id,
                  label: row.name,
                })),
              ]}
              onChange={(value) => patch({ branch: value })}
            />
          </UiFormField>
          <UiFormField
            label={t("inbound.misa.config.purpose")}
            htmlFor={fieldId("purpose")}
            required
          >
            <UiSelect
              id={fieldId("purpose")}
              fullWidth
              aria-label={t("inbound.misa.config.purpose")}
              value={form.purpose}
              disabled={disabled}
              options={[
                choose,
                ...settings.purchase_purposes.map((row) => ({
                  value: row.id,
                  label: row.name,
                })),
              ]}
              onChange={(value) => patch({ purpose: value })}
            />
          </UiFormField>
          <UiText variant="cardTitle">
            {t("inbound.misa.config.mapTitle")}
          </UiText>
          {connection.warehouses.map((row) => (
            <UiFormField
              key={row.id}
              label={`${row.code} · ${row.name}`}
              htmlFor={fieldId(`stock-${row.id}`)}
            >
              <UiSelect
                id={fieldId(`stock-${row.id}`)}
                fullWidth
                aria-label={`${t("inbound.misa.config.mapMisa")} ${row.name}`}
                value={form.stocks[row.id] ?? ""}
                disabled={disabled}
                options={[
                  choose,
                  ...connection.stocks.map((stock) => ({
                    value: stock.code,
                    label: `${stock.code} · ${stock.name}`,
                  })),
                ]}
                onChange={(value) =>
                  patch({ stocks: { ...form.stocks, [row.id]: value } })
                }
              />
            </UiFormField>
          ))}
          <UiText variant="secondary">
            {t("inbound.misa.config.mapHelp")}
          </UiText>
          {connection.accounts_error ? (
            <UiAlert tone="warning">
              {t("inbound.misa.config.accountsError", {
                message: connection.accounts_error,
              })}
            </UiAlert>
          ) : null}
          {error ? <UiAlert tone="error">{error}</UiAlert> : null}
          {connection.can_edit ? (
            <Stack
              direction="row"
              spacing={1.5}
              sx={{ justifyContent: "flex-end" }}
            >
              <ActionButton
                kind="sync"
                appearance="tonal"
                loading={syncMutation.isPending}
                disabled={busy}
                onClick={() => void check()}
              >
                {t("inbound.misa.config.check")}
              </ActionButton>
              <ActionButton
                kind="save"
                loading={saveMutation.isPending}
                disabled={busy}
                onClick={() => void save()}
              >
                {t("inbound.misa.config.save")}
              </ActionButton>
            </Stack>
          ) : null}
        </Stack>
      ) : (
        <UiAlert tone="warning">
          {t("inbound.misa.config.noAccess", { name: connection.name })}
        </UiAlert>
      )}
    </UiCard>
  );
}
