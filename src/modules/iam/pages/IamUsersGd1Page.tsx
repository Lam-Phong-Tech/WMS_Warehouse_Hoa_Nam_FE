import "./iam-users.css";
import "./iam-reference.css";
import { useT } from "@/shared/i18n/useT";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Box, UiTabs, UiTabPanel, type UiTabItem } from "@/shared/ui";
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
  const showRolesTab = canViewRoles || canManageRoles;
  const [tab, setTab] = useState<"users" | "roles">("users");
  const activeTab = tab === "roles" && !showRolesTab ? "users" : tab;

  const tabItems: UiTabItem[] = [
    { key: "users", label: t("iam.userUi.title") },
    ...(showRolesTab ? [{ key: "roles", label: t("iam.roleUi.title") }] : []),
  ];

  // Không có quyền xem vai trò thì chỉ còn một mục, không cần thanh chuyển.
  const navigation = showRolesTab ? (
    <Box className="hn-iam-tabs" sx={{ minWidth: 0 }}>
      <UiTabs
        items={tabItems}
        value={activeTab}
        onChange={(key) => setTab(key as "users" | "roles")}
      />
    </Box>
  ) : null;
  return (
    <div className="hn-iam-page">
      <UiTabPanel value={activeTab} sx={{ minWidth: 0 }}>
        {activeTab === "roles" ? (
          <IamRolePermissionScreen navigation={navigation} />
        ) : (
          <IamUserScreen
            navigation={navigation}
            openCreateOnMount={openCreateOnMount || openCreateFromScreen}
          />
        )}
      </UiTabPanel>
    </div>
  );
}
