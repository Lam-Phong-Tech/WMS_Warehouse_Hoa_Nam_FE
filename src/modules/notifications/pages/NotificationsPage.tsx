import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { UiPagination } from "@/shared/ui";
import { EmptyState, LoadingState } from "@/shared/components";
import { ApiErrorAlert } from "@/shared/components/feedback/ApiErrorAlert";
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotificationsQuery,
} from "@/modules/notifications/hooks/useNotifications";
import { useNotificationStore } from "@/shared/store/notification.store";
import { formatDateTime } from "@/shared/utils/format-date";
import { NotificationDetailModal } from "@/modules/notifications/components/NotificationDetailModal";
import { NotificationGlyph } from "@/modules/notifications/components/NotificationGlyph";
import { ReadAllIcon } from "@/modules/notifications/components/ReadAllIcon";
import type { NotificationItem } from "@/modules/notifications/types/notification.types";
import {
  needsAction,
  needsSentence,
  notificationCode,
  notificationStatus,
} from "@/modules/notifications/utils/notification-summary";
import { useNotificationText } from "@/modules/notifications/utils/notification-text";
import { resolveNotificationLink } from "@/modules/notifications/utils/resolve-notification-link";
import { useT } from "@/shared/i18n/useT";
import "./notifications-page.css";

type Filter = "all" | "unread" | "action";

const PER_PAGE = 10;
/** Máy chủ không lọc được "cần xử lý": lấy các cảnh báo chưa đọc rồi tự lọc. */
const ACTION_SCAN = 100;

export default function NotificationsPage() {
  const t = useT();
  const navigate = useNavigate();
  const notificationText = useNotificationText();
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<NotificationItem | null>(null);
  const unreadCount = useNotificationStore((s) => s.unreadCount);

  const list = useNotificationsQuery(
    {
      page,
      per_page: PER_PAGE,
      ...(filter === "unread" ? { unread: true } : {}),
    },
    { enabled: filter !== "action" },
  );
  const attention = useNotificationsQuery({
    per_page: ACTION_SCAN,
    unread: true,
    severity: "warning",
  });
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();

  // Payload không phải mảng → coi là rỗng để trang không vỡ.
  const rowsOf = (query: typeof list): NotificationItem[] =>
    Array.isArray(query.data?.data) ? query.data.data : [];
  const actions = rowsOf(attention).filter(needsAction);
  const byAction = filter === "action";
  const source = byAction ? attention : list;
  const total = byAction ? actions.length : (list.data?.meta?.total ?? 0);
  // Đọc bớt việc có thể làm trang đang xem biến mất: lùi về trang cuối còn lại.
  const actionPage = Math.min(
    page,
    Math.max(1, Math.ceil(actions.length / PER_PAGE)),
  );
  const items = byAction
    ? actions.slice((actionPage - 1) * PER_PAGE, actionPage * PER_PAGE)
    : rowsOf(list);

  const read = (item: NotificationItem) => {
    if (!item.read_at) markRead.mutate(item.id);
  };

  const tabs: Array<{ value: Filter; label: string; count?: number }> = [
    { value: "all", label: t("notifications.page.all") },
    {
      value: "unread",
      label: t("notifications.page.unread"),
      count: unreadCount,
    },
    {
      value: "action",
      label: t("notifications.page.action"),
      count: actions.length,
    },
  ];

  const renderRow = (item: NotificationItem) => {
    const copy = notificationText(item);
    const status = notificationStatus(item, t);
    const link = resolveNotificationLink(item);
    return (
      <tr
        key={item.id}
        data-unread={!item.read_at || undefined}
        data-action={needsAction(item) || undefined}
        onClick={() => {
          read(item);
          setSelected(item);
        }}
      >
        <td className="notifications-main">
          <div>
            <span className="notifications-dot" aria-hidden="true" />
            <NotificationGlyph item={item} />
            <span className="notifications-copy">
              {/* Bấm hay Enter đều nổi lên hàng, nên nút không cần onClick. */}
              <button type="button" title={copy.body}>
                {copy.title}
                <span className="notifications-visually-hidden">
                  {item.read_at
                    ? t("notifications.page.readSuffix")
                    : ` · ${t("notifications.page.unread")}`}
                </span>
              </button>
              {needsSentence(item, status) ? <small>{copy.body}</small> : null}
            </span>
          </div>
        </td>
        <td className="notifications-code">{notificationCode(item)}</td>
        <td className="notifications-status">
          {status ? <span data-tone={status.tone}>{status.label}</span> : null}
        </td>
        <td className="notifications-time">
          <time dateTime={item.created_at}>
            {formatDateTime(item.created_at)}
          </time>
        </td>
        <td className="notifications-action">
          {link ? (
            <button
              type="button"
              title={link.label}
              aria-label={`${t("notifications.page.open")}: ${link.label}`}
              onClick={(event) => {
                event.stopPropagation();
                read(item);
                navigate(link.path);
              }}
            >
              {t("notifications.page.open")}
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M3 8h10M9 4l4 4-4 4" />
              </svg>
            </button>
          ) : null}
        </td>
      </tr>
    );
  };

  const renderContent = () => {
    if (source.isError)
      return (
        <div className="notifications-state">
          <ApiErrorAlert
            error={source.error}
            title={t("notifications.loadError")}
            onRetry={() => void source.refetch()}
          />
        </div>
      );
    if (source.isLoading && items.length === 0)
      return (
        <div className="notifications-state">
          <LoadingState tip={t("notifications.page.loading")} minHeight={260} />
        </div>
      );
    if (items.length === 0)
      return (
        <div className="notifications-state">
          <EmptyState
            title={t("notifications.empty")}
            description={t(
              filter === "unread"
                ? "notifications.page.emptyUnread"
                : filter === "action"
                  ? "notifications.page.emptyAction"
                  : "notifications.page.emptyDescription",
            )}
          />
        </div>
      );
    return (
      <>
        <table className="notifications-table">
          <thead>
            <tr>
              <th scope="col">{t("notifications.title")}</th>
              <th scope="col">{t("notifications.page.colCode")}</th>
              <th scope="col">{t("notifications.page.colStatus")}</th>
              <th scope="col">{t("notifications.page.colTime")}</th>
              <th scope="col">
                <span className="notifications-visually-hidden">
                  {t("notifications.page.open")}
                </span>
              </th>
            </tr>
          </thead>
          <tbody>{items.map(renderRow)}</tbody>
        </table>
        <div className="notifications-pagination">
          <UiPagination
            page={byAction ? actionPage : page}
            pageSize={PER_PAGE}
            total={total}
            onPageChange={setPage}
            showTotal
          />
        </div>
      </>
    );
  };

  return (
    <div className="notifications-page">
      <header className="notifications-header">
        <h1>{t("notifications.title")}</h1>
        <button
          type="button"
          className="notifications-read-all"
          aria-label={t("notifications.page.markAll")}
          title={t("notifications.page.markAll")}
          aria-busy={markAllRead.isPending}
          disabled={unreadCount === 0 || markAllRead.isPending}
          onClick={() => markAllRead.mutate()}
        >
          <ReadAllIcon />
          {t("topbar.notificationReadAll")}
        </button>
      </header>
      <section className="notifications-panel">
        <div
          className="notifications-tabs"
          role="group"
          aria-label={t("notifications.page.filterLabel")}
        >
          {tabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              data-filter={tab.value}
              aria-pressed={filter === tab.value}
              onClick={() => {
                setFilter(tab.value);
                setPage(1);
              }}
            >
              {tab.label} {tab.count ? <span>{tab.count}</span> : null}
            </button>
          ))}
        </div>
        {renderContent()}
      </section>

      <NotificationDetailModal
        item={selected}
        onClose={() => setSelected(null)}
      />
    </div>
  );
}
