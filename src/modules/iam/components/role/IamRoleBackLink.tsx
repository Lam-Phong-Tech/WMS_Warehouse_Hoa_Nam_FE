import { useT } from "@/shared/i18n/useT";
import { UiIcon } from "@/shared/ui";

export function IamRoleBackLink({ onClick }: { onClick: () => void }) {
  const t = useT();
  return (
    <button type="button" className="hn-iam-role-back" onClick={onClick}>
      <UiIcon name="angle-small-left" />
      {t("iam.role.listTitle")}
    </button>
  );
}
