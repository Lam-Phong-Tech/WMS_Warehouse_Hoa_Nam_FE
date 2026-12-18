import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { ActionButton, ActionIconButton } from "@/shared/components/actions";
import {
  lookupInboundSkus,
  type InboundSkuOption,
} from "@/modules/inbound/services/inboundSkuLookupService";
import type { InboundPriceSource } from "@/modules/inbound/types";
import {
  applySku,
  lineAmount,
  newDraftLine,
  type DraftLine,
} from "./inbound-draft-lines";
import { InboundSkuQuickSearch } from "./InboundSkuQuickSearch";
import {
  InboundLinesExcelImport,
  type ExcelImportedLine,
} from "./InboundLinesExcelImport";

import "./inbound-lines-editor.css";

const money = new Intl.NumberFormat("vi-VN");
function fmt(value: number | null | undefined): string {
  return value === null || value === undefined ? "" : money.format(value);
}

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

/** Tô đậm phần khớp với từ khóa (không phân biệt dấu). */
function Highlight({ text, keyword }: { text: string; keyword: string }) {
  const term = normalizeSearch(keyword.trim());
  if (!term) return <>{text}</>;
  const index = normalizeSearch(text).indexOf(term);
  if (index < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, index)}
      <mark>{text.slice(index, index + term.length)}</mark>
      {text.slice(index + term.length)}
    </>
  );
}

interface SkuCellProps {
  line: DraftLine;
  warehouseId: string;
  disabled: boolean;
  locked: boolean;
  invalid: boolean;
  autoFocus: boolean;
  onPick: (sku: InboundSkuOption) => void;
  onText: (text: string) => void;
  onLeave: () => void;
  /** F3: mở hộp Tìm nhanh với chữ đang gõ. */
  onQuickSearch: (keyword: string) => void;
}

/** Ô Mã hàng: gõ mã/tên để lọc, ↑↓ Enter chọn, Esc đóng, F4 mở danh sách. */
function SkuCell({
  line,
  warehouseId,
  disabled,
  locked,
  invalid,
  autoFocus,
  onPick,
  onText,
  onLeave,
  onQuickSearch,
}: SkuCellProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [debounced, setDebounced] = useState("");
  const [active, setActive] = useState(0);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [rect, setRect] = useState<DOMRect | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(keyword.trim()), 200);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  const query = useQuery({
    queryKey: ["inbound", "sku-lookup", debounced, warehouseId, inStockOnly],
    queryFn: ({ signal }) =>
      lookupInboundSkus(
        { keyword: debounced, warehouseId, inStock: inStockOnly },
        signal,
      ),
    enabled: open,
    staleTime: 30_000,
    placeholderData: (previous) => previous,
  });
  const options = query.data ?? [];

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  useLayoutEffect(() => {
    if (!open) return;
    const place = () =>
      setRect(inputRef.current?.getBoundingClientRect() ?? null);
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  const display = line.productId ? line.skuCode : line.skuText;

  const openList = (text: string) => {
    if (disabled || locked) return;
    setKeyword(text);
    setDebounced(text.trim());
    setActive(0);
    setOpen(true);
  };

  const pick = (sku: InboundSkuOption) => {
    onPick(sku);
    setOpen(false);
    // Chọn xong nhảy sang ô số lượng cùng dòng, như MISA.
    window.requestAnimationFrame(() => {
      const row = inputRef.current?.closest("tr");
      row
        ?.querySelector<HTMLInputElement>("input[data-cell='qty']")
        ?.select();
    });
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "F3") {
      event.preventDefault();
      setOpen(false);
      onQuickSearch(line.productId ? "" : line.skuText);
      return;
    }
    if (event.key === "F4") {
      event.preventDefault();
      if (open) setOpen(false);
      else openList(line.productId ? "" : line.skuText);
      return;
    }
    if (!open) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        openList(line.productId ? "" : line.skuText);
      }
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((current) => Math.min(current + 1, options.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((current) => Math.max(current - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const option = options[active];
      if (option) pick(option);
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    }
  };

  const popup =
    open && rect
      ? createPortal(
          <div
            className="hn-inbound-lines__popup"
            role="listbox"
            aria-label="Danh sách mã hàng"
            style={{
              // Đủ chỗ thì mở xuống dưới ô; sát đáy màn hình thì bật lên trên,
              // không đè lên chính ô đang gõ.
              ...(window.innerHeight - rect.bottom < 320 &&
              rect.top > window.innerHeight - rect.bottom
                ? { bottom: window.innerHeight - rect.top + 4 }
                : { top: rect.bottom + 4 }),
              left: Math.max(8, Math.min(rect.left, window.innerWidth - 568)),
            }}
            onMouseDown={(event) => event.preventDefault()}
          >
            <div className="hn-inbound-lines__popup-list">
            <table>
              <thead>
                <tr>
                  <th>Mã hàng</th>
                  <th>Tên hàng</th>
                  <th className="num">
                    {warehouseId ? "Số lượng tồn" : "Tồn (mọi kho)"}
                  </th>
                </tr>
              </thead>
              <tbody>
                {options.map((option, index) => (
                  <tr
                    key={option.skuId}
                    role="option"
                    aria-selected={index === active}
                    className={index === active ? "is-active" : undefined}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => pick(option)}
                  >
                    <td>
                      <b>
                        <Highlight text={option.skuCode} keyword={debounced} />
                      </b>
                    </td>
                    <td>
                      <Highlight text={option.skuName} keyword={debounced} />
                    </td>
                    <td className="num">{fmt(option.stockQty)}</td>
                  </tr>
                ))}
                {options.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="hn-inbound-lines__popup-empty">
                      {query.isFetching
                        ? "Đang tìm…"
                        : query.isError
                          ? "Không tải được danh sách mã hàng."
                          : "Không có mã hàng phù hợp."}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
            </div>
            <div className="hn-inbound-lines__popup-foot">
              <label>
                <input
                  type="checkbox"
                  checked={inStockOnly}
                  onChange={(event) => {
                    setInStockOnly(event.target.checked);
                    setActive(0);
                  }}
                />
                Chỉ hiển thị hàng hóa còn tồn
              </label>
              <span>↑↓ chọn · Enter lấy · Esc đóng</span>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <div
      className={`hn-inbound-lines__sku${invalid ? " is-invalid" : ""}`}
      title={locked ? "Dòng đã quét: không đổi được mã hàng" : undefined}
    >
      <input
        ref={inputRef}
        value={display}
        placeholder="Gõ mã / tên…"
        autoComplete="off"
        aria-label="Mã hàng"
        aria-invalid={invalid}
        aria-expanded={open}
        disabled={disabled || locked}
        onFocus={() => openList(line.productId ? "" : line.skuText)}
        onChange={(event) => {
          onText(event.target.value);
          openList(event.target.value);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => {
          setOpen(false);
          onLeave();
        }}
      />
      <button
        type="button"
        tabIndex={-1}
        aria-label="Mở danh sách mã hàng (F4)"
        disabled={disabled || locked}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          if (open) setOpen(false);
          else {
            inputRef.current?.focus();
            openList("");
          }
        }}
      />
      {popup}
    </div>
  );
}

export interface InboundLinesEditorProps {
  lines: DraftLine[];
  onChange: (lines: DraftLine[]) => void;
  warehouseId: string;
  priceVisible: boolean;
  disabled: boolean;
  errors: Record<string, string>;
}

/**
 * Bảng dòng hàng của phiếu nhập — theo mockup Hoa_Nam_UIUX_V2/nhap_kho/
 * luong_nhap_kho_misa.html: cột # và Mã hàng cố định bên trái, nút xóa cố định bên
 * phải, phần giữa cuộn ngang; nhân viên kho không thấy cột giá.
 */
export function InboundLinesEditor({
  lines,
  onChange,
  warehouseId,
  priceVisible,
  disabled,
  errors,
}: InboundLinesEditorProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [shade, setShade] = useState({ left: false, right: false });
  /** Hộp Tìm nhanh (F3): dòng đang đứng (null = mở từ nút) và từ khóa ban đầu. */
  const [quick, setQuick] = useState<{ lineKey: string | null; keyword: string } | null>(
    null,
  );
  const [excelOpen, setExcelOpen] = useState(false);

  const updateShade = () => {
    const el = scrollRef.current;
    if (!el) return;
    setShade({
      left: el.scrollLeft > 1,
      right: el.scrollLeft + el.clientWidth < el.scrollWidth - 1,
    });
  };
  useLayoutEffect(updateShade, [lines.length, priceVisible]);
  useEffect(() => {
    window.addEventListener("resize", updateShade);
    return () => window.removeEventListener("resize", updateShade);
  }, []);

  const patch = (key: string, next: Partial<DraftLine>) =>
    onChange(lines.map((line) => (line.key === key ? { ...line, ...next } : line)));

  const addLine = () => {
    const line = newDraftLine();
    onChange([...lines, line]);
    setFocusKey(line.key);
  };

  /**
   * Chọn nhiều mã từ Tìm nhanh: mã đầu điền vào dòng đang đứng nếu dòng đó chưa có mã,
   * các mã còn lại chèn thành dòng mới ngay sau đó (như mockup / MISA).
   */
  const applyQuickPick = (skus: InboundSkuOption[]) => {
    const anchorIndex = quick?.lineKey
      ? lines.findIndex((line) => line.key === quick.lineKey)
      : -1;
    const anchor = anchorIndex >= 0 ? lines[anchorIndex] : undefined;
    const next = [...lines];
    let rest = skus;
    let insertAt = anchorIndex >= 0 ? anchorIndex + 1 : next.length;
    if (anchor && !anchor.productId && anchor.scanned === 0 && skus.length) {
      next[anchorIndex] = applySku(anchor, skus[0]);
      rest = skus.slice(1);
    } else if (!anchor) {
      // Mở từ nút: dùng các dòng trống ở cuối trước khi thêm dòng.
      const blank = next.findIndex((line) => !line.productId && line.scanned === 0);
      if (blank >= 0 && skus.length) {
        next[blank] = applySku(next[blank], skus[0]);
        rest = skus.slice(1);
        insertAt = blank + 1;
      }
    }
    next.splice(insertAt, 0, ...rest.map((sku) => applySku(newDraftLine(), sku)));
    onChange(next);
    setQuick(null);
  };

  const applyExcel = (imported: ExcelImportedLine[], mode: "append" | "replace") => {
    const made = imported.map(({ sku, qty, price }) => {
      const line = applySku(newDraftLine(), sku);
      return {
        ...line,
        qty: String(qty),
        ...(price !== null ? { priceSource: "MANUAL" as const, unitPrice: String(price) } : {}),
      };
    });
    const kept =
      mode === "replace" ? [] : lines.filter((line) => line.productId || line.scanned > 0);
    onChange([...kept, ...made]);
    setExcelOpen(false);
  };

  const totalQty = lines.reduce((sum, line) => sum + (Number(line.qty) || 0), 0);
  const amounts = lines.map(lineAmount);
  const totalAmount = amounts.reduce<number>((sum, value) => sum + (value ?? 0), 0);
  const missingPrice = lines.filter(
    (line, index) => line.productId && amounts[index] === null,
  ).length;
  const columnCount = 6 + (priceVisible ? 3 : 0);

  return (
    <section className="hn-inbound-lines" aria-label="Danh sách hàng">
      <div
        ref={scrollRef}
        className={`hn-inbound-lines__scroll${shade.left ? " sl" : ""}${shade.right ? " sr" : ""}`}
        onScroll={updateShade}
      >
        <table className="hn-inbound-lines__table">
          <thead>
            <tr>
              <th className="stk stk-0">#</th>
              <th className="stk stk-1">
                Mã hàng <i className="req">*</i>
              </th>
              <th>Tên hàng</th>
              <th>ĐVT</th>
              <th className="num">
                Số lượng <i className="req">*</i>
              </th>
              {priceVisible ? (
                <>
                  <th>Nguồn đơn giá</th>
                  <th className="num">Đơn giá</th>
                  <th className="num">Thành tiền</th>
                </>
              ) : null}
              <th className="stk stk-r" aria-label="Xóa dòng" />
            </tr>
          </thead>
          <tbody>
            {lines.map((line, index) => {
              const error = errors[line.key];
              const locked = line.scanned > 0;
              const amount = amounts[index];
              return (
                <tr key={line.key} className={error ? "is-error" : undefined}>
                  <td className="stk stk-0">{index + 1}</td>
                  <td className="stk stk-1">
                    <SkuCell
                      line={line}
                      warehouseId={warehouseId}
                      disabled={disabled}
                      locked={locked}
                      invalid={Boolean(error) && !line.productId}
                      autoFocus={focusKey === line.key}
                      onQuickSearch={(keyword) => setQuick({ lineKey: line.key, keyword })}
                      onPick={(sku) => {
                        onChange(
                          lines.map((current) =>
                            current.key === line.key ? applySku(current, sku) : current,
                          ),
                        );
                        setFocusKey(null);
                      }}
                      onText={(text) =>
                        patch(line.key, {
                          skuText: text,
                          productId: "",
                          skuCode: "",
                          skuName: "",
                          unit: "",
                        })
                      }
                      onLeave={() => patch(line.key, { touched: true })}
                    />
                    {error ? (
                      <div className="hn-inbound-lines__err" role="alert">
                        {error}
                      </div>
                    ) : null}
                  </td>
                  <td>
                    <div className="hn-inbound-lines__name" title={line.skuName}>
                      {line.skuName}
                    </div>
                  </td>
                  <td>{line.unit}</td>
                  <td className="num">
                    <input
                      className="hn-inbound-lines__in num"
                      data-cell="qty"
                      inputMode="numeric"
                      aria-label={`Số lượng dòng ${index + 1}`}
                      value={line.qty}
                      disabled={disabled}
                      onChange={(event) =>
                        patch(line.key, {
                          qty: event.target.value.replace(/[^\d]/g, ""),
                        })
                      }
                    />
                    {locked ? (
                      <div className="hn-inbound-lines__hint">
                        Đã quét {line.scanned}
                      </div>
                    ) : null}
                  </td>
                  {priceVisible ? (
                    line.productId ? (
                      <>
                        <td>
                          <select
                            className="hn-inbound-lines__select"
                            aria-label={`Nguồn đơn giá dòng ${index + 1}`}
                            value={line.priceSource}
                            disabled={disabled}
                            onChange={(event) => {
                              const source = event.target.value as InboundPriceSource | "";
                              patch(line.key, {
                                priceSource: source,
                                unitPrice:
                                  source === "FIXED"
                                    ? String(line.fixedPrice ?? "")
                                    : source === "LAST"
                                      ? String(line.lastPrice ?? "")
                                      : line.unitPrice,
                              });
                            }}
                          >
                            {line.priceSource === "" ? (
                              <option value="">— Chọn nguồn đơn giá —</option>
                            ) : null}
                            <option value="FIXED" disabled={line.fixedPrice === null}>
                              Giá mua cố định ·{" "}
                              {line.fixedPrice === null ? "(trống)" : fmt(line.fixedPrice)}
                            </option>
                            <option value="LAST" disabled={line.lastPrice === null}>
                              Giá mua gần nhất ·{" "}
                              {line.lastPrice === null ? "(trống)" : fmt(line.lastPrice)}
                            </option>
                            <option value="MANUAL">Nhập giá khác</option>
                          </select>
                        </td>
                        <td className="num">
                          <input
                            className="hn-inbound-lines__in num wide"
                            inputMode="decimal"
                            aria-label={`Đơn giá dòng ${index + 1}`}
                            value={
                              line.priceSource === "MANUAL"
                                ? line.unitPrice
                                : fmt(line.unitPrice === "" ? null : Number(line.unitPrice))
                            }
                            placeholder={line.priceSource === "" ? "Để trống" : undefined}
                            disabled={disabled || line.priceSource !== "MANUAL"}
                            onChange={(event) =>
                              patch(line.key, {
                                unitPrice: event.target.value.replace(/[^\d.]/g, ""),
                              })
                            }
                          />
                        </td>
                        <td className="num">{fmt(amount)}</td>
                      </>
                    ) : (
                      <>
                        <td colSpan={2} className="hn-inbound-lines__muted">
                          Chọn mã hàng để lấy giá
                        </td>
                        <td />
                      </>
                    )
                  ) : null}
                  <td className="stk stk-r">
                    <ActionIconButton
                      kind="delete"
                      label={
                        locked
                          ? "Dòng đã quét: gỡ mã đã quét trước khi xóa"
                          : `Xóa dòng ${index + 1}`
                      }
                      disabled={disabled || locked}
                      onClick={() =>
                        onChange(lines.filter((current) => current.key !== line.key))
                      }
                    />
                  </td>
                </tr>
              );
            })}
            {lines.length === 0 ? (
              <tr>
                <td colSpan={columnCount} className="hn-inbound-lines__empty">
                  Chưa có dòng hàng. Bấm <b>Thêm dòng</b> để bắt đầu.
                </td>
              </tr>
            ) : null}
          </tbody>
          <tfoot>
            <tr>
              <td className="stk stk-0" />
              <td className="stk stk-1" />
              <td colSpan={2} className="num">
                Tổng số: {lines.length} dòng
              </td>
              <td className="num">{fmt(totalQty)}</td>
              {priceVisible ? (
                <>
                  <td colSpan={2} className="num">
                    {missingPrice ? (
                      <span className="hn-inbound-lines__warn">
                        {missingPrice} dòng chưa có giá
                      </span>
                    ) : null}
                  </td>
                  <td className="num">{fmt(totalAmount)}</td>
                </>
              ) : null}
              <td className="stk stk-r" />
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="hn-inbound-lines__actions">
        <ActionButton kind="create" appearance="tonal" onClick={addLine} disabled={disabled}>
          Thêm dòng
        </ActionButton>
        <ActionButton
          kind="search"
          appearance="tonal"
          disabled={disabled}
          onClick={() => setQuick({ lineKey: null, keyword: "" })}
        >
          Tìm nhanh (F3)
        </ActionButton>
        <ActionButton
          kind="import"
          appearance="tonal"
          disabled={disabled}
          onClick={() => setExcelOpen(true)}
        >
          Nhập dòng từ Excel
        </ActionButton>
        <ActionButton
          kind="delete"
          appearance="tonal"
          disabled={disabled || lines.length === 0 || lines.some((line) => line.scanned > 0)}
          onClick={() => onChange([])}
        >
          Xóa hết dòng
        </ActionButton>
        {priceVisible ? (
          <b className="hn-inbound-lines__total">Tổng tiền hàng {fmt(totalAmount)} đ</b>
        ) : null}
      </div>
      <p className="hn-inbound-lines__help">
        {priceVisible
          ? "Ô Mã hàng: gõ mã hoặc tên để lọc, ↑↓ Enter để chọn, F4 mở danh sách, F3 tìm nhanh chọn nhiều mã. Nguồn đơn giá mặc định: giá mua cố định → nếu trống thì giá mua gần nhất. Dòng để trống giá vẫn lưu được."
          : "Ô Mã hàng: gõ mã hoặc tên để lọc, ↑↓ Enter để chọn, F4 mở danh sách, F3 tìm nhanh chọn nhiều mã. Đơn giá tự lấy theo mã hàng; kế toán xem lại sau."}
      </p>
      {quick ? (
        <InboundSkuQuickSearch
          open
          initialKeyword={quick.keyword}
          warehouseId={warehouseId}
          existingIds={new Set(lines.map((line) => line.productId).filter(Boolean))}
          onClose={() => setQuick(null)}
          onPick={applyQuickPick}
        />
      ) : null}
      {excelOpen ? (
        <InboundLinesExcelImport
          open
          warehouseId={warehouseId}
          priceVisible={priceVisible}
          canReplace={!lines.some((line) => line.scanned > 0)}
          onClose={() => setExcelOpen(false)}
          onImport={applyExcel}
        />
      ) : null}
    </section>
  );
}
