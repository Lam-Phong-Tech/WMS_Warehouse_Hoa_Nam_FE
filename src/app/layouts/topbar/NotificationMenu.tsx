import { useState } from "react";
import { VuexyDemoIcon } from "@/shared/ui";
import { ROUTES } from "@/shared/constants/routes";
import { useT, type TranslateFn } from "@/shared/i18n/useT";
import { formatDateTime } from "@/shared/utils/format-date";
import { NotificationGlyph } from "@/modules/notifications/components/NotificationGlyph";
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotificationsQuery,
} from "@/modules/notifications/hooks/useNotifications";
import type { NotificationItem } from "@/modules/notifications/types/notification.types";
import {
  needsAction,
  notificationSummary,
} from "@/modules/notifications/utils/notification-summary";
import { useNotificationText } from "@/modules/notifications/utils/notification-text";
import { resolveNotificationLink } from "@/modules/notifications/utils/resolve-notification-link";
import "./notification-menu.css";

type Filter = "all" | "unread" | "action";

const ROWS = 6;
/** Đủ cho việc đang chờ của một người; nhiều hơn thì ô số hiện dạng "50+". */
const ACTION_SCAN = 50;

function age(iso: string, t: TranslateFn): string {
  const created = new Date(iso).getTime();
  if (!Number.isFinite(created)) return "";
  const minutes = Math.max(0, Math.round((Date.now() - created) / 60000));
  if (minutes < 1) return t("topbar.notificationAgeNow");
  if (minutes < 60)
    return t("topbar.notificationAgeMinutes", { count: minutes });
  const hours = Math.round(minutes / 60);
  if (hours < 24) return t("topbar.notificationAgeHours", { count: hours });
  return t("topbar.notificationAgeDays", { count: Math.round(hours / 24) });
}

/** Bảng thả xuống của chuông; chỉ được dựng khi đang mở nên không gọi API trước. */
export function NotificationMenu({
  unreadCount,
  onNavigate,
}: {
  unreadCount: number;
  onNavigate: (route: string) => void;
}) {
  const t = useT();
  const notificationText = useNotificationText();
  const [filter, setFilter] = useState<Filter>("all");
  const list = useNotificationsQuery(
    filter === "unread" ? { per_page: ROWS, unread: true } : { per_page: ROWS },
    { enabled: filter !== "action" },
  );
  const attention = useNotificationsQuery({
    per_page: ACTION_SCAN,
    unread: true,
    severity: "warning",
  });
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();

  const rowsOf = (query: typeof list): NotificationItem[] =>
    Array.isArray(query.data?.data) ? query.data.data : [];
  const actions = rowsOf(attention).filter(needsAction);
  // Việc cần xử lý mới nhất luôn đứng đầu, kể cả khi đã trôi khỏi trang đầu.
  const pinned = actions.slice(0, 1);
  const items =
    filter === "action"
      ? actions
      : [
          ...pinned,
          ...rowsOf(list).filter((item) => item.id !== pinned[0]?.id),
        ].slice(0, ROWS);
  const source = filter === "action" ? attention : list;
  const actionCount = attention.data
    ? `${actions.length}${actions.length === ACTION_SCAN ? "+" : ""}`
    : "–";

  const open = (item: NotificationItem) => {
    if (!item.read_at) markRead.mutate(item.id);
    onNavigate(resolveNotificationLink(item)?.path ?? ROUTES.NOTIFICATIONS);
  };

  const tiles: Array<{ value: Filter; title: string; note: string }> = [
    {
      value: "all",
      title: t("topbar.notificationFilterAll"),
      note: t("topbar.notificationFilterAllNote"),
    },
    {
      value: "unread",
      title: String(unreadCount),
      note: t("topbar.notificationFilterUnread"),
    },
    {
      value: "action",
      title: actionCount,
      note: t("topbar.notificationFilterAction"),
    },
  ];

  const renderRow = (item: NotificationItem) => {
    const copy = notificationText(item);
    const summary = notificationSummary(item, t);
    const action = needsAction(item);
    return (
      <button
        className="notification-row"
        type="button"
        role="menuitem"
        key={item.id}
        title={copy.body}
        data-unread={!item.read_at || undefined}
        data-action={action || undefined}
        onClick={() => open(item)}
      >
        <NotificationGlyph item={item} />
        <span className="notification-copy">
          <strong>{copy.title}</strong>
          {summary ? (
            <small>
              {summary.code ? (
                <>
                  <b>{summary.code}</b>
                  <i aria-hidden="true" />
                </>
              ) : null}
              <span>{summary.status}</span>
            </small>
          ) : (
            <small className="is-sentence">{copy.body}</small>
          )}
        </span>
        <span className="notification-side">
          {action ? (
            <span className="notification-open">
              {t("topbar.notificationOpen")}
            </span>
          ) : (
            <time
              dateTime={item.created_at}
              title={formatDateTime(item.created_at)}
            >
              {age(item.created_at, t)}
            </time>
          )}
          {!item.read_at && !action ? (
            <span
              className="notification-unread"
              role="img"
              aria-label={t("topbar.notificationFilterUnread")}
            />
          ) : null}
        </span>
      </button>
    );
  };

  const renderBody = () => {
    if (source.isLoading) return t("topbar.notificationLoading");
    if (source.isError) return t("topbar.notificationError");
    if (items.length > 0) return null;
    if (filter === "action") return t("topbar.notificationEmptyAction");
    if (filter === "unread") return t("topbar.notificationEmptyUnread");
    return t("topbar.notificationEmpty");
  };
  const message = renderBody();

  return (
    <div
      id="notification-menu"
      className="header-menu notification-menu"
      role="menu"
      aria-label={t("topbar.notificationTitle")}
    >
      <div className="notification-head">
        <div className="notification-head-row">
          <strong>{t("topbar.notificationTitle")}</strong>
          <button
            className="notification-mark-read"
            type="button"
            role="menuitem"
            aria-label={t("notifications.page.markAll")}
            title={t("notifications.page.markAll")}
            aria-busy={markAllRead.isPending}
            disabled={unreadCount === 0 || markAllRead.isPending}
            onClick={() => markAllRead.mutate()}
          >
            <svg viewBox="0 0 32 32" aria-hidden="true">
              <path className="is-back" d="m2.5 17 6 6L20 10" />
              <path d="m13.5 21 2 2L28.5 9.5" />
            </svg>
            {t("topbar.notificationReadAll")}
          </button>
        </div>
        <div className="notification-tiles">
          {tiles.map((tile) => (
            <button
              key={tile.value}
              type="button"
              role="menuitemradio"
              aria-checked={filter === tile.value}
              data-filter={tile.value}
              data-waiting={
                (tile.value === "action" && actions.length > 0) || undefined
              }
              onClick={() => setFilter(tile.value)}
            >
              <strong>{tile.title}</strong> <small>{tile.note}</small>
            </button>
          ))}
        </div>
      </div>
      <div className="notification-list">
        {message ? (
          <div className="notification-empty" role="status">
            {message}
          </div>
        ) : (
          items.map(renderRow)
        )}
      </div>
      <button
        className="notification-all"
        type="button"
        onClick={() => onNavigate(ROUTES.NOTIFICATIONS)}
      >
        <span>{t("topbar.notificationAll")}</span>
        <VuexyDemoIcon name="arrow-right" />
      </button>
    </div>
  );
}
