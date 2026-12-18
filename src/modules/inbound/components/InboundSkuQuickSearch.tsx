import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Box, Stack, UiDialog, UiTextField } from "@/shared/ui";
import { ActionButton } from "@/shared/components/actions";
import {
  lookupInboundSkus,
  type InboundSkuOption,
} from "@/modules/inbound/services/inboundSkuLookupService";

import "./inbound-lines-editor.css";

const PAGE_SIZES = [5, 20, 50];
const money = new Intl.NumberFormat("vi-VN");

export interface InboundSkuQuickSearchProps {
  open: boolean;
  initialKeyword: string;
  warehouseId: string;
  /** Mã đã có trên phiếu — vẫn chọn được (thêm thành dòng mới), chỉ gắn nhãn. */
  existingIds: ReadonlySet<string>;
  onClose: () => void;
  onPick: (skus: InboundSkuOption[]) => void;
}

/**
 * Hộp "Tìm nhanh vật tư, hàng hóa" (F3) — mockup luong_nhap_kho_misa.html:
 * chọn nhiều mã một lần; mã đầu điền vào dòng đang đứng (nếu trống), các mã sau thêm dòng mới.
 */
export function InboundSkuQuickSearch({
  open,
  initialKeyword,
  warehouseId,
  existingIds,
  onClose,
  onPick,
}: InboundSkuQuickSearchProps) {
  const [keyword, setKeyword] = useState(initialKeyword);
  const [debounced, setDebounced] = useState(initialKeyword.trim());
  const [inStock, setInStock] = useState(false);
  const [selected, setSelected] = useState<Map<string, InboundSkuOption>>(
    () => new Map(),
  );
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(20);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(keyword.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  const query = useQuery({
    queryKey: ["inbound", "sku-quick-search", debounced, warehouseId, inStock],
    queryFn: ({ signal }) =>
      lookupInboundSkus(
        { keyword: debounced, warehouseId, inStock, limit: 200 },
        signal,
      ),
    enabled: open,
    staleTime: 30_000,
    placeholderData: (previous) => previous,
  });
  const rows = useMemo(() => query.data ?? [], [query.data]);
  const pages = Math.max(1, Math.ceil(rows.length / perPage));
  const safePage = Math.min(page, pages);
  const view = rows.slice((safePage - 1) * perPage, safePage * perPage);
  const allOnPage = view.length > 0 && view.every((row) => selected.has(row.skuId));

  const toggle = (row: InboundSkuOption) =>
    setSelected((current) => {
      const next = new Map(current);
      if (next.has(row.skuId)) next.delete(row.skuId);
      else next.set(row.skuId, row);
      return next;
    });

  const togglePage = (on: boolean) =>
    setSelected((current) => {
      const next = new Map(current);
      for (const row of view) {
        if (on) next.set(row.skuId, row);
        else next.delete(row.skuId);
      }
      return next;
    });

  return (
    <UiDialog
      open={open}
      onClose={onClose}
      maxWidth="lg"
      fullWidth
      title="Tìm nhanh vật tư, hàng hóa"
      actions={
        <>
          <Box sx={{ mr: "auto", typography: "body2", color: "text.secondary" }}>
            Mã đã có trên phiếu vẫn chọn được — sẽ thêm thành dòng mới.
          </Box>
          <ActionButton kind="back" onClick={onClose}>
            Hủy
          </ActionButton>
          <ActionButton
            kind="confirm"
            disabled={selected.size === 0}
            onClick={() => onPick([...selected.values()])}
          >
            {selected.size ? `Đồng ý (${selected.size})` : "Đồng ý"}
          </ActionButton>
        </>
      }
    >
      <Stack spacing={1.5}>
        <Stack direction="row" sx={{ alignItems: "center", gap: 2, flexWrap: "wrap" }}>
          <UiTextField
            autoFocus
            placeholder="Tìm kiếm theo mã, tên hàng"
            aria-label="Tìm kiếm theo mã, tên hàng"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            sx={{ width: 340 }}
          />
          <Box component="label" sx={{ ml: "auto", display: "inline-flex", gap: 1, alignItems: "center", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={inStock}
              onChange={(event) => {
                setInStock(event.target.checked);
                setPage(1);
              }}
            />
            Chỉ hiển thị hàng hóa còn tồn
          </Box>
        </Stack>
        <div className="hn-inbound-lines__scroll hn-inbound-qs__body">
          <table className="hn-inbound-lines__table">
            <thead>
              <tr>
                <th style={{ width: 40 }}>
                  <input
                    type="checkbox"
                    aria-label="Chọn cả trang"
                    checked={allOnPage}
                    onChange={(event) => togglePage(event.target.checked)}
                  />
                </th>
                <th>Mã hàng</th>
                <th>Tên hàng</th>
                <th className="num">{warehouseId ? "Số lượng tồn" : "Tồn (mọi kho)"}</th>
                <th>ĐVT</th>
              </tr>
            </thead>
            <tbody>
              {view.map((row) => {
                const checked = selected.has(row.skuId);
                return (
                  <tr
                    key={row.skuId}
                    className={checked ? "is-selected" : undefined}
                    onClick={() => toggle(row)}
                    style={{ cursor: "pointer" }}
                  >
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Chọn ${row.skuCode}`}
                        checked={checked}
                        onClick={(event) => event.stopPropagation()}
                        onChange={() => toggle(row)}
                      />
                    </td>
                    <td>
                      <b>{row.skuCode}</b>
                      {existingIds.has(row.skuId) ? (
                        <span className="hn-inbound-qs__pill">đã có trên phiếu</span>
                      ) : null}
                    </td>
                    <td>{row.skuName}</td>
                    <td className="num">{money.format(row.stockQty)}</td>
                    <td>{row.unit}</td>
                  </tr>
                );
              })}
              {view.length === 0 ? (
                <tr>
                  <td colSpan={5} className="hn-inbound-lines__empty">
                    {query.isFetching
                      ? "Đang tìm…"
                      : query.isError
                        ? "Không tải được danh sách mã hàng."
                        : "Không có vật tư, hàng hóa phù hợp."}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <Stack direction="row" sx={{ alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
          <span>
            Tổng số: <b>{rows.length}</b>
            {rows.length >= 200 ? " (gõ thêm từ khóa để thu hẹp)" : ""}
            {selected.size ? (
              <>
                {" "}
                · Đã chọn <b>{selected.size}</b>
              </>
            ) : null}
          </span>
          <Box component="label" sx={{ ml: "auto", display: "inline-flex", gap: 1, alignItems: "center" }}>
            Số dòng/trang
            <select
              className="hn-inbound-lines__select"
              style={{ minWidth: 80 }}
              value={perPage}
              onChange={(event) => {
                setPerPage(Number(event.target.value));
                setPage(1);
              }}
            >
              {PAGE_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </Box>
          <ActionButton
            kind="back"
            appearance="tonal"
            disabled={safePage <= 1}
            onClick={() => setPage(safePage - 1)}
          >
            Trang trước
          </ActionButton>
          <b>
            {safePage}/{pages}
          </b>
          <ActionButton
            kind="next"
            appearance="tonal"
            disabled={safePage >= pages}
            onClick={() => setPage(safePage + 1)}
          >
            Trang sau
          </ActionButton>
        </Stack>
      </Stack>
    </UiDialog>
  );
}
