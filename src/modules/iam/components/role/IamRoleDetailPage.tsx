import { useEffect, useRef, type ReactNode } from "react";
import { toast } from "sonner";
import type { IamPermission, IamRole } from "@/modules/iam/types/iam.types";
import { useFitPageToViewport } from "@/shared/hooks/useFitPageToViewport";
import { useT } from "@/shared/i18n/useT";
import { UiIcon, UiTabs } from "@/shared/ui";
import {
  countGranted,
  grantedIds,
  isSystemRole,
  scopeLabel,
  STATUS_LABEL_KEYS,
  type IamRoleTab,
} from "./iam-role";
import { IamRoleBackLink } from "./IamRoleBackLink";

interface Props {
  role: IamRole;
  permissions: IamPermission[];
  memberCount?: number;
  tab: IamRoleTab;
  onTabChange: (tab: IamRoleTab) => void;
  onBack: () => void;
  children: ReactNode;
}

/** Khung trang của một vai trò: đường về danh sách, tên, trạng thái và bốn thẻ. */
export function IamRoleDetailPage({
  role,
  permissions,
  memberCount,
  tab,
  onTabChange,
  onBack,
  children,
}: Props) {
  const t = useT();
  const pageRef = useRef<HTMLDivElement>(null);
  useFitPageToViewport(pageRef);
  // Báo một lần khi mở vai trò, không lặp lại lúc đổi thẻ.
  const systemNote = isSystemRole(role) ? t("iam.roleUi.systemNote") : "";
  useEffect(() => {
    if (systemNote) toast.info(systemNote, { id: "iam-role-system" });
  }, [systemNote]);
  const members =
    memberCount === undefined
      ? undefined
      : t("iam.roleUi.members", { count: memberCount });
  return (
    <div
      ref={pageRef}
      className="hn-mvp-source-screen hn-inbound-list hn-directory-list hn-iam-roles hn-iam-role-page"
    >
      <header className="hn-iam-role-header">
        <IamRoleBackLink onClick={onBack} />
        <div className="hn-iam-role-title">
          <span className="hn-iam-role-icon">
            <UiIcon name="shield-check" size="lg" />
          </span>
          <div>
            <h1>{role.role_name}</h1>
            <p>
              {[role.role_code, scopeLabel(role, t), members]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <span
            className={`hn-inbound-status${role.status === "ACTIVE" ? " hn-inbound-status--posted" : ""}`}
          >
            <i />
            {t(STATUS_LABEL_KEYS[role.status])}
          </span>
        </div>
      </header>
      <div className="hn-iam-tabs hn-iam-role-tabs">
        <UiTabs
          aria-label={role.role_name}
          value={tab}
          onChange={(key) => onTabChange(key as IamRoleTab)}
          items={[
            {
              key: "permissions",
              label: permissions.length
                ? t("iam.roleUi.tabPermissionsCount", {
                    checked: countGranted(
                      grantedIds(role, permissions),
                      permissions,
                    ),
                    total: permissions.length,
                  })
                : t("iam.roleUi.tabPermissions"),
            },
            {
              key: "members",
              label:
                memberCount === undefined
                  ? t("iam.userUi.title")
                  : t("iam.roleUi.tabMembersCount", { count: memberCount }),
            },
            { key: "info", label: t("iam.roleUi.roleInfo") },
            { key: "history", label: t("iam.roleUi.history") },
          ]}
        />
      </div>
      {children}
    </div>
  );
}
