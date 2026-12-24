import { useState } from "react";
import { useProfileAvatarUrl } from "@/modules/auth/hooks/use-profile-avatar-url";
import { http } from "@/shared/api/http";
import { UiIcon } from "@/shared/ui";
import type { AuditLog } from "../types/audit-logs.types";

/** Ảnh người thực hiện; không có ảnh hoặc ảnh lỗi thì dùng biểu tượng. */
export function AuditActorAvatar({ log }: { log: AuditLog }) {
  const url = useProfileAvatarUrl(
    log.actor?.user_id ?? "",
    log.actor?.avatar,
    () =>
      http.downloadBlob(
        `/audit-logs/${encodeURIComponent(log.id)}/actor-avatar`,
      ),
  );
  const [failedUrl, setFailedUrl] = useState("");

  return (
    <span className="hn-audit-actor-icon" aria-hidden="true">
      {url && url !== failedUrl ? (
        <img src={url} alt="" onError={() => setFailedUrl(url)} />
      ) : (
        <UiIcon name="user" size="sm" />
      )}
    </span>
  );
}
