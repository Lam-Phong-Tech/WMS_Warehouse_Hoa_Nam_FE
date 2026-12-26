import { useId, useState } from "react";
import {
  permissionGroup,
  permissionLabel,
} from "@/modules/iam/pages/iam-permission-label";
import type { EffectivePermission } from "@/modules/iam/pages/iam-user-permissions";
import { ActionButton } from "@/shared/components/actions";
import { useLanguageStore } from "@/shared/i18n/language.store";
import { useT } from "@/shared/i18n/useT";
import { UiIcon, UiTextField } from "@/shared/ui";
import { formatDate } from "@/shared/utils/format-date";

interface Props {
  permissions: EffectivePermission[];
  loading: boolean;
  /** false = còn nguồn quyền chưa tải được, không kết luận "không có quyền". */
  complete: boolean;
  canManage: boolean;
  onGrant: () => void;
  onRevoke: (permissionId: string) => void;
}

/** Quyền hiệu lực: quyền cấp riêng ở trên cùng, sau đó là các nhóm mở/đóng được. */
export function IamUserPermissionList({
  permissions,
  loading,
  complete,
  canManage,
  onGrant,
  onRevoke,
}: Props) {
  const t = useT();
  const language = useLanguageStore((state) => state.language);
  const panelId = useId();
  const [keyword, setKeyword] = useState("");
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const query = keyword.trim().toLocaleLowerCase();

  const rows = permissions
    .map((permission) => ({
      ...permission,
      label: permissionLabel(permission, t, language),
      group: permissionGroup(permission, t),
    }))
    .filter(
      (row) =>
        !query ||
        [row.label, row.group, ...row.roleNames].some((text) =>
          text.toLocaleLowerCase().includes(query),
        ),
    );
  const directRows = rows.filter((row) => row.direct);
  const groups = new Map<string, typeof rows>();
  rows.forEach((row) => {
    if (row.roleNames.length)
      groups.set(row.group, [...(groups.get(row.group) ?? []), row]);
  });
  const groupList = [...groups].sort(([a], [b]) =>
    a.localeCompare(b, language),
  );

  return (
    <>
      <div className="hn-iam-detail-toolbar">
        <UiTextField
          fullWidth
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          placeholder={t("iam.userUi.searchPermission")}
          slotProps={{
            htmlInput: { "aria-label": t("iam.userUi.searchPermission") },
            input: { startAdornment: <UiIcon name="search" size="sm" /> },
          }}
        />
        {canManage ? (
          <ActionButton
            kind="grant"
            icon={<UiIcon name="plus" />}
            onClick={onGrant}
          >
            {t("iam.user.grantOverride")}
          </ActionButton>
        ) : null}
      </div>
      {loading ? (
        <p className="hn-iam-detail-note">{t("iam.user.loadingData")}</p>
      ) : null}
      {rows.length ? (
        <div className="hn-iam-detail-permissions">
          {directRows.length ? (
            <section data-direct>
              <h3>
                <span>{t("iam.userUi.directGrant")}</span>
                <em>
                  {t("iam.userUi.permissionCount", {
                    count: directRows.length,
                  })}
                </em>
              </h3>
              <ul>
                {directRows.map(({ direct, label, permission_key: key }) => (
                  <li key={key}>
                    <span>
                      {label}
                      {direct?.granted_at ? (
                        <small>
                          {t("iam.userUi.grantedOn", {
                            date: formatDate(direct.granted_at),
                          })}
                        </small>
                      ) : null}
                    </span>
                    {canManage && direct ? (
                      <button
                        type="button"
                        aria-label={`${t("iam.user.revoke")} ${label}`}
                        onClick={() => onRevoke(direct.permission_id)}
                      >
                        {t("iam.user.revoke")}
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {groupList.map(([group, items], index) => {
            // Đang tìm thì mở hết để thấy ngay kết quả; bình thường chỉ mở nhóm đầu.
            const expanded = query ? true : (toggled[group] ?? index === 0);
            return (
              <section key={group}>
                <h3>
                  <button
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={`${panelId}-${index}`}
                    disabled={Boolean(query)}
                    onClick={() =>
                      setToggled((current) => ({
                        ...current,
                        [group]: !expanded,
                      }))
                    }
                  >
                    <span>{group}</span>
                    <em>
                      {t("iam.userUi.permissionCount", { count: items.length })}
                    </em>
                    <UiIcon name="angle-small-down" />
                  </button>
                </h3>
                {expanded ? (
                  <ul id={`${panelId}-${index}`}>
                    {items.map((row) => (
                      <li key={row.permission_key}>
                        <span>{row.label}</span>
                        <small>{row.roleNames.join(", ")}</small>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </section>
            );
          })}
        </div>
      ) : complete ? (
        <p className="hn-iam-detail-note">
          {query
            ? t("iam.userUi.noPermissionMatch")
            : t("iam.user.noEffective")}
        </p>
      ) : null}
    </>
  );
}
