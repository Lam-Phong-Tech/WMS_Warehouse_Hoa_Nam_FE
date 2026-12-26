import { useState } from "react";
import { toast } from "sonner";
import { ActionButton } from "@/shared/components/actions";
import { useHasPermission } from "@/shared/components/permission";
import {
  WMS_ACTION_PERMISSIONS,
  WMS_PERMISSION_CATALOG,
} from "@/shared/constants/wms-permissions";
import {
  Stack,
  UiDialog,
  UiFormField,
  UiTextField,
  useUiConfirm,
} from "@/shared/ui";
import { getMutationErrorMessage } from "@/shared/api/api-error";
import { usePromotionCopy } from "@/modules/master-data/components/promotion-copy";
import type { SalesAction } from "@/modules/sales/services/sales-invoice.service";
import type { SalesServerAction } from "@/modules/sales/components/useSalesActions";
import {
  cancelOutwardVoucher,
  deleteOutwardVoucher,
  resendOutwardVoucher,
  resolveOutwardDifference,
} from "@/modules/outbound/services/outward-voucher.service";

type Target = { id: string; issue_no: string; version: number };

export function useOutwardActionLabels(): Record<SalesServerAction, string> {
  const copy = usePromotionCopy();
  return {
    delete: copy("Xóa nháp", "Delete draft"),
    resend: copy("Gửi lại MISA", "Resend to MISA"),
    resolve_diff: copy("Đã xử lý lệch", "Mismatch resolved"),
    cancel: copy("Hủy phiếu xuất", "Cancel issue slip"),
  };
}

/** Quyền lập phiếu xuất kho (trùng quyền của API outward-vouchers). */
export function useCanIssue() {
  const can = useHasPermission();
  return WMS_ACTION_PERMISSIONS.OUTBOUND_REQUEST_MANUAL_CREATE.some((code) =>
    can(code),
  );
}

/** Việc máy chủ cho làm với phiếu, lọc theo quyền của người đang xem. */
export function useAllowedOutwardActions() {
  const can = useHasPermission();
  const canIssue = useCanIssue();
  return (actions: SalesAction[]) =>
    actions.filter((action) =>
      action === "print"
        ? true
        : action === "cancel"
          ? can(WMS_PERMISSION_CATALOG.OUTBOUND_CANCEL)
          : canIssue,
    );
}

/** Xóa nháp, gửi lại MISA, xử lý lệch và hủy phiếu xuất kho lập riêng. */
export function useOutwardActions(onDone: () => void) {
  const copy = usePromotionCopy();
  const labels = useOutwardActionLabels();
  const { confirm, confirmDialog } = useUiConfirm();
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState<Target | null>(null);
  const [reason, setReason] = useState("");

  const call = async (job: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await job();
      setCancelling(null);
      toast.success(done);
      onDone();
    } catch (failure) {
      toast.error(getMutationErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  };

  const run = async (action: SalesServerAction, row: Target) => {
    const no = row.issue_no;
    if (action === "cancel") {
      setReason("");
      setCancelling(row);
    } else if (action === "delete") {
      const ok = await confirm({
        title: copy(`Xóa nháp ${no}?`, `Delete draft ${no}?`),
        content: copy(
          "Phiếu nháp sẽ bị xóa hẳn, không khôi phục được.",
          "The draft will be deleted permanently.",
        ),
        confirmText: labels.delete,
        tone: "danger",
      });
      if (ok)
        await call(
          () => deleteOutwardVoucher(row.id, row.version),
          copy(`Đã xóa nháp ${no}.`, `Deleted draft ${no}.`),
        );
    } else if (action === "resolve_diff") {
      const ok = await confirm({
        title: copy(
          `Đã sửa số lượng của ${no} trên MISA?`,
          `Quantity of ${no} corrected in MISA?`,
        ),
        content: copy(
          "MISA đã sinh chứng từ trước khi kho xuất, nên WMS không tự sửa được. Sửa số lượng trên MISA theo số thực xuất rồi bấm xác nhận.",
          "MISA created the voucher before the goods were issued, so WMS cannot change it. Correct the quantity in MISA to the issued quantity, then confirm.",
        ),
        confirmText: labels.resolve_diff,
      });
      if (ok)
        await call(
          () => resolveOutwardDifference(row.id),
          copy("Đã ghi nhận xử lý lệch.", "Mismatch marked as resolved."),
        );
    } else
      await call(
        () => resendOutwardVoucher(row.id),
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
          `Hủy phiếu xuất ${cancelling?.issue_no ?? ""}?`,
          `Cancel issue slip ${cancelling?.issue_no ?? ""}?`,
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
                    cancelOutwardVoucher(
                      cancelling.id,
                      cancelling.version,
                      reason.trim(),
                    ),
                  copy(
                    `Đã hủy ${cancelling.issue_no}.`,
                    `Cancelled ${cancelling.issue_no}.`,
                  ),
                )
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
              "WMS xóa đề nghị trên MISA trước, rồi hủy phiếu của kho. Tồn kho không thay đổi, số phiếu đã hủy không dùng lại.",
              "WMS removes the request in MISA first, then cancels the warehouse slip. Stock is unchanged and cancelled numbers are not reused.",
            )}
          </span>
          <UiFormField
            label={copy("Lý do hủy", "Reason")}
            htmlFor="outward-cancel-reason"
            required
          >
            <UiTextField
              id="outward-cancel-reason"
              multiline
              minRows={2}
              fullWidth
              value={reason}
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
