import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Grid,
  Skeleton,
  Stack,
  Switch,
  UiAlert,
  UiDialog,
  UiFormField,
  UiSelect,
  UiStatusBadge,
} from "@/shared/ui";
import { ActionButton, RowActionButton } from "@/shared/components/actions";
import { EMPTY_TEXT } from "@/shared/constants/display";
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
  const [opened, setOpened] = useState<SalesMisaConnection | null>(null);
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
          <ConnectionTable
            connections={query.data.connections}
            onOpen={setOpened}
          />
        </Stack>
      ) : null}
      {opened ? (
        <SettingsDialog
          connection={opened}
          writeEnabled={query.data?.write_enabled === true}
          onClose={() => setOpened(null)}
        />
      ) : null}
    </section>
  );
}

/** Tài khoản MISA không có (hoặc là tài khoản tổng hợp); chưa đọc được danh mục thì không kết luận. */
function isUnusable(connection: SalesMisaConnection, number: string) {
  return (
    connection.accounts.length > 0 &&
    !connection.accounts.some((row) => row.number === number)
  );
}

function ConnectionTable({
  connections,
  onOpen,
}: {
  connections: SalesMisaConnection[];
  onOpen: (connection: SalesMisaConnection) => void;
}) {
  const copy = usePromotionCopy();
  const accountCell = (row: SalesMisaConnection) => {
    if (row.accounts.length === 0)
      return copy("Chưa đọc được từ MISA", "Not read from MISA yet");
    const bad = SALES_MISA_ACCOUNT_FIELDS.filter((field) =>
      isUnusable(row, row[field]),
    ).length;
    return bad ? (
      <UiStatusBadge
        tone="warning"
        label={`${bad} ${copy("tài khoản cần chọn lại", "accounts to reselect")}`}
      />
    ) : (
      <UiStatusBadge tone="success" label={copy("Đã đủ", "Complete")} />
    );
  };
  return (
    <div className="hn-sales-misa-table">
      <table>
        <thead>
          <tr>
            <th>{copy("Công ty MISA", "MISA company")}</th>
            <th>{copy("Gửi sang MISA", "Send to MISA")}</th>
            <th>{copy("Chi nhánh", "Branch")}</th>
            <th>{copy("Tài khoản", "Accounts")}</th>
            <th>{copy("Chức năng", "Actions")}</th>
          </tr>
        </thead>
        <tbody>
          {connections.map((row) => (
            <tr key={row.key}>
              <td>
                <strong>{row.name}</strong>
              </td>
              <td>
                <UiStatusBadge
                  tone={row.configured && row.enabled ? "success" : "neutral"}
                  label={
                    !row.configured
                      ? copy("Chưa kết nối", "Not connected")
                      : row.enabled
                        ? copy("Đang gửi", "Sending")
                        : copy("Đang tắt", "Off")
                  }
                />
              </td>
              <td>
                {(row.configured &&
                  row.branches.find((branch) => branch.id === row.branch_id)
                    ?.name) ||
                  EMPTY_TEXT}
              </td>
              <td>{row.configured ? accountCell(row) : EMPTY_TEXT}</td>
              <td>
                {row.configured ? (
                  <RowActionButton
                    kind="edit"
                    iconOnly={false}
                    appearance="flat"
                    aria-label={`${row.can_edit ? copy("Sửa", "Edit") : copy("Xem", "View")} ${row.name}`}
                    onClick={() => onOpen(row)}
                  >
                    {row.can_edit ? copy("Sửa", "Edit") : copy("Xem", "View")}
                  </RowActionButton>
                ) : (
                  EMPTY_TEXT
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SettingsDialog({
  connection,
  writeEnabled,
  onClose,
}: {
  connection: SalesMisaConnection;
  writeEnabled: boolean;
  onClose: () => void;
}) {
  const copy = usePromotionCopy();
  const queryClient = useQueryClient();
  const [form, setForm] = useState(() => ({
    enabled: connection.enabled,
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
      onClose();
    },
    // Lỗi hiện cạnh form.
    onError: () => {},
  });
  const disabled = save.isPending || !connection.can_edit;
  const id = (name: string) => `sales-misa-${connection.key}-${name}`;
  const sending = copy("Gửi sang MISA", "Send to MISA");
  const branch = copy("Chi nhánh MISA", "MISA branch");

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
      title={`${copy("Gửi chứng từ bán hàng", "Send sales vouchers")} · ${connection.name}`}
      actions={
        <>
          <ActionButton kind="cancel" disabled={save.isPending} onClick={close}>
            {connection.can_edit
              ? copy("Hủy", "Cancel")
              : copy("Đóng", "Close")}
          </ActionButton>
          {connection.can_edit ? (
            <ActionButton
              kind="save"
              loading={save.isPending}
              disabled={save.isPending}
              onClick={() => save.mutate()}
            >
              {copy("Lưu cấu hình", "Save settings")}
            </ActionButton>
          ) : null}
        </>
      }
    >
      <Stack spacing={2}>
        <div className="hn-sales-misa-switch">
          <label htmlFor={id("enabled")}>
            <strong>{sending}</strong>
            <span>
              {copy(
                "Khi bật, mọi chứng từ bán hàng được chốt đều gửi sang MISA. MISA nhận xong thì kho mới thấy phiếu xuất.",
                "When on, every confirmed sales voucher is sent to MISA. The warehouse sees the issue slip only after MISA accepts.",
              )}
            </span>
          </label>
          <Switch
            id={id("enabled")}
            checked={form.enabled}
            // Máy chủ chưa mở quyền ghi: chỉ cho tắt.
            disabled={disabled || (!writeEnabled && !form.enabled)}
            onChange={(event) => patch({ enabled: event.target.checked })}
          />
        </div>
        <h3 className="hn-sales-misa-subtitle">
          {copy("Tài khoản và chi nhánh", "Accounts and branch")}
          <span>
            {copy(
              "Tự lấy từ MISA, chỉ sửa khi kế toán yêu cầu",
              "Taken from MISA, change only if accounting asks",
            )}
          </span>
        </h3>
        <Grid container spacing={2}>
          {SALES_MISA_ACCOUNT_FIELDS.map((field) => (
            <Grid key={field} size={{ xs: 12, sm: 6 }}>
              <UiFormField
                label={labels[field]}
                htmlFor={id(field)}
                required
                error={isUnusable(connection, form[field])}
                helperText={
                  isUnusable(connection, form[field])
                    ? `${form[field]}: ${copy("không dùng được trên MISA, chọn lại", "not usable in MISA, choose another")}`
                    : undefined
                }
              >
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
      </Stack>
    </UiDialog>
  );
}
