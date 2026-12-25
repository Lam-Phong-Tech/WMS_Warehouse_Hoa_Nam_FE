/**
 * Phần MISA AMIS của màn Danh sách SKU (GĐ2, chiều về — xem
 * docs/MISA_AMIS_SKU_Link_Plan.md ở BE): nhãn trạng thái theo dòng, menu
 * "Nhập dữ liệu", hộp chọn VTHH "Lấy từ MISA" và gợi ý khi gõ Mã SKU.
 * Không ghi gì sang MISA.
 */
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ActionButton } from "@/shared/components/actions";
import { DownOutlined } from "@/shared/components/icons";
import {
  Menu,
  MenuItem,
  UiDialog,
  UiSelect,
  UiStatusBadge,
  UiTextField,
  type UiStatusTone,
} from "@/shared/ui";
import { useLanguageStore } from "@/shared/i18n/language.store";
import { useT } from "@/shared/i18n/useT";
import { localizedEnglish } from "@/shared/i18n/localized-english";
import { getMutationErrorMessage } from "@/shared/api/api-error";
import {
  getMisaPrefill,
  searchMisaItems,
  skuMisaDisplayState,
  syncSkusFromMisa,
  type MisaItem,
  type MisaPrefill,
  type SkuMisaLink,
  type SkuMisaState,
} from "@/modules/master-data/services/sku-misa.service";
import {
  skuMisaKeys,
  useSkuMisaStatus,
} from "@/modules/master-data/hooks/use-sku-misa";
import { isMisaPendingOverdue } from "@/modules/master-data/services/misa-pending";
import "./sku-misa.css";

type Copy = (vi: string, en: string) => string;

function useCopy(): Copy {
  const language = useLanguageStore((state) => state.language);
  return (vi, en) => (language === "vi" ? vi : localizedEnglish(en));
}

function useDebounced<T>(value: T, delay = 300): T {
  const [current, setCurrent] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setCurrent(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return current;
}

const MISA_TONE: Record<SkuMisaState | "DIFF", UiStatusTone> = {
  LINKED: "success",
  DIFF: "warning",
  PENDING: "info",
  MISSING: "error",
  FAILED: "error",
};

const DIFF_FIELD_LABEL: Record<string, [string, string]> = {
  code: ["Mã", "Code"],
  name: ["Tên", "Name"],
  unit: ["ĐVT", "Unit"],
  status: ["Trạng thái", "Status"],
};

/** Ô MISA của một dòng SKU: một nhãn cho mỗi kết nối (HN, HCM…). */
export function SkuMisaBadges({
  links,
  loading = false,
}: {
  links: SkuMisaLink[] | undefined;
  loading?: boolean;
}) {
  const copy = useCopy();
  if (loading) return <span className="hn-sku-misa-muted">…</span>;
  if (!links?.length) {
    return (
      <span className="hn-sku-misa-muted">
        {copy("Chưa liên kết", "Not linked")}
      </span>
    );
  }
  return (
    <span className="hn-sku-misa-badges">
      {links.map((link) => {
        const state = skuMisaDisplayState(link);
        const overdue = isMisaPendingOverdue(link);
        const label = {
          LINKED: copy("Đã liên kết", "Linked"),
          DIFF: copy("Lệch", "Differs"),
          PENDING: overdue
            ? copy("Chờ quá lâu", "Waiting too long")
            : copy("Chờ MISA tạo", "Waiting"),
          MISSING: copy("MISA đã xoá", "Deleted on MISA"),
          FAILED: copy("Gửi lỗi", "Push failed"),
        }[state];
        const diffText = link.diff
          ? Object.entries(link.diff)
              .map(([field, value]) => {
                const [vi, en] = DIFF_FIELD_LABEL[field] ?? [field, field];
                return `${copy(vi, en)}: WMS "${value.wms ?? ""}" · MISA "${value.misa ?? ""}"`;
              })
              .join("\n")
          : "";
        const title = [
          `${link.connection} · ${link.amis_code ?? ""}`.trim(),
          link.amis_inactive
            ? copy("Ngừng theo dõi trên MISA", "Inactive on MISA")
            : "",
          link.state === "FAILED" ? (link.last_error ?? "") : "",
          overdue
            ? copy(
                "Đã quá 30 phút MISA chưa tạo. Kiểm tra trên MISA, hoặc mở SKU để gửi lại.",
                "MISA has not created it after 30 minutes. Check on MISA, or open the SKU to send it again.",
              )
            : "",
          diffText,
        ]
          .filter(Boolean)
          .join("\n");
        return (
          <UiStatusBadge
            key={link.connection}
            className="hn-sku-misa-badge"
            data-state={state}
            title={title}
            tone={overdue ? "warning" : MISA_TONE[state]}
            label={`${link.connection} · ${label}`}
          />
        );
      })}
    </span>
  );
}

function formatTime(value: string | null, copy: Copy): string {
  if (!value) return copy("chưa đồng bộ", "never synced");
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "2-digit",
      });
}

/** Nút "Nhập dữ liệu": đồng bộ từ MISA (kèm giờ gần nhất) hoặc nhập từ Excel. */
export function SkuDataMenu({
  offline = false,
  onImport,
}: {
  offline?: boolean;
  onImport: () => void;
}) {
  const t = useT();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const copy = useCopy();
  const queryClient = useQueryClient();
  const status = useSkuMisaStatus();
  const sync = useMutation({
    mutationFn: syncSkusFromMisa,
    onSuccess: (results) => {
      for (const result of results) {
        if (result.error) {
          toast.error(`MISA ${result.connection}: ${result.error.message}`);
          continue;
        }
        toast.success(
          copy(
            `Đã đồng bộ MISA ${result.connection}`,
            `MISA ${result.connection} synced`,
          ),
          {
            description: copy(
              `${result.linked ?? 0} liên kết mới, ${result.diff ?? 0} lệch, ${result.missing ?? 0} MISA đã xoá, ${result.unmatched ?? 0} VTHH chưa có SKU`,
              `${result.linked ?? 0} new links, ${result.diff ?? 0} differ, ${result.missing ?? 0} deleted on MISA, ${result.unmatched ?? 0} items without SKU`,
            ),
          },
        );
      }
      void queryClient.invalidateQueries({ queryKey: skuMisaKeys.all });
      void queryClient.invalidateQueries({ queryKey: ["mvp-master"] });
    },
    onError: (error) => toast.error(getMutationErrorMessage(error)),
  });
  const connections = status.data?.connections ?? [];
  // Chưa nối MISA thì chỉ còn một việc, không cần menu.
  if (status.isError || (status.isSuccess && connections.length === 0)) {
    return (
      <ActionButton kind="import" onClick={onImport}>
        {t("masterData.sku.importExcel")}
      </ActionButton>
    );
  }
  const summary = connections
    .map(
      (connection) =>
        `${connection.key}: ${formatTime(connection.last_success_at, copy)}${connection.last_failed ? ` (${copy("lần gần nhất lỗi", "last run failed")})` : ""}`,
    )
    .join(" · ");
  const pick = (run: () => void) => () => {
    setAnchor(null);
    run();
  };
  return (
    <>
      <ActionButton
        kind="import"
        aria-haspopup="menu"
        aria-expanded={Boolean(anchor)}
        loading={sync.isPending}
        onClick={(event) => setAnchor(event.currentTarget)}
      >
        {sync.isPending
          ? copy("Đang đồng bộ MISA", "Syncing MISA")
          : copy("Nhập dữ liệu", "Import data")}
        <DownOutlined className="hn-sku-data-menu__caret" aria-hidden="true" />
      </ActionButton>
      <Menu
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{
          paper: { className: "hn-sku-data-menu" },
          list: { "aria-label": copy("Nhập dữ liệu", "Import data") },
        }}
      >
        <MenuItem
          disabled={offline || status.isLoading}
          onClick={pick(() => sync.mutate())}
        >
          <strong>{copy("Đồng bộ từ MISA", "Sync from MISA")}</strong>
          {summary ? (
            <small>
              {copy("Gần nhất", "Last sync")} {summary}
            </small>
          ) : null}
        </MenuItem>
        <MenuItem onClick={pick(onImport)}>
          <strong>{t("masterData.sku.importExcel")}</strong>
        </MenuItem>
      </Menu>
    </>
  );
}

function money(value: number | null): string {
  return value === null || value === undefined
    ? ""
    : new Intl.NumberFormat("vi-VN").format(value);
}

/** Hộp "Lấy từ MISA": tìm VTHH chưa có SKU rồi trả về dữ liệu điền form. */
export function MisaItemPickerDialog({
  open,
  onClose,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (prefill: MisaPrefill) => void;
}) {
  const copy = useCopy();
  const status = useSkuMisaStatus(open);
  const connections = status.data?.connections ?? [];
  const [connection, setConnection] = useState("");
  const [keyword, setKeyword] = useState("");
  const [withoutSku, setWithoutSku] = useState(true);
  const activeConnection = connection || connections[0]?.key || "";
  const q = useDebounced(keyword.trim());
  const items = useQuery({
    queryKey: skuMisaKeys.items(activeConnection, q, withoutSku),
    queryFn: () =>
      searchMisaItems({
        connection: activeConnection,
        q,
        without_sku: withoutSku,
        limit: 30,
      }),
    enabled: open && Boolean(activeConnection),
    retry: false,
  });
  const prefill = useMutation({
    mutationFn: (item: MisaItem) =>
      getMisaPrefill(activeConnection, item.amis_id),
    onSuccess: (data) => {
      onPick(data);
      setKeyword("");
    },
    onError: (error) => toast.error(getMutationErrorMessage(error)),
  });
  const neverSynced =
    status.isSuccess &&
    connections.find((item) => item.key === activeConnection)
      ?.last_success_at === null;

  return (
    <UiDialog
      className="hn-sku-misa-dialog"
      open={open}
      onClose={onClose}
      maxWidth="md"
      title={copy("Lấy từ MISA — Vật tư hàng hóa", "Pick from MISA — items")}
      actions={
        <ActionButton kind="close" onClick={onClose}>
          {copy("Đóng", "Close")}
        </ActionButton>
      }
    >
      <div className="hn-sku-misa-dialog-bar">
        {connections.length > 1 ? (
          <UiSelect
            aria-label={copy("Kết nối MISA", "MISA connection")}
            value={activeConnection}
            onChange={setConnection}
            options={connections.map((item) => ({
              value: item.key,
              label: `${item.key} · ${item.name}`,
            }))}
            minWidth={150}
          />
        ) : null}
        <UiTextField
          autoFocus
          fullWidth
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          placeholder={copy("Tìm mã hoặc tên VTHH…", "Search code or name…")}
          slotProps={{
            htmlInput: { "aria-label": copy("Tìm VTHH", "Search items") },
          }}
        />
        <label className="hn-sku-misa-check">
          <input
            type="checkbox"
            checked={withoutSku}
            onChange={(event) => setWithoutSku(event.target.checked)}
          />
          {copy("Chỉ VTHH chưa có SKU", "Only items without SKU")}
        </label>
      </div>
      {status.isError ? (
        <p className="hn-sku-misa-note" role="alert">
          {getMutationErrorMessage(status.error)}
        </p>
      ) : neverSynced ? (
        <p className="hn-sku-misa-note">
          {copy(
            "Chưa đồng bộ VTHH từ MISA. Vào Vật tư hàng hóa, bấm “Nhập dữ liệu” rồi chọn “Đồng bộ từ MISA” trước.",
            "Items have not been synced from MISA yet.",
          )}
        </p>
      ) : null}
      <div className="hn-sku-misa-list" aria-busy={items.isFetching}>
        {items.isLoading ? (
          <p className="hn-sku-misa-muted">{copy("Đang tải…", "Loading…")}</p>
        ) : items.isError ? (
          <p className="hn-sku-misa-note" role="alert">
            {getMutationErrorMessage(items.error)}
          </p>
        ) : (items.data ?? []).length === 0 ? (
          <p className="hn-sku-misa-muted">
            {copy("Không có VTHH phù hợp.", "No matching items.")}
          </p>
        ) : (
          (items.data ?? []).map((item) => {
            const taken = item.sku !== null;
            return (
              <button
                key={item.amis_id}
                type="button"

                className="hn-sku-misa-item"
                disabled={taken || prefill.isPending}
                onClick={() => prefill.mutate(item)}
              >
                <span className="hn-sku-misa-item-main">
                  <b>{item.code}</b>
                  <span>{item.name}</span>
                </span>
                <span className="hn-sku-misa-item-meta">
                  {[
                    item.unit_name,
                    item.category_names,
                    money(item.sale_price1),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  {item.inactive ? (
                    <em>{copy("Ngừng theo dõi", "Inactive")}</em>
                  ) : null}
                  {taken ? (
                    <em>
                      {copy("Đã có SKU", "Has SKU")} {item.sku?.sku_code}
                    </em>
                  ) : null}
                </span>
              </button>
            );
          })
        )}
      </div>
    </UiDialog>
  );
}

/**
 * Gợi ý khi gõ Mã SKU ở form tạo mới: nếu MISA đã có VTHH cùng mã mà chưa có
 * SKU thì mời dùng luôn thông tin từ MISA (mã trùng thì liên kết được ngay).
 */
export function MisaCodeSuggestion({
  code,
  onPick,
}: {
  code: string;
  onPick: (prefill: MisaPrefill) => void;
}) {
  const copy = useCopy();
  const status = useSkuMisaStatus();
  const connection = status.data?.connections[0]?.key ?? "";
  const q = useDebounced(code.trim(), 400);
  const items = useQuery({
    queryKey: skuMisaKeys.items(connection, q, true),
    queryFn: () =>
      searchMisaItems({ connection, q, without_sku: true, limit: 5 }),
    enabled: Boolean(connection) && q.length >= 2,
    retry: false,
    staleTime: 30_000,
  });
  const prefill = useMutation({
    mutationFn: (item: MisaItem) => getMisaPrefill(connection, item.amis_id),
    onSuccess: onPick,
    onError: (error) => toast.error(getMutationErrorMessage(error)),
  });
  const key = (value: string) =>
    value.normalize("NFC").replace(/\s+/g, " ").trim().toUpperCase();
  const match = (items.data ?? []).find((item) => key(item.code) === key(q));
  if (!match) return null;
  return (
    <div className="hn-sku-misa-suggest" role="status">
      <span>
        {copy("MISA đã có VTHH", "MISA already has item")} <b>{match.code}</b>
        {match.name ? ` — ${match.name}` : ""}
      </span>
      <button
        type="button"
        disabled={prefill.isPending}
        onClick={() => prefill.mutate(match)}
      >
        {copy("Dùng thông tin từ MISA", "Use MISA details")}
      </button>
    </div>
  );
}
