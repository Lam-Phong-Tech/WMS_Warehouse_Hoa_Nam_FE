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
  CREDIT_ACCOUNTS,
  DEBIT_ACCOUNTS,
  lineAmount,
  newDraftLine,
  newNoteLine,
  type DraftLine,
} from "./inbound-draft-lines";
import { InboundSkuQuickSearch } from "./InboundSkuQuickSearch";
import {
  InboundLinesExcelImport,
  type ExcelImportedLine,
} from "./InboundLinesExcelImport";

import { UiIcon } from "@/shared/ui";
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
      row?.querySelector<HTMLInputElement>("input[data-cell='qty']")?.select();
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
                          <Highlight
                            text={option.skuCode}
                            keyword={debounced}
                          />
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

export interface InboundWarehouseChoice {
  value: string;
  /** Mã kho ngắn hiển thị trong ô (vd KHO-TONG-HN). */
  code: string;
}

export interface InboundLinesEditorProps {
  lines: DraftLine[];
  onChange: (lines: DraftLine[]) => void;
  /** Kho của dòng mới (Kho nhận đầu phiếu, trống thì kho đầu tiên). */
  defaultWarehouseId: string;
  /** Có giá trị: mọi dòng theo kho này, cột Kho bị khóa (Kho nhận đầu phiếu / phiếu đã tạo). */
  lockedWarehouseId: string;
  warehouses: InboundWarehouseChoice[];
  priceVisible: boolean;
  /** Công tắc "Hiển thị tài khoản" (chỉ người có quyền giá). */
  showAccounts: boolean;
  disabled: boolean;
  errors: Record<string, string>;
}

function optionsWith(list: string[], current: string): string[] {
  return current && !list.includes(current) ? [current, ...list] : list;
}

/**
 * Bảng dòng hàng của phiếu nhập — theo mockup Hoa_Nam_UIUX_V2/nhap_kho/
 * luong_nhap_kho_misa.html: cột # và Mã hàng cố định bên trái, nút xóa cố định bên
 * phải, phần giữa cuộn ngang; nhân viên kho không thấy cột giá.
 */
export function InboundLinesEditor({
  lines,
  onChange,
  defaultWarehouseId,
  lockedWarehouseId,
  warehouses,
  priceVisible,
  showAccounts,
  disabled,
  errors,
}: InboundLinesEditorProps) {
  const warehouseId = lockedWarehouseId || defaultWarehouseId;
  const accounts = priceVisible && showAccounts;
  /** Bảng luôn còn ít nhất một dòng hàng trống để nhập ngay, như MISA. */
  const keepOne = (next: DraftLine[]) =>
    next.some((line) => !line.isNote)
      ? next
      : [newDraftLine(warehouseId), ...next];
  const codeOf = (id: string) =>
    warehouses.find((item) => item.value === id)?.code ?? id;
  const usedWarehouses = [
    ...new Set(
      lines
        .filter((line) => !line.isNote && line.warehouseId)
        .map((line) => line.warehouseId),
    ),
  ];
  const scrollRef = useRef<HTMLDivElement>(null);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [shade, setShade] = useState({ left: false, right: false });
  /** Hộp Tìm nhanh (F3): dòng đang đứng (null = mở từ nút) và từ khóa ban đầu. */
  const [quick, setQuick] = useState<{
    lineKey: string | null;
    keyword: string;
  } | null>(null);
  const [excelOpen, setExcelOpen] = useState(false);
  /** Phân trang như bảng Hàng tiền của MISA (mặc định 20 dòng/trang). */
  const [pageSize, setPageSize] = useState(20);
  const [page, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(lines.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageStart = (currentPage - 1) * pageSize;
  const pageOf = (key: string | null) => {
    const index = key ? lines.findIndex((line) => line.key === key) : -1;
    return index < 0 ? null : Math.floor(index / pageSize) + 1;
  };
  // Dòng vừa thêm / dòng lỗi đầu tiên nằm ở trang khác thì chuyển tới trang đó.
  const focusPage = pageOf(focusKey);
  const errorPage = pageOf(lines.find((line) => errors[line.key])?.key ?? null);
  // Điều chỉnh state ngay khi render (không dùng effect) khi trang cần tới thay đổi.
  const [jump, setJump] = useState({ focusPage, errorPage });
  if (jump.focusPage !== focusPage || jump.errorPage !== errorPage) {
    setJump({ focusPage, errorPage });
    const target = errorPage !== jump.errorPage ? errorPage : focusPage;
    if (target !== null) setPage(target);
  }

  const updateShade = () => {
    const el = scrollRef.current;
    if (!el) return;
    setShade({
      left: el.scrollLeft > 1,
      right: el.scrollLeft + el.clientWidth < el.scrollWidth - 1,
    });
  };
  useLayoutEffect(updateShade, [lines.length, priceVisible, accounts]);
  useEffect(() => {
    window.addEventListener("resize", updateShade);
    return () => window.removeEventListener("resize", updateShade);
  }, []);

  const patch = (key: string, next: Partial<DraftLine>) =>
    onChange(
      lines.map((line) => (line.key === key ? { ...line, ...next } : line)),
    );

  const addLine = () => {
    const line = newDraftLine(warehouseId);
    onChange([...lines, line]);
    setFocusKey(line.key);
  };

  /** "Thêm ghi chú" như MISA: dòng diễn giải ở cuối bảng, ô nhập nằm ở cột Tên hàng. */
  const addNote = () => {
    const note = newNoteLine();
    onChange([...lines, note]);
    setFocusKey(note.key);
  };

  /**
   * Chọn nhiều mã từ Tìm nhanh: mã đầu điền vào dòng đang đứng nếu dòng đó chưa có mã,
   * các mã còn lại chèn thành dòng mới ngay sau đó (như mockup / MISA).
   */
  const applyQuickPick = (skus: InboundSkuOption[]) => {
    const anchorIndex = quick?.lineKey
      ? lines.findIndex((line) => line.key === quick.lineKey)
      : -1;
    const anchor =
      anchorIndex >= 0 && !lines[anchorIndex].isNote
        ? lines[anchorIndex]
        : undefined;
    const next = [...lines];
    let rest = skus;
    let insertAt = anchorIndex >= 0 ? anchorIndex + 1 : next.length;
    if (anchor && !anchor.productId && anchor.scanned === 0 && skus.length) {
      next[anchorIndex] = applySku(anchor, skus[0]);
      rest = skus.slice(1);
    } else if (!anchor) {
      // Mở từ nút: dùng các dòng trống ở cuối trước khi thêm dòng.
      const blank = next.findIndex(
        (line) => !line.isNote && !line.productId && line.scanned === 0,
      );
      if (blank >= 0 && skus.length) {
        next[blank] = applySku(next[blank], skus[0]);
        rest = skus.slice(1);
        insertAt = blank + 1;
      }
    }
    const lineWarehouse = anchor?.warehouseId || warehouseId;
    next.splice(
      insertAt,
      0,
      ...rest.map((sku) => applySku(newDraftLine(lineWarehouse), sku)),
    );
    onChange(next);
    setQuick(null);
  };

  const applyExcel = (
    imported: ExcelImportedLine[],
    mode: "append" | "replace",
  ) => {
    const made = imported.map(({ sku, qty, price }) => {
      const line = applySku(newDraftLine(warehouseId), sku);
      return {
        ...line,
        qty: String(qty),
        ...(price !== null
          ? { priceSource: "MANUAL" as const, unitPrice: String(price) }
          : {}),
      };
    });
    const kept =
      mode === "replace"
        ? []
        : lines.filter(
            (line) => line.isNote || line.productId || line.scanned > 0,
          );
    onChange([...kept, ...made]);
    setExcelOpen(false);
  };

  const goods = lines.filter((line) => !line.isNote);
  const noteCount = lines.length - goods.length;
  const totalQty = goods.reduce(
    (sum, line) => sum + (Number(line.qty) || 0),
    0,
  );
  const amounts = lines.map(lineAmount);
  const totalAmount = amounts.reduce<number>(
    (sum, value) => sum + (value ?? 0),
    0,
  );
  const missingPrice = lines.filter(
    (line, index) => line.productId && amounts[index] === null,
  ).length;
  const columnCount = 7 + (accounts ? 2 : 0) + (priceVisible ? 3 : 0);
  /** Số thứ tự chỉ đếm dòng hàng; dòng ghi chú không có số (như MISA). */
  const goodsNumbers = lines.reduce<number[]>((acc, line) => {
    const previous = acc.length ? acc[acc.length - 1] : 0;
    acc.push(line.isNote ? previous : previous + 1);
    return acc;
  }, []);

  return (
    <section className="hn-inbound-lines" aria-label="Danh sách hàng">
      {usedWarehouses.length > 1 ? (
        <div className="hn-inbound-lines__multi" role="status">
          <UiIcon name="exclamation" aria-hidden="true" />
          <div>
            <b>
              Phiếu nhận vào {usedWarehouses.length} kho:{" "}
              {usedWarehouses.map(codeOf).join(", ")}
            </b>
            <div>
              Khi lưu, hệ thống tách thành {usedWarehouses.length} phiếu — mỗi
              kho một phiếu NK riêng, kho nào quét phần hàng của kho đó. Dòng
              ghi chú đi theo dòng hàng đứng ngay trước nó.
            </div>
          </div>
        </div>
      ) : null}
      <div className="hn-inbound-lines__frame">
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
                <th>Kho</th>
                {accounts ? (
                  <>
                    <th className="acc">TK Nợ</th>
                    <th className="acc">TK Có</th>
                  </>
                ) : null}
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
              {lines
                .slice(pageStart, pageStart + pageSize)
                .map((line, offset) => {
                  const index = pageStart + offset;
                  const error = errors[line.key];
                  if (line.isNote) {
                    return (
                      <tr
                        key={line.key}
                        className={`is-note${error ? " is-error" : ""}`}
                      >
                        <td className="stk stk-0" />
                        <td className="stk stk-1" />
                        <td colSpan={columnCount - 3}>
                          <input
                            className="hn-inbound-lines__in hn-inbound-lines__note"
                            aria-label="Nội dung ghi chú"
                            placeholder="Nhập ghi chú (gửi sang MISA dạng dòng diễn giải)"
                            maxLength={500}
                            autoFocus={focusKey === line.key}
                            value={line.noteText ?? ""}
                            disabled={disabled}
                            onChange={(event) =>
                              patch(line.key, { noteText: event.target.value })
                            }
                          />
                          {error ? (
                            <div className="hn-inbound-lines__err" role="alert">
                              {error}
                            </div>
                          ) : null}
                        </td>
                        <td className="stk stk-r">
                          <ActionIconButton
                            kind="delete"
                            label="Xóa dòng ghi chú"
                            disabled={disabled}
                            onClick={() =>
                              onChange(
                                keepOne(
                                  lines.filter(
                                    (current) => current.key !== line.key,
                                  ),
                                ),
                              )
                            }
                          />
                        </td>
                      </tr>
                    );
                  }
                  const goodsNo = goodsNumbers[index];
                  const locked = line.scanned > 0;
                  const amount = amounts[index];
                  return (
                    <tr
                      key={line.key}
                      className={error ? "is-error" : undefined}
                    >
                      <td className="stk stk-0">{goodsNo}</td>
                      <td className="stk stk-1">
                        <SkuCell
                          line={line}
                          warehouseId={line.warehouseId || warehouseId}
                          disabled={disabled}
                          locked={locked}
                          invalid={Boolean(error) && !line.productId}
                          autoFocus={focusKey === line.key}
                          onQuickSearch={(keyword) =>
                            setQuick({ lineKey: line.key, keyword })
                          }
                          onPick={(sku) => {
                            onChange(
                              lines.map((current) =>
                                current.key === line.key
                                  ? applySku(current, sku)
                                  : current,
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
                        <div
                          className="hn-inbound-lines__name"
                          title={line.skuName}
                        >
                          {line.skuName}
                        </div>
                      </td>
                      <td>
                        <select
                          className="hn-inbound-lines__select wh"
                          aria-label={`Kho dòng ${goodsNo}`}
                          value={lockedWarehouseId || line.warehouseId}
                          disabled={
                            disabled || Boolean(lockedWarehouseId) || locked
                          }
                          title={
                            lockedWarehouseId
                              ? "Theo Kho nhận của phiếu"
                              : undefined
                          }
                          onChange={(event) =>
                            patch(line.key, { warehouseId: event.target.value })
                          }
                        >
                          {!(lockedWarehouseId || line.warehouseId) ? (
                            <option value="">— Chọn kho —</option>
                          ) : null}
                          {warehouses.map((item) => (
                            <option key={item.value} value={item.value}>
                              {item.code}
                            </option>
                          ))}
                        </select>
                      </td>
                      {accounts ? (
                        <>
                          <td className="acc">
                            <select
                              className="hn-inbound-lines__select"
                              aria-label={`TK Nợ dòng ${goodsNo}`}
                              value={line.debitAccount}
                              disabled={disabled}
                              onChange={(event) =>
                                patch(line.key, {
                                  debitAccount: event.target.value,
                                })
                              }
                            >
                              {optionsWith(
                                DEBIT_ACCOUNTS,
                                line.debitAccount,
                              ).map((account) => (
                                <option key={account} value={account}>
                                  {account}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="acc">
                            <select
                              className="hn-inbound-lines__select"
                              aria-label={`TK Có dòng ${goodsNo}`}
                              value={line.creditAccount}
                              disabled={disabled}
                              onChange={(event) =>
                                patch(line.key, {
                                  creditAccount: event.target.value,
                                })
                              }
                            >
                              {optionsWith(
                                CREDIT_ACCOUNTS,
                                line.creditAccount,
                              ).map((account) => (
                                <option key={account} value={account}>
                                  {account}
                                </option>
                              ))}
                            </select>
                          </td>
                        </>
                      ) : null}
                      <td>{line.unit}</td>
                      <td className="num">
                        <input
                          className="hn-inbound-lines__in num"
                          data-cell="qty"
                          inputMode="numeric"
                          aria-label={`Số lượng dòng ${goodsNo}`}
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
                                aria-label={`Nguồn đơn giá dòng ${goodsNo}`}
                                value={line.priceSource}
                                disabled={disabled}
                                onChange={(event) => {
                                  const source = event.target.value as
                                    InboundPriceSource | "";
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
                                  <option value="">
                                    — Chọn nguồn đơn giá —
                                  </option>
                                ) : null}
                                <option
                                  value="FIXED"
                                  disabled={line.fixedPrice === null}
                                >
                                  Giá mua cố định ·{" "}
                                  {line.fixedPrice === null
                                    ? "(trống)"
                                    : fmt(line.fixedPrice)}
                                </option>
                                <option
                                  value="LAST"
                                  disabled={line.lastPrice === null}
                                >
                                  Giá mua gần nhất ·{" "}
                                  {line.lastPrice === null
                                    ? "(trống)"
                                    : fmt(line.lastPrice)}
                                </option>
                                <option value="MANUAL">Nhập giá khác</option>
                              </select>
                            </td>
                            <td className="num">
                              <input
                                className="hn-inbound-lines__in num wide"
                                inputMode="decimal"
                                aria-label={`Đơn giá dòng ${goodsNo}`}
                                value={
                                  line.priceSource === "MANUAL"
                                    ? line.unitPrice
                                    : fmt(
                                        line.unitPrice === ""
                                          ? null
                                          : Number(line.unitPrice),
                                      )
                                }
                                placeholder={
                                  line.priceSource === ""
                                    ? "Để trống"
                                    : undefined
                                }
                                disabled={
                                  disabled || line.priceSource !== "MANUAL"
                                }
                                onChange={(event) =>
                                  patch(line.key, {
                                    unitPrice: event.target.value.replace(
                                      /[^\d.]/g,
                                      "",
                                    ),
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
                              : `Xóa dòng ${goodsNo}`
                          }
                          disabled={disabled || locked}
                          onClick={() =>
                            onChange(
                              keepOne(
                                lines.filter(
                                  (current) => current.key !== line.key,
                                ),
                              ),
                            )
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
                <td colSpan={3 + (accounts ? 2 : 0)} />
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
        <div className="hn-inbound-lines__pager">
          <span>
            Tổng số: <b>{goods.length}</b>
            {noteCount ? ` (${noteCount} ghi chú)` : ""}
          </span>
          <span className="hn-inbound-lines__pager-nav">
            <label>
              Số dòng/trang
              <select
                className="hn-inbound-lines__select"
                aria-label="Số dòng mỗi trang"
                value={pageSize}
                onChange={(event) => {
                  setPageSize(Number(event.target.value));
                  setPage(1);
                }}
              >
                {[20, 50, 100].map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>
            {(
              [
                ["Trang đầu", "|‹", 1],
                ["Trang trước", "‹", currentPage - 1],
              ] as const
            ).map(([label, text, target]) => (
              <button
                key={label}
                type="button"
                aria-label={label}
                disabled={currentPage <= 1}
                onClick={() => setPage(target)}
              >
                {text}
              </button>
            ))}
            <b className="hn-inbound-lines__page" aria-current="page">
              {currentPage}
            </b>
            {(
              [
                ["Trang sau", "›", currentPage + 1],
                ["Trang cuối", "›|", pageCount],
              ] as const
            ).map(([label, text, target]) => (
              <button
                key={label}
                type="button"
                aria-label={label}
                disabled={currentPage >= pageCount}
                onClick={() => setPage(target)}
              >
                {text}
              </button>
            ))}
          </span>
        </div>
      </div>
      <div className="hn-inbound-lines__actions">
        <ActionButton
          kind="create"
          appearance="tonal"
          onClick={addLine}
          disabled={disabled}
        >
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
          disabled={disabled || lines.some((line) => line.scanned > 0)}
          onClick={() => onChange([newDraftLine(warehouseId)])}
        >
          Xóa hết dòng
        </ActionButton>
        <ActionButton
          kind="create"
          appearance="tonal"
          onClick={addNote}
          disabled={disabled}
        >
          Thêm ghi chú
        </ActionButton>
        {priceVisible ? (
          <b className="hn-inbound-lines__total">
            Tổng tiền hàng {fmt(totalAmount)} đ
          </b>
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
          existingIds={
            new Set(goods.map((line) => line.productId).filter(Boolean))
          }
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
