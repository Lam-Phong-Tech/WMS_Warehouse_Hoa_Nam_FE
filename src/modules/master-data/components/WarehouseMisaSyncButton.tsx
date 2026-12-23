import { toast } from "sonner";
import {
  useSyncWarehouseMisa,
  useWarehouseMisa,
} from "@/modules/master-data/hooks/use-warehouse-misa";
import { getApiErrorMessage } from "@/shared/api/api-error";
import { ActionButton } from "@/shared/components/actions";
import { useT } from "@/shared/i18n/useT";
import { UiIcon } from "@/shared/ui";

/** Lấy danh mục kho từ MISA (chỉ đọc). Ẩn khi người dùng không có kết nối nào để đồng bộ. */
export function WarehouseMisaSyncButton() {
  const t = useT();
  const status = useWarehouseMisa();
  const sync = useSyncWarehouseMisa();
  if (!status.data?.connections.some((connection) => connection.can_edit))
    return null;

  const run = async () => {
    try {
      const { results } = await sync.mutateAsync();
      const failed = results.filter((row) => row.error);
      failed.forEach((row) =>
        toast.error(
          t("masterData.warehouse.misaSyncFailed", {
            name: row.name,
            message: row.error?.message ?? "",
          }),
        ),
      );
      if (failed.length < results.length) {
        toast.success(
          t("masterData.warehouse.misaSynced", {
            count: results.reduce(
              (total, row) => total + (row.unlinked_stocks ?? 0),
              0,
            ),
          }),
        );
      }
    } catch (error) {
      toast.error(
        getApiErrorMessage(error, t("masterData.warehouse.misaSyncError")),
      );
    }
  };

  return (
    <ActionButton
      kind="refresh"
      icon={<UiIcon name="refresh" />}
      className="hn-warehouse-misa-sync"
      data-testid="warehouse-misa-sync"
      disabled={sync.isPending}
      onClick={() => void run()}
    >
      {t(
        sync.isPending
          ? "masterData.warehouse.misaSyncing"
          : "masterData.warehouse.misaSync",
      )}
    </ActionButton>
  );
}
