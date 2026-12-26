import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { permissionLabel } from "@/modules/iam/pages/iam-permission-label";
import type { IamPermission, IamRole } from "@/modules/iam/types/iam.types";
import {
  auditActionLabel,
  auditDataChanges,
  auditReasonText,
} from "@/modules/audit-logs/constants/audit-log-labels";
import { auditLogService } from "@/modules/audit-logs/services/audit-logs.service";
import type { AuditLog } from "@/modules/audit-logs/types/audit-logs.types";
import { ApiErrorAlert } from "@/shared/components/feedback/ApiErrorAlert";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { useLanguageStore } from "@/shared/i18n/language.store";
import { useT } from "@/shared/i18n/useT";
import { UiAlert, UiPagination } from "@/shared/ui";
import { formatDateTime } from "@/shared/utils/format-date";

const PAGE_SIZE = 10;
const INFO_FIELDS = ["role_code", "role_name", "scope_type", "status"];

const stringList = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
const infoFields = (data?: Record<string, unknown> | null) =>
  Object.fromEntries(
    Object.entries(data ?? {}).filter(([key]) => INFO_FIELDS.includes(key)),
  );

function Content({
  row,
  permissions,
}: {
  row: AuditLog;
  permissions: IamPermission[];
}) {
  const t = useT();
  const language = useLanguageStore((state) => state.language);
  const before = stringList(row.before_data?.permission_ids);
  const after = stringList(row.after_data?.permission_ids);
  const added = after.filter((id) => !before.includes(id));
  const removed = before.filter((id) => !after.includes(id));
  const names = (ids: string[]) =>
    ids
      .map((id) => {
        const permission = permissions.find(
          (item) => item.permission_id === id,
        );
        return permission
          ? permissionLabel(permission, t, language)
          : t("iam.role.fallbackModule");
      })
      .join(", ");
  if (added.length || removed.length)
    return (
      <>
        {added.length ? (
          <span>
            <strong>
              {t("iam.roleUi.historyAdded", { count: added.length })}
            </strong>{" "}
            {names(added)}
          </span>
        ) : null}
        {removed.length ? (
          <span>
            <strong>
              {t("iam.roleUi.historyRemoved", { count: removed.length })}
            </strong>{" "}
            {names(removed)}
          </span>
        ) : null}
      </>
    );
  const changes =
    row.before_data && row.after_data
      ? auditDataChanges({
          before_data: infoFields(row.before_data),
          after_data: infoFields(row.after_data),
        }).filter((change) => change.changed)
      : [];
  if (!changes.length) return auditActionLabel(row.action);
  return changes.map((change) => (
    <span key={change.key}>
      <strong>{change.label}:</strong> {change.before} → {change.after}
    </span>
  ));
}

export function IamRoleHistoryTab({
  role,
  permissions,
  allowed,
}: {
  role: IamRole;
  permissions: IamPermission[];
  allowed: boolean;
}) {
  const t = useT();
  const [page, setPage] = useState(1);
  const filters = { q: role.role_id, page, limit: PAGE_SIZE };
  const query = useQuery({
    queryKey: ["audit-logs", filters],
    queryFn: () => auditLogService.getAuditLogs(filters),
    enabled: allowed,
  });
  // `q` tìm trên nhiều cột nên lọc lại đúng nhật ký của vai trò này.
  const rows = (query.data?.data ?? []).filter(
    (row) =>
      row.object_id === role.role_id &&
      row.object_type.toLowerCase() === "role",
  );
  const total = Number(query.data?.meta?.total ?? rows.length);

  if (!allowed)
    return <UiAlert tone="info">{t("iam.roleUi.historyDenied")}</UiAlert>;
  if (query.isError)
    return (
      <ApiErrorAlert
        error={query.error}
        title={t("iam.roleUi.historyLoadError")}
        onRetry={() => void query.refetch()}
      />
    );
  return (
    <section
      className="hn-inbound-list-card"
      aria-label={t("iam.roleUi.history")}
    >
      <div className="hn-inbound-table-region">
        <table className="hn-inbound-table hn-iam-role-history">
          <thead>
            <tr>
              <th>{t("iam.roleUi.historyTime")}</th>
              <th>{t("iam.roleUi.historyActor")}</th>
              <th>{t("iam.roleUi.historyContent")}</th>
              <th>{t("iam.roleUi.historyReason")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td data-label={t("iam.roleUi.historyTime")}>
                  <time dateTime={row.created_at}>
                    {formatDateTime(row.created_at)}
                  </time>
                </td>
                <td data-label={t("iam.roleUi.historyActor")}>
                  {row.actor?.display_name ||
                    row.actor?.username ||
                    t("iam.roleUi.historyUnknownActor")}
                </td>
                <td
                  className="hn-iam-role-history-content"
                  data-label={t("iam.roleUi.historyContent")}
                >
                  <Content row={row} permissions={permissions} />
                </td>
                <td data-label={t("iam.roleUi.historyReason")}>
                  {auditReasonText(row.reason) || EMPTY_TEXT}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length ? null : (
          <p className="hn-iam-role-empty" role="status">
            {t(
              query.isPending
                ? "common.loadingData"
                : "iam.roleUi.historyEmpty",
            )}
          </p>
        )}
      </div>
      <footer className="hn-iam-role-footer">
        <span>{t("iam.roleUi.historyMembersNote")}</span>
        {total > PAGE_SIZE ? (
          <UiPagination
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            onPageChange={setPage}
            showTotal={false}
          />
        ) : null}
      </footer>
    </section>
  );
}
