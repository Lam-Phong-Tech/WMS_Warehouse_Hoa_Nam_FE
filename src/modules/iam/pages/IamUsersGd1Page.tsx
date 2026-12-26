import "./iam-users.css";
import "./iam-reference.css";
import { useT } from "@/shared/i18n/useT";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ActionButton } from "@/shared/components/actions";
import { UiIcon } from "@/shared/ui";
import { IamRolePermissionScreen } from "@/modules/iam/pages/IamRolePermissionScreen";
import { IamUserScreen } from "@/modules/iam/pages/IamUserScreen";
import { useCan } from "@/shared/components/permission";
import { WMS_PERMISSION_CATALOG as P } from "@/shared/constants/wms-permissions";

export interface IamUsersGd1PageProps {
  openCreateOnMount?: boolean;
}

export function IamUsersGd1Page({ openCreateOnMount }: IamUsersGd1PageProps) {
  const t = useT();
  // Deep-link ?screen=IAM-02 (mở modal tạo user) — trước đây do MainLayout
  // renderMvpScreen xử lý; sau khi gỡ bypass (SEC-RBAC-01) page tự đọc param.
  const [searchParams] = useSearchParams();
  const openCreateFromScreen = searchParams.get("screen") === "IAM-02";
  const canViewRoles = useCan(P.IAM_ROLE_VIEW);
  const canManageRoles = useCan(P.IAM_ROLE_MANAGE);
  const canOpenRoles = canViewRoles || canManageRoles;
  const [view, setView] = useState<"users" | "roles">("users");

  return (
    <div className="hn-iam-page">
      {view === "roles" && canOpenRoles ? (
        <IamRolePermissionScreen
          navigation={
            <ActionButton kind="back" onClick={() => setView("users")}>
              {t("iam.userUi.listTitle")}
            </ActionButton>
          }
        />
      ) : (
        <IamUserScreen
          navigation={
            canOpenRoles ? (
              <ActionButton
                kind="view"
                icon={<UiIcon name="shield-check" />}
                onClick={() => setView("roles")}
              >
                {t("iam.roleUi.title")}
              </ActionButton>
            ) : null
          }
          openCreateOnMount={openCreateOnMount || openCreateFromScreen}
        />
      )}
    </div>
  );
}
