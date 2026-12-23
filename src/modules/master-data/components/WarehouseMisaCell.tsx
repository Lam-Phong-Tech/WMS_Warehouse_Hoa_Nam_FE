import { toast } from "sonner";
import {
  useLinkWarehouseMisa,
  usePushWarehouseMisa,
  useWarehouseMisa,
} from "@/modules/master-data/hooks/use-warehouse-misa";
import { getApiErrorMessage } from "@/shared/api/api-error";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { useT } from "@/shared/i18n/useT";
import { UiSelect, useUiConfirm, type UiSelectChoice } from "@/shared/ui";
import type { WarehouseRecord } from "./warehouse-form";

/** Giá trị lựa chọn: `link|HN|KHO-HN` (kho có sẵn) hoặc `push|HN` (tạo mới trên MISA). */
const linkValue = (connection: string, code: string) =>
  `link|${connection}|${code}`;
const pushValue = (connection: string) => `push|${connection}`;

/** Ô chọn kho MISA của một dòng: đổi là lưu ngay. */
export function WarehouseMisaCell({
  row,
  canManage,
}: {
  row: WarehouseRecord;
  canManage: boolean;
}) {
  const t = useT();
  const status = useWarehouseMisa();
  const link = useLinkWarehouseMisa();
  const push = usePushWarehouseMisa();
  const { confirm, confirmDialog } = useUiConfirm();

  if (!status.data) return EMPTY_TEXT;
  const { connections, links, write_enabled: writeEnabled } = status.data;
  const current = links.find(
    (item) => item.warehouse_id.toLowerCase() === row.id.toLowerCase(),
  );
  if (connections.length === 0 && !current)
    return t("masterData.warehouse.misaNotConfigured");

  const nameOf = (key: string) =>
    connections.find((connection) => connection.key === key)?.name ?? key;
  const stockLabel = (
    key: string,
    code: string | null,
    name?: string | null,
  ) => {
    const stock = name ? `${code} · ${name}` : (code ?? "");
    // Một kết nối thì khỏi lặp tên MISA ở mọi dòng.
    return connections.length > 1 ? `${nameOf(key)}: ${stock}` : stock;
  };

  const editable = connections.filter((connection) => connection.can_edit);
  const locked =
    !canManage ||
    editable.length === 0 ||
    Boolean(current && !editable.some(({ key }) => key === current.connection));
  const value = current
    ? linkValue(current.connection, current.stock_code ?? "")
    : "";
  const options: UiSelectChoice[] = [
    { value: "", label: t("masterData.warehouse.misaNone") },
    ...editable.flatMap((connection) =>
      connection.stocks.map((stock) => ({
        value: linkValue(connection.key, stock.code),
        label: stockLabel(connection.key, stock.code, stock.name),
      })),
    ),
  ];
  // Kho đang chờ tạo, lỗi hoặc đã mất trên MISA không nằm trong danh mục.
  if (current && !options.some((option) => option.value === value)) {
    options.push({
      value,
      label: stockLabel(
        current.connection,
        current.stock_code,
        current.stock_name,
      ),
    });
  }
  if (
    writeEnabled &&
    current?.state !== "LINKED" &&
    current?.state !== "PENDING"
  ) {
    editable.forEach((connection) =>
      options.push({
        value: pushValue(connection.key),
        label: t("masterData.warehouse.misaPushOption", {
          name: connection.name,
        }),
      }),
    );
  }

  const run = async (work: () => Promise<string>) => {
    try {
      toast.success(await work());
    } catch (error) {
      toast.error(
        getApiErrorMessage(error, t("masterData.warehouse.misaSaveError")),
      );
    }
  };
  const create = async (connection: string) => {
    const accepted = await confirm({
      title: t("masterData.warehouse.misaPushTitle", {
        code: row.code,
        name: nameOf(connection),
      }),
      content: t("masterData.warehouse.misaPushBody"),
      confirmText: t("masterData.warehouse.misaPushOk"),
    });
    if (!accepted) return;
    await run(async () => {
      const result = await push.mutateAsync({ id: row.id, connection });
      return t(
        result.state === "LINKED"
          ? "masterData.warehouse.misaAlready"
          : "masterData.warehouse.misaPushed",
      );
    });
  };
  const change = async (next: string) => {
    if (next === value) return;
    const [action, connection, ...code] = next.split("|");
    if (action === "push") return create(connection);
    if (
      !next &&
      !(await confirm({
        title: t("masterData.warehouse.misaUnlinkTitle", { code: row.code }),
        content: t("masterData.warehouse.misaUnlinkBody"),
        confirmText: t("masterData.warehouse.misaUnlinkOk"),
        tone: "danger",
      }))
    )
      return;
    await run(async () => {
      await link.mutateAsync({
        id: row.id,
        connection: next ? connection : null,
        stockCode: next ? code.join("|") : null,
      });
      return t(
        next
          ? "masterData.warehouse.misaLinked"
          : "masterData.warehouse.misaUnlinked",
      );
    });
  };

  const busy = link.isPending || push.isPending;
  const failed = current?.state === "FAILED" || current?.state === "MISSING";
  const note =
    current?.state === "PENDING"
      ? t("masterData.warehouse.misaPending")
      : current?.state === "MISSING"
        ? t("masterData.warehouse.misaMissing")
        : current?.state === "FAILED"
          ? t("masterData.warehouse.misaFailed", {
              message: current.last_error ?? "",
            })
          : "";

  return (
    // Bấm ô chọn, menu và hộp xác nhận (portal vẫn nổi bọt theo React) không được mở dòng.
    <div
      className="hn-warehouse-misa"
      onClick={(event) => event.stopPropagation()}
    >
      {locked ? (
        <span>
          {current
            ? stockLabel(
                current.connection,
                current.stock_code,
                current.stock_name,
              )
            : t("masterData.warehouse.misaNone")}
        </span>
      ) : (
        <UiSelect
          id={`warehouse-misa-${row.id}`}
          fullWidth
          displayEmpty
          value={value}
          aria-label={t("masterData.warehouse.misaSelectAria", {
            code: row.code,
          })}
          menuClassName="hn-inbound-menu"
          disabled={busy}
          options={options}
          onChange={(next) => void change(next)}
        />
      )}
      {note ? (
        <span
          className={`hn-warehouse-misa-note${failed ? " hn-warehouse-misa-note--error" : ""}`}
        >
          {note}
          {current?.state === "FAILED" && !locked && writeEnabled ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void create(current.connection)}
            >
              {t("masterData.warehouse.misaRetry")}
            </button>
          ) : null}
        </span>
      ) : null}
      {confirmDialog}
    </div>
  );
}
