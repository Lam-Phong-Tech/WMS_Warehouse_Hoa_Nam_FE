import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useInboundMisaAccounts } from "@/modules/inbound/hooks/use-inbound-misa";
import type { InboundMisaAccount } from "@/modules/inbound/services/inboundMisaService";
import { useT } from "@/shared/i18n/useT";
import { normalizeSearch } from "@/modules/inbound/utils/normalize-search";
import {
  CREDIT_ACCOUNTS,
  DEBIT_ACCOUNTS,
  DEFAULT_CREDIT_ACCOUNT,
  DEFAULT_DEBIT_ACCOUNT,
} from "./inbound-draft-lines";
import "./inbound-lines-editor.css";

const POPUP_WIDTH = 420;

export interface InboundAccountFieldProps {
  side: "debit" | "credit";
  /** Kho nhận: quyết định dữ liệu kế toán MISA nào. */
  warehouseId: string;
  /** Trống = dùng tài khoản mặc định của kho. */
  value: string;
  onChange: (value: string) => void;
  "aria-label": string;
  disabled?: boolean;
}

/**
 * Ô TK Nợ / TK Có: danh mục tài khoản của MISA (số và tên), gõ số hoặc tên để lọc. Chưa đọc
 * được danh mục thì gợi ý vài tài khoản thường dùng và nhận số tài khoản gõ tay.
 */
export function InboundAccountField({
  side,
  warehouseId,
  value,
  onChange,
  "aria-label": ariaLabel,
  disabled = false,
}: InboundAccountFieldProps) {
  const query = useInboundMisaAccounts(warehouseId);
  const accounts: InboundMisaAccount[] = query.data?.accounts ?? [];
  const debit = new Set(
    accounts.filter((row) => row.debit).map((row) => row.number),
  );
  return (
    <MisaAccountCombo
      accounts={accounts}
      fallback={side === "debit" ? DEBIT_ACCOUNTS : CREDIT_ACCOUNTS}
      // Như MISA: TK Nợ mở ra chỉ có nhóm hàng tồn kho; gõ thì tìm trong mọi tài khoản.
      common={side === "debit" ? (row) => debit.has(row.number) : undefined}
      shown={
        value ||
        (side === "debit"
          ? (query.data?.debitDefault ?? DEFAULT_DEBIT_ACCOUNT)
          : (query.data?.creditDefault ?? DEFAULT_CREDIT_ACCOUNT))
      }
      value={value}
      onChange={onChange}
      aria-label={ariaLabel}
      disabled={disabled}
    />
  );
}

export interface MisaAccountComboProps {
  /** Danh mục tài khoản MISA; rỗng = chưa đọc được, khi đó gợi ý `fallback` và nhận số gõ tay. */
  accounts: MisaAccountRow[];
  fallback: string[];
  /** Nhóm hiện khi mới mở, chưa gõ gì. */
  common?: (row: MisaAccountRow) => boolean;
  /** Tài khoản đang dùng: đã chọn, hoặc mặc định. */
  shown: string;
  value: string;
  onChange: (value: string) => void;
  "aria-label": string;
  disabled?: boolean;
}

export interface MisaAccountRow {
  number: string;
  name: string;
}

/** Ô chọn tài khoản kế toán: gõ số hoặc tên để lọc. Dùng chung cho phiếu nhập và chứng từ bán hàng. */
export function MisaAccountCombo({
  accounts: all,
  fallback,
  common: isCommon = () => true,
  shown,
  value,
  onChange,
  "aria-label": ariaLabel,
  disabled = false,
}: MisaAccountComboProps) {
  const t = useT();
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  /** Chữ đang gõ; null = chưa gõ gì, ô hiện tài khoản đang chọn. */
  const [typed, setTyped] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const fromMisa = all.length > 0;
  const list: MisaAccountRow[] = fromMisa
    ? all
    : fallback.map((number) => ({ number, name: "" }));

  const keyword = normalizeSearch((typed ?? "").trim());
  const common = fromMisa ? list.filter(isCommon) : list;
  const options = keyword
    ? list.filter(
        (row) =>
          row.number.toLowerCase().startsWith(keyword) ||
          normalizeSearch(row.name).includes(keyword),
      )
    : common.length
      ? common
      : list;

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

  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    listRef.current
      ?.querySelector(".is-active")
      ?.scrollIntoView?.({ block: "nearest" });
  }, [open, active, rect]);

  const openList = () => {
    if (disabled || open) return;
    setTyped(null);
    setActive(
      Math.max(
        0,
        common.findIndex((row) => row.number === shown),
      ),
    );
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    setTyped(null);
  };
  const pick = (number: string) => {
    if (number !== value) onChange(number);
    close();
  };
  /** Rời ô: đúng số tài khoản thì nhận, gõ dở thì trả lại tài khoản đang chọn. */
  const leave = () => {
    const text = (typed ?? "").trim();
    const known = list.some((row) => row.number === text);
    if (text && (known || (!fromMisa && /^[0-9A-Za-z.]{1,20}$/.test(text)))) {
      pick(text);
    } else {
      close();
    }
  };

  return (
    <div className="hn-inbound-lines__sku acc">
      <input
        ref={inputRef}
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-autocomplete="list"
        autoComplete="off"
        title={all.find((row) => row.number === shown)?.name}
        value={typed ?? shown}
        disabled={disabled}
        onClick={openList}
        onFocus={(event) => {
          event.target.select();
          openList();
        }}
        onChange={(event) => {
          setTyped(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onBlur={leave}
        onKeyDown={(event) => {
          if (event.key === "F4") {
            event.preventDefault();
            if (open) close();
            else openList();
          } else if (event.key === "ArrowDown") {
            event.preventDefault();
            if (open) setActive(Math.min(active + 1, options.length - 1));
            else openList();
          } else if (event.key === "ArrowUp" && open) {
            event.preventDefault();
            setActive(Math.max(active - 1, 0));
          } else if (event.key === "Enter" && open) {
            event.preventDefault();
            const option = options[active];
            if (option) pick(option.number);
            else leave();
          } else if (event.key === "Escape" && open) {
            event.preventDefault();
            event.stopPropagation();
            close();
          }
        }}
      />
      <button
        type="button"
        tabIndex={-1}
        aria-label={t("inbound.account.open", { field: ariaLabel })}
        disabled={disabled}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          if (open) close();
          else {
            inputRef.current?.focus();
            openList();
          }
        }}
      />
      {open && rect
        ? createPortal(
            <div
              className="hn-inbound-lines__popup acc"
              role="listbox"
              aria-label={ariaLabel}
              style={{
                ...(window.innerHeight - rect.bottom < 300 &&
                rect.top > window.innerHeight - rect.bottom
                  ? { bottom: window.innerHeight - rect.top + 4 }
                  : { top: rect.bottom + 4 }),
                left: Math.max(
                  8,
                  Math.min(rect.left, window.innerWidth - POPUP_WIDTH - 8),
                ),
              }}
              onMouseDown={(event) => event.preventDefault()}
            >
              <div className="hn-inbound-lines__popup-list" ref={listRef}>
                <table>
                  <thead>
                    <tr>
                      <th>{t("inbound.account.number")}</th>
                      {fromMisa ? <th>{t("inbound.account.name")}</th> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {options.map((row, index) => (
                      <tr
                        key={row.number}
                        role="option"
                        aria-selected={row.number === shown}
                        className={index === active ? "is-active" : undefined}
                        onMouseEnter={() => setActive(index)}
                        onClick={() => pick(row.number)}
                      >
                        <td>
                          <b>{row.number}</b>
                        </td>
                        {fromMisa ? <td title={row.name}>{row.name}</td> : null}
                      </tr>
                    ))}
                    {options.length === 0 ? (
                      <tr>
                        <td
                          colSpan={fromMisa ? 2 : 1}
                          className="hn-inbound-lines__popup-empty"
                        >
                          {t("inbound.account.empty")}
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
              {fromMisa ? null : (
                <div className="hn-inbound-lines__popup-note">
                  {t("inbound.account.notLoaded")}
                </div>
              )}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
