import type { ReactNode } from "react";
import type { NotificationItem } from "@/modules/notifications/types/notification.types";
import "./notification-glyph.css";

/**
 * Biểu tượng hai sắc độ của bảng thông báo (mẫu B2). Vẽ SVG vì webfont Flaticon
 * chỉ có một màu. Lớp: `l` mảng nhạt, `m` mảng đậm, `s` nét đậm, `w` nét trên
 * mảng đậm, `cut` viền tách huy hiệu khỏi hình; màu theo `data-tone` trong
 * notification-glyph.css.
 */
const BOX = (
  <>
    <path className="l" d="M4 10.5 16 4.5l12 6v11.5l-12 6-12-6z" />
    <path className="m" d="M4 10.5 16 4.5l12 6-12 6z" />
    <path className="s" d="M16 16.5V28" />
  </>
);
const TRUCK = (
  <>
    <rect className="l" x="1.5" y="7" width="18" height="16" rx="2.5" />
    <path
      className="m"
      d="M20.5 11.5h4.3a2 2 0 0 1 1.6.8l3.7 4.9c.3.4.4.8.4 1.2V21a2 2 0 0 1-2 2h-8z"
    />
    <circle className="cut" cx="8.5" cy="24" r="4.2" />
    <circle className="m" cx="8.5" cy="24" r="3" />
    <circle className="cut" cx="24" cy="24" r="4.2" />
    <circle className="m" cx="24" cy="24" r="3" />
  </>
);
const CHECK = "m21.2 24.2 2 2 3.8-4";

function Badge({ d }: { d: string }) {
  return (
    <>
      <circle className="cut" cx="24" cy="24" r="7.5" />
      <circle className="m" cx="24" cy="24" r="6" />
      <path className="w" d={d} />
    </>
  );
}

const GLYPHS = {
  attention: (
    <>
      <path
        className="m"
        d="M13.4 5.2a3 3 0 0 1 5.2 0l10 17.8a3 3 0 0 1-2.6 4.5H6a3 3 0 0 1-2.6-4.5z"
      />
      <path className="w is-bold" d="M16 12v6" />
      <circle className="cut" cx="16" cy="22.8" r="1.8" />
    </>
  ),
  inboundCreated: (
    <>
      {BOX}
      <Badge d="M24 21v5.6M21.4 24.2 24 26.8l2.6-2.6" />
    </>
  ),
  inboundDone: (
    <>
      {BOX}
      <Badge d={CHECK} />
    </>
  ),
  scan: (
    <>
      <path
        className="l"
        d="M8 9h3v14H8zM13 9h2v14h-2zM17 9h4v14h-4zM23 9h1.6v14H23z"
      />
      <path
        className="s"
        d="M3.5 9V6.5a3 3 0 0 1 3-3H9M23 3.5h2.5a3 3 0 0 1 3 3V9M28.5 23v2.5a3 3 0 0 1-3 3H23M9 28.5H6.5a3 3 0 0 1-3-3V23M3 16h26"
      />
    </>
  ),
  outboundCreated: TRUCK,
  outboundDone: (
    <>
      {TRUCK}
      <path className="s" d="m6.5 15 2.8 2.8 5.2-5.6" />
    </>
  ),
  warrantyCreated: (
    <>
      <path
        className="l"
        d="M16 3 27 7v8c0 7-4.6 11.6-11 14C9.6 26.6 5 22 5 15V7z"
      />
      <path className="m is-half" d="M16 3 27 7v8c0 7-4.6 11.6-11 14z" />
      <path className="s is-bold" d="M16 11v9M11.5 15.5h9" />
    </>
  ),
  warrantyStatus: (
    <>
      <circle className="l" cx="16" cy="16" r="13" />
      <path
        className="m"
        transform="translate(4 4)"
        d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"
      />
    </>
  ),
  reversal: (
    <>
      {BOX}
      <Badge d="M21.2 23.2h4a1.7 1.7 0 0 1 0 3.4h-2M22.8 21.5l-1.7 1.7 1.7 1.7" />
    </>
  ),
  account: (
    <>
      <circle className="m" cx="14" cy="10" r="6" />
      <path
        className="l"
        d="M3 27c0-5.5 4.9-9 11-9s11 3.5 11 9c0 .8-.7 1.5-1.5 1.5h-19C3.7 28.5 3 27.8 3 27z"
      />
      <circle className="cut" cx="24" cy="22" r="7" />
      <rect className="m" x="19.5" y="21" width="9" height="7" rx="1.8" />
      <path className="s is-thin" d="M21.5 21v-1.7a2.5 2.5 0 0 1 5 0V21" />
    </>
  ),
  cancelled: (
    <>
      <path
        className="l"
        d="M6 6a3 3 0 0 1 3-3h9l7 7v16a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3z"
      />
      <path className="m" d="M18 3l7 7h-5a2 2 0 0 1-2-2z" />
      <Badge d="m22 22 4 4M26 22l-4 4" />
    </>
  ),
  linked: (
    <g transform="rotate(-45 16 16)">
      <rect
        className="s is-soft"
        x="1.5"
        y="11"
        width="16"
        height="10"
        rx="5"
      />
      <rect className="s" x="14.5" y="11" width="16" height="10" rx="5" />
    </g>
  ),
  info: (
    <>
      <circle className="l" cx="16" cy="16" r="13" />
      <path className="s is-bold" d="M16 15v7" />
      <circle className="m" cx="16" cy="10" r="1.9" />
    </>
  ),
} satisfies Record<string, ReactNode>;

type Tone =
  | "attention"
  | "inbound"
  | "outbound"
  | "success"
  | "warranty"
  | "reversal"
  | "account"
  | "danger";
type Look = [keyof typeof GLYPHS, Tone];

const EVENT_LOOK: Readonly<Record<string, Look>> = {
  "inbound.created": ["inboundCreated", "inbound"],
  "inbound.scan_started": ["scan", "inbound"],
  "inbound.completed": ["inboundDone", "success"],
  "inbound.cancelled": ["cancelled", "danger"],
  "outbound.created": ["outboundCreated", "outbound"],
  "outbound.scan_started": ["scan", "outbound"],
  "outbound.posted": ["outboundDone", "outbound"],
  "outbound.cancelled": ["cancelled", "danger"],
  "reversal.created": ["reversal", "reversal"],
  "reversal.posted": ["reversal", "reversal"],
  "reversal.cancelled": ["cancelled", "danger"],
  "warranty.case_created": ["warrantyCreated", "warranty"],
  "warranty.status_changed": ["warrantyStatus", "warranty"],
  "user.account_changed": ["account", "account"],
  "role.permissions_changed": ["account", "account"],
  "sku.misa_linked": ["linked", "success"],
  "catalog.misa_linked": ["linked", "success"],
};

type GlyphItem = Pick<NotificationItem, "event_key" | "severity">;

function lookOf(item: GlyphItem): Look {
  if (Object.hasOwn(EVENT_LOOK, item.event_key))
    return EVENT_LOOK[item.event_key];
  if (item.severity === "critical") return ["attention", "danger"];
  if (item.severity === "warning") return ["attention", "attention"];
  return ["info", "inbound"];
}

export function NotificationGlyph({ item }: { item: GlyphItem }) {
  const [glyph, tone] = lookOf(item);
  return (
    <span className="notification-glyph" data-tone={tone} aria-hidden="true">
      <svg viewBox="0 0 32 32">{GLYPHS[glyph]}</svg>
    </span>
  );
}
