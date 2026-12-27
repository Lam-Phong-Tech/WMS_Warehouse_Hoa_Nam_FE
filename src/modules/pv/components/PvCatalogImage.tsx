/**
 * Ảnh đại diện của một hồ sơ App PV trong danh sách.
 *
 * URL ảnh nằm trên CDN nên có thể hỏng mà hệ thống không biết; khi đó hiện ô máy ảnh
 * như sản phẩm chưa có ảnh, kèm chú thích để người quản trị biết cái nào cần thay.
 */
import { useState } from "react";
import { CameraOutlined } from "@/shared/components/icons";
import { useT } from "@/shared/i18n/useT";
import type { PvAdminProfile, PvImage } from "@/modules/pv/types/pv.types";

function primaryImage(profile: PvAdminProfile): PvImage | undefined {
  return (
    profile.images?.find((image) => image.is_primary) ?? profile.images?.[0]
  );
}

export function PvCatalogImage({ profile }: { profile: PvAdminProfile }) {
  const t = useT();
  const image = primaryImage(profile);
  const [brokenUrl, setBrokenUrl] = useState<string>();
  const broken = Boolean(image) && image?.url === brokenUrl;

  if (image && !broken) {
    return (
      <span className="pv-catalog-image">
        <img
          src={image.url}
          alt={image.alt_text ?? profile.display_name}
          loading="lazy"
          onError={() => setBrokenUrl(image.url)}
        />
      </span>
    );
  }
  const text = t(
    broken
      ? "pv.productCatalog.cardImageBroken"
      : "pv.productCatalog.cardNoImage",
  );
  return (
    <span
      className="pv-catalog-image"
      role="img"
      aria-label={text}
      title={text}
      data-image-broken={broken || undefined}
    >
      <CameraOutlined />
    </span>
  );
}
