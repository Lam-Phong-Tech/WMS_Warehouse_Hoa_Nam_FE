import QRCode from "qrcode";
import { useQuery } from "@tanstack/react-query";
import { UiSpinner } from "@/shared/ui";

export function InboundQrImage({ payload }: { payload: string }) {
  const image = useQuery({
    queryKey: ["inbound-qr-image", payload],
    queryFn: () =>
      QRCode.toDataURL(payload, {
        width: 480,
        margin: 4,
        errorCorrectionLevel: "M",
      }),
    staleTime: Infinity,
    retry: false,
  });

  if (image.isPending) return <UiSpinner size={24} label={null} />;
  if (!image.data) return null;
  return <img src={image.data} alt="" />;
}
