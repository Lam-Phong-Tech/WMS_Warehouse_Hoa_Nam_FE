/**
 * Mục "Chương trình khuyến mại" trong form Sửa SKU (mockup phương án C, nhóm cuối).
 * Liệt kê chương trình có SKU trong điều kiện mua, mở hộp soạn, gắn chương trình có sẵn.
 * SKU chưa lưu thì chưa có id: chỉ hiện hướng dẫn lưu trước.
 */
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ActionButton } from "@/shared/components/actions";
import {
  UiAutocomplete,
  UiDialog,
  UiStatusBadge,
  type UiStatusTone,
} from "@/shared/ui";
import { getMutationErrorMessage } from "@/shared/api/api-error";
import {
  useAttachSkuToPromotion,
  usePromotionSearch,
  useSkuPromotions,
} from "@/modules/master-data/hooks/use-promotions";
import type {
  Promotion,
  PromotionPhase,
} from "@/modules/master-data/services/promotion.service";
import {
  PromotionComposerDialog,
  type SkuRef,
} from "./PromotionComposerDialog";
import { usePromotionCopy } from "./promotion-copy";
import "./promotion.css";

const PHASE_TONE: Record<PromotionPhase, UiStatusTone> = {
  RUNNING: "success",
  UPCOMING: "info",
  ENDED: "neutral",
  PAUSED: "warning",
};

const dmy = (value: string | null) =>
  value ? value.split("-").reverse().join("/") : "";

export function SkuPromotionsSection({
  sku: skuProp,
  canManage,
}: {
  /** null = SKU đang tạo mới, chưa có id. */
  sku: SkuRef | null;
  canManage: boolean;
}) {
  const copy = usePromotionCopy();
  // Form cha dựng lại object này mỗi lần render; giữ nguyên tham chiếu để hộp
  // soạn không bị đặt lại, mất nội dung đang nhập.
  const { id, code, name, unit, salePrice } = skuProp ?? {};
  const sku = useMemo<SkuRef | null>(
    () =>
      id && code !== undefined ? { id, code, name, unit, salePrice } : null,
    [id, code, name, unit, salePrice],
  );
  const promotions = useSkuPromotions(sku?.id ?? "", Boolean(sku));
  const [editing, setEditing] = useState<Promotion | null | undefined>(
    undefined,
  );
  const [attachOpen, setAttachOpen] = useState(false);

  const phaseLabel = (phase: PromotionPhase) =>
    ({
      RUNNING: copy("Đang chạy", "Running"),
      UPCOMING: copy("Sắp chạy", "Upcoming"),
      ENDED: copy("Đã kết thúc", "Ended"),
      PAUSED: copy("Tạm dừng", "Paused"),
    })[phase];
  const period = (p: Promotion) => {
    if (p.period_type === "NONE") return copy("Không giới hạn", "No limit");
    const range = `${dmy(p.starts_on)} – ${p.ends_on ? dmy(p.ends_on) : copy("không hạn", "open")}`;
    return p.repeat
      ? `${range} · ${p.period_type === "QUARTER" ? copy("lặp hằng quý", "every quarter") : copy("lặp hằng tháng", "every month")}`
      : range;
  };
  const rows = promotions.data ?? [];
  const running = rows.filter((p) => p.phase === "RUNNING").length;

  if (!sku) {
    return (
      <p className="promo-muted">
        {copy(
          "Lưu SKU trước, sau đó gắn hoặc thêm chương trình khuyến mại.",
          "Save the SKU first, then add or attach promotions.",
        )}
      </p>
    );
  }

  return (
    <div className="promo-section" data-testid="sku-promotions-section">
      <p className="promo-muted promo-section__info">
        {copy(
          "Chỉ dùng trên WMS khi lập toa hàng, không gửi sang MISA. MISA chỉ nhận số tiền KM/CK đã gộp vào chứng từ.",
          "Used in WMS sales invoices only, not sent to MISA. MISA only receives the merged discount amounts.",
        )}
      </p>
      <p className="promo-muted">
        {copy(
          `${rows.length} chương trình · ${running} đang áp dụng`,
          `${rows.length} programs · ${running} running`,
        )}
      </p>
      {promotions.isLoading ? (
        <div className="promo-section__state">
          {copy("Đang tải…", "Loading…")}
        </div>
      ) : promotions.isError ? (
        <div className="promo-section__state" role="alert">
          {copy(
            "Không tải được chương trình khuyến mại.",
            "Could not load promotions.",
          )}{" "}
          <ActionButton kind="refresh" onClick={() => promotions.refetch()} />
        </div>
      ) : rows.length === 0 ? (
        <div className="promo-section__state">
          {copy(
            "SKU chưa có chương trình khuyến mại.",
            "No promotions for this SKU yet.",
          )}
        </div>
      ) : (
        <div className="promo-frame promo-section__frame">
          <table className="promo-grid promo-section__table">
            <thead>
              <tr>
                <th>#</th>
                <th>{copy("Chương trình", "Program")}</th>
                <th>{copy("Điều kiện → Ưu đãi", "Condition → Reward")}</th>
                <th>{copy("Thời gian", "Period")}</th>
                <th>{copy("Trạng thái", "Status")}</th>
                {canManage ? <th>{copy("Chức năng", "Actions")}</th> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((p, index) => (
                <tr key={p.id}>
                  <td>{index + 1}</td>
                  <td>
                    <b>{p.name}</b>
                    <span className="promo-section__code">{p.code}</span>
                  </td>
                  <td>{p.summary}</td>
                  <td>{period(p)}</td>
                  <td>
                    <UiStatusBadge
                      size="small"
                      tone={PHASE_TONE[p.phase]}
                      label={phaseLabel(p.phase)}
                    />
                  </td>
                  {canManage ? (
                    <td>
                      <ActionButton
                        kind="edit"
                        iconOnly
                        className="promo-edit"
                        aria-label={copy(`Sửa ${p.code}`, `Edit ${p.code}`)}
                        onClick={() => setEditing(p)}
                      />
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {canManage ? (
        <div className="promo-section__actions">
          <ActionButton
            kind="create"
            label={copy("Thêm chương trình", "Add program")}
            onClick={() => setEditing(null)}
          />
          <ActionButton
            kind="assign"
            label={copy("Gắn chương trình có sẵn", "Attach existing program")}
            onClick={() => setAttachOpen(true)}
          />
        </div>
      ) : null}
      <PromotionComposerDialog
        open={editing !== undefined}
        onClose={() => setEditing(undefined)}
        sku={sku}
        promotion={editing ?? null}
      />
      <AttachPromotionDialog
        open={attachOpen}
        onClose={() => setAttachOpen(false)}
        sku={sku}
        attachedIds={rows.map((p) => p.id)}
      />
    </div>
  );
}

function AttachPromotionDialog({
  open,
  onClose,
  sku,
  attachedIds,
}: {
  open: boolean;
  onClose: () => void;
  sku: SkuRef;
  attachedIds: string[];
}) {
  const copy = usePromotionCopy();
  const [keyword, setKeyword] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const search = usePromotionSearch(keyword.trim(), open);
  const attach = useAttachSkuToPromotion();
  const options = useMemo(
    () =>
      (search.data ?? [])
        .filter((p) => !attachedIds.includes(p.id) && p.phase !== "ENDED")
        .map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` })),
    [search.data, attachedIds],
  );
  const chosen = (search.data ?? []).find((p) => p.id === selected);
  const close = () => {
    setSelected(null);
    setError(null);
    onClose();
  };

  return (
    <UiDialog
      open={open}
      onClose={attach.isPending ? undefined : close}
      title={copy("Gắn chương trình có sẵn", "Attach existing program")}
      actions={
        <>
          <ActionButton
            kind="cancel"
            onClick={close}
            disabled={attach.isPending}
          />
          <ActionButton
            kind="assign"
            label={copy("Gắn vào SKU", "Attach to SKU")}
            disabled={!selected}
            loading={attach.isPending}
            onClick={() =>
              selected &&
              attach.mutate(
                { id: selected, skuId: sku.id },
                {
                  onSuccess: (saved) => {
                    toast.success(
                      copy(
                        `Đã gắn ${sku.code} vào ${saved.code}.`,
                        `Attached ${sku.code} to ${saved.code}.`,
                      ),
                    );
                    close();
                  },
                  onError: (failure) =>
                    setError(getMutationErrorMessage(failure)),
                },
              )
            }
          />
        </>
      }
    >
      <p className="promo-muted">
        {copy(
          `${sku.code} được thêm vào nhóm sản phẩm chính của chương trình (cùng điều kiện số lượng).`,
          `${sku.code} joins the program's main products (same quantity rule).`,
        )}
      </p>
      <UiAutocomplete
        aria-label={copy("Chương trình khuyến mại", "Promotion")}
        placeholder={copy(
          "Tìm theo mã hoặc tên chương trình",
          "Search by code or name",
        )}
        options={options}
        value={selected}
        loading={search.isFetching}
        filterMode="server"
        onInputChange={setKeyword}
        onChange={(value) => setSelected(value == null ? null : String(value))}
      />
      {chosen ? (
        <p className="promo-summary" style={{ marginTop: 12 }}>
          {chosen.summary}
        </p>
      ) : null}
      {error ? (
        <p className="promo-error" role="alert">
          {error}
        </p>
      ) : null}
    </UiDialog>
  );
}
