import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Grid,
  Skeleton,
  Stack,
  Switch,
  UiAlert,
  UiCard,
  UiStatusBadge,
} from "@/shared/ui";
import { ActionButton } from "@/shared/components/actions";
import { getApiErrorMessage } from "@/shared/api/api-error";
import { formatDateTime } from "@/shared/utils/format-date";
import { useT } from "@/shared/i18n/useT";
import { usePromotionCopy } from "@/modules/master-data/components/promotion-copy";
import {
  fetchInboundMisaSettings,
  saveInboundMisaSettings,
  syncInboundMisaCatalogs,
} from "@/modules/inbound/services/inboundMisaService";
import {
  getSalesMisaSettings,
  saveSalesMisaSettings,
} from "@/modules/sales/services/sales-invoice.service";
import {
  inboundPayload,
  mergeConnections,
  salesPayload,
  settingsToReview,
  type MisaConnection,
  type MisaDocumentKind,
} from "./misa-connection";
import { MisaAccountingDialog } from "./MisaAccountingDialog";
import "./misa-connection.css";

const INBOUND_KEY = ["inbound-misa", "settings"];
const SALES_KEY = ["sales-misa-settings"];

/**
 * Tab "Kết nối MISA": mỗi công ty MISA một thẻ, bật/tắt gửi phiếu nhập kho và chứng từ
 * bán hàng ngay trên thẻ; chi nhánh, kho MISA và tài khoản nằm trong "Cài đặt kế toán".
 * Mỗi loại chứng từ có quyền riêng nên chỉ đọc và hiện phần người dùng được xem.
 */
export function MisaConnectionPanel({
  canInbound,
  canSales,
}: {
  canInbound: boolean;
  canSales: boolean;
}) {
  const t = useT();
  const copy = usePromotionCopy();
  const inbound = useQuery({
    queryKey: INBOUND_KEY,
    queryFn: fetchInboundMisaSettings,
    enabled: canInbound,
  });
  const sales = useQuery({
    queryKey: SALES_KEY,
    queryFn: getSalesMisaSettings,
    enabled: canSales,
  });
  const [openedKey, setOpenedKey] = useState<string | null>(null);

  const error = inbound.error ?? sales.error;
  if (error)
    return (
      <UiAlert tone="error">
        {getApiErrorMessage(error, t("inbound.misa.config.loadError"))}
      </UiAlert>
    );
  if (inbound.isLoading || sales.isLoading)
    return <Skeleton variant="rounded" height={320} />;

  const connections = mergeConnections(
    inbound.data?.connections ?? [],
    sales.data?.connections ?? [],
  );
  const writeEnabled = (inbound.data ?? sales.data)?.write_enabled === true;
  const opened = connections.find((row) => row.key === openedKey);
  return (
    <Stack spacing={2}>
      {writeEnabled ? null : (
        <UiAlert tone="warning" title={t("inbound.misa.config.writeOffTitle")}>
          {copy(
            "Chưa bật gửi được cho tới khi quản trị hệ thống mở quyền ghi MISA trên máy chủ.",
            "Sending cannot be turned on until the system administrator allows writing to MISA on the server.",
          )}
        </UiAlert>
      )}
      <Grid container spacing={2}>
        {connections.map((connection) => (
          <Grid key={connection.key} size={{ xs: 12, lg: 6 }}>
            <ConnectionCard
              connection={connection}
              writeEnabled={writeEnabled}
              onOpenSettings={() => setOpenedKey(connection.key)}
            />
          </Grid>
        ))}
      </Grid>
      {opened ? (
        <MisaAccountingDialog
          connection={opened}
          purposes={inbound.data?.purchase_purposes ?? []}
          vatRates={inbound.data?.vat_rates ?? []}
          onClose={() => setOpenedKey(null)}
        />
      ) : null}
    </Stack>
  );
}

function ConnectionCard({
  connection,
  writeEnabled,
  onOpenSettings,
}: {
  connection: MisaConnection;
  writeEnabled: boolean;
  onOpenSettings: () => void;
}) {
  const t = useT();
  const copy = usePromotionCopy();
  const queryClient = useQueryClient();
  const { inbound, sales } = connection;
  const refresh = () =>
    Promise.all(
      [INBOUND_KEY, SALES_KEY, ["inbound"], ["sales-misa-accounts"]].map(
        (queryKey) => queryClient.invalidateQueries({ queryKey }),
      ),
    );
  const toggle = useMutation({
    mutationFn: async ({
      kind,
      enabled,
    }: {
      kind: MisaDocumentKind;
      enabled: boolean;
    }) => {
      // Chi nhánh khai một lần, dùng chung cho cả hai loại chứng từ.
      const branch_id = connection.branchId;
      if (kind === "inbound" && inbound)
        await saveInboundMisaSettings(connection.key, {
          ...inboundPayload(inbound),
          branch_id,
          enabled,
        });
      if (kind === "sales" && sales)
        await saveSalesMisaSettings(connection.key, {
          ...salesPayload(sales),
          branch_id,
          enabled,
        });
    },
    onSuccess: async (_result, { kind, enabled }) => {
      const messages = {
        inbound: enabled
          ? copy(
              "Đã bật gửi phiếu nhập kho sang MISA.",
              "Goods receipts are now sent to MISA.",
            )
          : copy(
              "Đã tắt gửi phiếu nhập kho sang MISA.",
              "Goods receipts are no longer sent to MISA.",
            ),
        sales: enabled
          ? copy(
              "Đã bật gửi chứng từ bán hàng sang MISA.",
              "Sales vouchers are now sent to MISA.",
            )
          : copy(
              "Đã tắt gửi chứng từ bán hàng sang MISA.",
              "Sales vouchers are no longer sent to MISA.",
            ),
      };
      toast.success(messages[kind]);
      await refresh();
    },
    // Lỗi hiện trong thẻ; đọc lại vì có thể người khác vừa sửa.
    onError: () => void refresh(),
  });
  const check = useMutation({
    mutationFn: () => syncInboundMisaCatalogs(connection.key),
    onSuccess: async () => {
      toast.success(t("inbound.misa.config.checked"));
      await refresh();
    },
    onError: () => {},
  });
  const busy = toggle.isPending || check.isPending;
  const review = settingsToReview(connection);
  const failure = toggle.error ?? check.error;

  const row = (
    kind: MisaDocumentKind,
    settings: { enabled: boolean; can_edit: boolean } | undefined,
    label: string,
    help: string,
  ) => {
    if (!settings) return null;
    const id = `misa-${connection.key}-${kind}`;
    const checked =
      toggle.isPending && toggle.variables.kind === kind
        ? toggle.variables.enabled
        : settings.enabled;
    return (
      <div className="hn-misa-row">
        <label htmlFor={id}>
          <strong>{label}</strong>
          <span>{help}</span>
        </label>
        <Switch
          id={id}
          checked={checked}
          // Máy chủ chưa mở quyền ghi: chỉ cho tắt.
          disabled={
            busy || !settings.can_edit || (!writeEnabled && !settings.enabled)
          }
          onChange={(event) => {
            check.reset();
            toggle.mutate({ kind, enabled: event.target.checked });
          }}
        />
      </div>
    );
  };

  return (
    <UiCard
      className="hn-settings-card"
      title={connection.name}
      action={
        <UiStatusBadge
          tone={connection.configured ? "success" : "neutral"}
          label={
            connection.configured
              ? copy("Đã kết nối", "Connected")
              : copy("Chưa kết nối", "Not connected")
          }
        />
      }
    >
      {connection.configured ? (
        <div className="hn-misa-card">
          {inbound?.last_synced_at ? (
            <p className="hn-misa-meta">
              {copy("Đồng bộ gần nhất", "Last synced")}:{" "}
              {formatDateTime(inbound.last_synced_at)}
            </p>
          ) : null}
          {row(
            "inbound",
            inbound,
            copy("Gửi phiếu nhập kho", "Send goods receipts"),
            copy(
              "MISA nhận xong thì phiếu nhập mới quét được.",
              "A receipt can be scanned only after MISA accepts it.",
            ),
          )}
          {row(
            "sales",
            sales,
            copy("Gửi chứng từ bán hàng", "Send sales vouchers"),
            copy(
              "MISA nhận xong thì kho mới thấy phiếu xuất.",
              "The warehouse sees the issue slip only after MISA accepts.",
            ),
          )}
          <div className="hn-misa-row">
            <div>
              <strong>{copy("Cài đặt kế toán", "Accounting settings")}</strong>
              <span>
                {copy(
                  "Chi nhánh, kho MISA, tài khoản",
                  "Branch, MISA warehouse, accounts",
                )}
              </span>
            </div>
            <div className="hn-misa-row__end">
              {review ? (
                <UiStatusBadge
                  tone="warning"
                  label={`${review} ${copy("mục cần xem", "to review")}`}
                />
              ) : (
                <UiStatusBadge
                  tone="success"
                  label={copy("Đã đủ", "Complete")}
                />
              )}
              <ActionButton
                kind={connection.canEdit ? "edit" : "view"}
                appearance="flat"
                disabled={busy}
                onClick={onOpenSettings}
              >
                {connection.canEdit ? copy("Sửa", "Edit") : copy("Xem", "View")}
              </ActionButton>
            </div>
          </div>
          {failure ? (
            <UiAlert tone="error">
              {getApiErrorMessage(
                failure,
                check.error
                  ? t("inbound.misa.config.checkError")
                  : t("inbound.misa.config.saveError"),
              )}
            </UiAlert>
          ) : null}
          {inbound?.can_edit ? (
            <Stack direction="row" sx={{ justifyContent: "flex-end" }}>
              <ActionButton
                kind="refresh"
                loading={check.isPending}
                disabled={busy}
                onClick={() => {
                  toggle.reset();
                  check.mutate();
                }}
              >
                {t("inbound.misa.config.check")}
              </ActionButton>
            </Stack>
          ) : null}
        </div>
      ) : (
        <p className="hn-misa-meta">
          {copy(
            "Chưa có thông tin kết nối MISA cho công ty này.",
            "MISA is not connected for this company yet.",
          )}
        </p>
      )}
    </UiCard>
  );
}
