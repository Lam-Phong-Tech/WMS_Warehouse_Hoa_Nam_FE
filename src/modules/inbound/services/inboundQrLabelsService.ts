import { API_ENDPOINTS } from "@/shared/api/endpoints";
import { http } from "@/shared/api/http";

const base = API_ENDPOINTS.INBOUND_QR_LABELS;

export const QR_TYPES = ["PRODUCT", "COMPONENT", "BOX"] as const;
export type InboundQrType = (typeof QR_TYPES)[number];

export const QR_LAYOUTS = {
  large: { columns: 2, rows: 3 },
  standard: { columns: 3, rows: 5 },
  compact: { columns: 4, rows: 6 },
} as const;
export type QrLayout = keyof typeof QR_LAYOUTS;

export interface InboundQrLabel {
  id: string;
  sku_id: string;
  sku_code: string;
  label_type: InboundQrType;
  item_code: string;
  serial: string | null;
  payload: string;
  printed_at: string | null;
}

export interface InboundQrSku {
  sku_id: string;
  sku_code: string;
  sku_name: string;
}

export interface InboundQrPrinter {
  id: string;
  printer_code: string;
  printer_name: string;
  supports_inbound_qr_a4: boolean;
}

export interface PrintQrJob {
  job_id: string;
  printer_id: string;
  layout: QrLayout;
  label_ids: string[];
}

export const inboundQrLabelsService = {
  list(
    params: {
      keyword: string;
      type: InboundQrType | "";
      page: number;
      per_page: number;
    },
    signal: AbortSignal,
  ) {
    return http.getPage<InboundQrLabel[]>(base, { params, signal });
  },
  skus(type: InboundQrType, keyword: string, signal: AbortSignal) {
    return http.get<InboundQrSku[]>(`${base}/skus`, {
      params: { type, keyword },
      signal,
    });
  },
  create(input: {
    type: InboundQrType;
    sku_id: string;
    serial?: string;
    item_code?: string;
    box_sequence?: string;
  }) {
    return http.post<InboundQrLabel>(base, input);
  },
  printers(signal: AbortSignal) {
    return http.get<InboundQrPrinter[]>(`${base}/printers`, { signal });
  },
  print(job: PrintQrJob) {
    return http.post<{ id: string; status: "ACCEPTED" }>(
      `${base}/print-jobs`,
      job,
    );
  },
  confirm(jobId: string) {
    return http.post<{ id: string }>(`${base}/print-jobs/${jobId}/confirm`);
  },
};
