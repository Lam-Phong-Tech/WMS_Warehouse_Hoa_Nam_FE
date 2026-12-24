import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ActionButton } from "@/shared/components/actions";
import {
  Stack,
  UiDialog,
  UiFormField,
  UiTextField,
  useUiConfirm,
} from "@/shared/ui";
import { getMutationErrorMessage } from "@/shared/api/api-error";
import { usePromotionCopy } from "@/modules/master-data/components/promotion-copy";
import {
  cancelSalesInvoice,
  deleteSalesInvoice,
  resendSalesInvoice,
  resolveSalesDifference,
  type SalesAction,
} from "@/modules/sales/services/sales-invoice.service";

type Target = { id: string; invoice_no: string; version: number };
export type SalesServerAction = Exclude<SalesAction, "edit" | "print">;

export function useSalesActionLabels(): Record<SalesAction, string> {
  const copy = usePromotionCopy();
  return {
    edit: copy("Sửa", "Edit"),
    delete: copy("Xóa nháp", "Delete draft"),
    resend: copy("Gửi lại MISA", "Resend to MISA"),
    resolve_diff: copy("Đã xử lý lệch", "Mismatch resolved"),
    cancel: copy("Hủy chứng từ", "Cancel voucher"),
    print: copy("In phiếu", "Print"),
  };
}

/** Các thao tác gọi máy chủ của chứng từ, dùng chung cho danh sách và form chi tiết. */
export function useSalesActions(onChanged?: () => void) {
  const copy = usePromotionCopy();
  const labels = useSalesActionLabels();
  const queryClient = useQueryClient();
  const { confirm, confirmDialog } = useUiConfirm();
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState<Target | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  const call = async (job: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await job();
      toast.success(done);
      onChanged?.();
      return true;
    } catch (failure) {
      const message = getMutationErrorMessage(failure);
      setError(message);
      toast.error(message);
      return false;
    } finally {
      setBusy(false);
      void queryClient.invalidateQueries({ queryKey: ["sales-invoices"] });
    }
  };

  const run = async (action: SalesServerAction, row: Target) => {
    setError("");
    const no = row.invoice_no;
    if (action === "cancel") {
      setReason("");
      setCancelling(row);
      return;
    }
    if (action === "delete") {
      const ok = await confirm({
        title: copy(`Xóa nháp ${no}?`, `Delete draft ${no}?`),
        content: copy(
          "Chứng từ nháp sẽ bị xóa hẳn, không khôi phục được.",
          "The draft will be deleted permanently.",
        ),
        confirmText: labels.delete,
        tone: "danger",
      });
      if (ok)
        await call(
          () => deleteSalesInvoice(row.id, row.version),
          copy(`Đã xóa nháp ${no}.`, `Deleted draft ${no}.`),
        );
      return;
    }
    if (action === "resolve_diff") {
      const ok = await confirm({
        title: copy(
          `Đã sửa số lượng của ${no} trên MISA?`,
          `Quantity of ${no} corrected in MISA?`,
        ),
        content: copy(
          "MISA đã sinh chứng từ trước khi kho xuất, nên WMS không tự sửa được. Kế toán sửa số lượng trên MISA theo số thực xuất rồi bấm xác nhận.",
          "MISA created the voucher before the warehouse issued the goods, so WMS cannot change it. Correct the quantity in MISA to the issued quantity, then confirm.",
        ),
        confirmText: labels.resolve_diff,
      });
      if (ok)
        await call(
          () => resolveSalesDifference(row.id),
          copy("Đã ghi nhận xử lý lệch.", "Mismatch marked as resolved."),
        );
      return;
    }
    await call(
      () => resendSalesInvoice(row.id),
      copy(
        `MISA đã nhận đề nghị ${no}.`,
        `MISA accepted the request for ${no}.`,
      ),
    );
  };

  const dialogs = (
    <>
      {confirmDialog}
      <UiDialog
        open={cancelling !== null}
        contentReady
        onClose={() => (busy ? undefined : setCancelling(null))}
        title={copy(
          `Hủy chứng từ ${cancelling?.invoice_no ?? ""}?`,
          `Cancel ${cancelling?.invoice_no ?? ""}?`,
        )}
        actions={
          <>
            <ActionButton
              kind="cancel"
              disabled={busy}
              onClick={() => setCancelling(null)}
            >
              {copy("Không hủy", "Keep it")}
            </ActionButton>
            <ActionButton
              kind="delete"
              loading={busy}
              disabled={!reason.trim()}
              onClick={() =>
                cancelling &&
                void call(
                  () =>
                    cancelSalesInvoice(
                      cancelling.id,
                      cancelling.version,
                      reason.trim(),
                    ),
                  copy(
                    `Đã hủy ${cancelling.invoice_no}.`,
                    `Cancelled ${cancelling.invoice_no}.`,
                  ),
                ).then((ok) => ok && setCancelling(null))
              }
            >
              {labels.cancel}
            </ActionButton>
          </>
        }
      >
        <Stack spacing={2}>
          <span>
            {copy(
              "WMS xóa đề nghị trên MISA trước, rồi hủy chứng từ và phiếu xuất của kho. Số chứng từ đã hủy không dùng lại.",
              "WMS removes the request in MISA first, then cancels the voucher and its warehouse issue. Cancelled numbers are not reused.",
            )}
          </span>
          <UiFormField
            label={copy("Lý do hủy", "Reason")}
            htmlFor="sales-cancel-reason"
            required
          >
            <UiTextField
              id="sales-cancel-reason"
              multiline
              minRows={2}
              fullWidth
              value={reason}
              error={Boolean(error)}
              helperText={error || undefined}
              onChange={(event) => setReason(event.target.value)}
              slotProps={{ htmlInput: { maxLength: 500 } }}
            />
          </UiFormField>
        </Stack>
      </UiDialog>
    </>
  );
  return { run, busy, dialogs, confirm };
}
