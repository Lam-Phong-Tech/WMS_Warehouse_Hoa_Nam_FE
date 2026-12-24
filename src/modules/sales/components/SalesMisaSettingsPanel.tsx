import { useState } from "react";
import dayjs from "dayjs";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
  UiVuexyDateField,
} from "@/shared/ui";
import { ActionButton } from "@/shared/components/actions";
import { getApiErrorMessage } from "@/shared/api/api-error";
import { MisaAccountInput } from "@/modules/inbound/components/MisaAccountInput";
import { usePromotionCopy } from "@/modules/master-data/components/promotion-copy";
import {
  getSalesMisaSettings,
  SALES_MISA_ACCOUNT_FIELDS,
  saveSalesMisaSettings,
  type SalesMisaAccountField,
  type SalesMisaConnection,
} from "@/modules/sales/services/sales-invoice.service";

import "./sales-invoice.css";

const SETTINGS_KEY = ["sales-misa-settings"];

/** Phần "Bán hàng" của tab Kết nối MISA: bật gửi chứng từ bán hàng và tài khoản mặc định. */
export function SalesMisaSettingsPanel() {
  const copy = usePromotionCopy();
  const query = useQuery({
    queryKey: SETTINGS_KEY,
    queryFn: getSalesMisaSettings,
  });
  return (
    <section aria-label={copy("Bán hàng", "Sales")}>
      <h2 className="hn-sales-misa-title">
        {copy("Gửi chứng từ bán hàng", "Send sales vouchers")}
      </h2>
      {query.isLoading ? <Skeleton variant="rounded" height={260} /> : null}
      {query.error ? (
        <UiAlert tone="error">
          {getApiErrorMessage(
            query.error,
            copy(
              "Không tải được cấu hình gửi chứng từ bán hàng",
              "Could not load the sales voucher settings",
            ),
          )}
        </UiAlert>
      ) : null}
      {query.data ? (
        <Stack spacing={2}>
          {query.data.write_enabled ? null : (
            <UiAlert tone="warning">
              {copy(
                "Máy chủ chưa mở quyền ghi sang MISA nên chưa bật gửi được.",
                "The server is not allowed to write to MISA yet, so sending cannot be turned on.",
              )}
            </UiAlert>
          )}
          <Grid container spacing={2}>
            {query.data.connections.map((connection) => (
              <Grid key={connection.key} size={{ xs: 12, lg: 6 }}>
                <ConnectionCard
                  key={connection.version}
                  connection={connection}
                />
              </Grid>
            ))}
          </Grid>
        </Stack>
      ) : null}
    </section>
  );
}

function ConnectionCard({ connection }: { connection: SalesMisaConnection }) {
  const copy = usePromotionCopy();
  const queryClient = useQueryClient();
  const [form, setForm] = useState(() => ({
    enabled: connection.enabled,
    start_date: connection.start_date ?? "",
    // Chi nhánh không còn trong danh mục MISA thì phải chọn lại.
    branch_id: connection.branches.some(
      (row) => row.id === connection.branch_id,
    )
      ? (connection.branch_id ?? "")
      : "",
    ...(Object.fromEntries(
      SALES_MISA_ACCOUNT_FIELDS.map((field) => [field, connection[field]]),
    ) as Record<SalesMisaAccountField, string>),
  }));
  const patch = (next: Partial<typeof form>) =>
    setForm((current) => ({ ...current, ...next }));
  const labels: Record<SalesMisaAccountField, string> = {
    receivable_account: copy("TK công nợ", "Receivable account"),
    revenue_account: copy("TK doanh thu", "Revenue account"),
    vat_account: copy("TK thuế GTGT", "VAT account"),
    discount_account: copy("TK chiết khấu", "Discount account"),
    cost_account: copy("TK giá vốn", "COGS account"),
    stock_account: copy("TK kho", "Stock account"),
  };
  const save = useMutation({
    mutationFn: () =>
      saveSalesMisaSettings(connection.key, {
        ...form,
        version: connection.version,
        start_date: form.start_date || null,
        branch_id: form.branch_id || null,
      }),
    onSuccess: async () => {
      toast.success(
        copy(
          "Đã lưu cấu hình gửi chứng từ bán hàng.",
          "Sales voucher settings saved.",
        ),
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: SETTINGS_KEY }),
        queryClient.invalidateQueries({ queryKey: ["sales-misa-accounts"] }),
      ]);
    },
    // Lỗi hiện cạnh form.
    onError: () => {},
  });
  const disabled = save.isPending || !connection.can_edit;
  const id = (name: string) => `sales-misa-${connection.key}-${name}`;
  const sending = copy("Gửi sang MISA", "Send to MISA");
  const startDate = copy("Gửi từ ngày", "Send from");
  const branch = copy("Chi nhánh MISA", "MISA branch");

  return (
    <UiCard
      className="hn-settings-card"
      title={connection.name}
      action={
        <UiStatusBadge
          tone={connection.enabled ? "success" : "neutral"}
          label={
            connection.enabled
              ? copy("Đang gửi", "Sending")
              : copy("Chưa bật", "Off")
          }
        />
      }
    >
      {connection.configured ? (
        <Stack spacing={2}>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 6 }}>
              <UiFormField
                label={sending}
                htmlFor={id("enabled")}
                helperText={copy(
                  "Khi bật, kho chỉ thấy phiếu xuất sau khi MISA nhận.",
                  "When on, the warehouse sees the issue slip only after MISA accepts.",
                )}
              >
                <UiSelect
                  id={id("enabled")}
                  fullWidth
                  aria-label={sending}
                  value={form.enabled ? "1" : "0"}
                  disabled={disabled}
                  options={[
                    { value: "1", label: copy("Bật", "On") },
                    { value: "0", label: copy("Tắt", "Off") },
                  ]}
                  onChange={(value) => patch({ enabled: value === "1" })}
                />
              </UiFormField>
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <UiFormField
                label={startDate}
                htmlFor={id("start")}
                required={form.enabled}
                helperText={copy(
                  "Chứng từ có ngày hạch toán trước ngày này không gửi.",
                  "Vouchers posted before this date are not sent.",
                )}
              >
                <UiVuexyDateField
                  id={id("start")}
                  field={id("start")}
                  aria-label={startDate}
                  value={form.start_date ? dayjs(form.start_date) : null}
                  disabled={disabled}
                  onChange={(next) =>
                    patch({ start_date: next ? next.format("YYYY-MM-DD") : "" })
                  }
                  showToday
                />
              </UiFormField>
            </Grid>
            {SALES_MISA_ACCOUNT_FIELDS.map((field) => (
              <Grid key={field} size={{ xs: 12, sm: 6 }}>
                <UiFormField label={labels[field]} htmlFor={id(field)} required>
                  <MisaAccountInput
                    id={id(field)}
                    label={labels[field]}
                    accounts={connection.accounts}
                    value={form[field]}
                    disabled={disabled}
                    onChange={(value) => patch({ [field]: value })}
                  />
                </UiFormField>
              </Grid>
            ))}
          </Grid>
          <UiFormField
            label={branch}
            htmlFor={id("branch")}
            required={form.enabled}
            helperText={
              connection.branches.length
                ? undefined
                : copy(
                    "Chưa có danh mục chi nhánh: bấm “Kiểm tra kết nối” ở phần phiếu nhập kho phía trên.",
                    "No branches yet: use “Check connection” in the receipt section above.",
                  )
            }
          >
            <UiSelect
              id={id("branch")}
              fullWidth
              aria-label={branch}
              value={form.branch_id}
              disabled={disabled}
              options={[
                {
                  value: "",
                  label: copy("— Chọn chi nhánh —", "— Choose branch —"),
                },
                ...connection.branches.map((row) => ({
                  value: row.id,
                  label: row.name,
                })),
              ]}
              onChange={(value) => patch({ branch_id: value })}
            />
          </UiFormField>
          {save.error ? (
            <UiAlert tone="error">
              {getApiErrorMessage(
                save.error,
                copy("Không lưu được cấu hình", "Could not save the settings"),
              )}
            </UiAlert>
          ) : null}
          {connection.can_edit ? (
            <Stack direction="row" sx={{ justifyContent: "flex-end" }}>
              <ActionButton
                kind="save"
                loading={save.isPending}
                disabled={save.isPending}
                onClick={() => save.mutate()}
              >
                {copy("Lưu cấu hình", "Save settings")}
              </ActionButton>
            </Stack>
          ) : null}
        </Stack>
      ) : (
        <UiAlert tone="warning">
          {copy(
            "Chưa có thông tin kết nối MISA cho dữ liệu này.",
            "MISA is not connected for this company yet.",
          )}
        </UiAlert>
      )}
    </UiCard>
  );
}
