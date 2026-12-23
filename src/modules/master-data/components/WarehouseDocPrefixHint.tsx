import { useT } from "@/shared/i18n/useT";

/** Chú thích một dòng dưới ô Tiền tố: số phiếu xuất đổi theo chữ đang gõ. */
export function WarehouseDocPrefixHint({ prefix }: { prefix: string }) {
  const t = useT();
  const issueNumber = ["PX", prefix, "…"].filter(Boolean).join("-");
  return (
    <>
      {t("masterData.warehouse.docPrefixPreview")}{" "}
      <strong className="hn-warehouse-prefix-preview">{issueNumber}</strong>
      {" · "}
      {t("masterData.warehouse.docPrefixLock")}
    </>
  );
}
