import type { CSSProperties } from "react";
import { formatQuantity } from "@/shared/utils/format-number";
import { reportStatusLabel } from "@/modules/reports/operations/report-labels";
import type { MessageKey } from "@/shared/i18n/messages";
import type { useT } from "@/shared/i18n/useT";

export type Tone = "ok" | "info" | "warn" | "bad" | "idle";

/** Màu theo vai trò, không theo thứ hạng: cùng một chuỗi luôn cùng một màu. */
export type ChartColor =
  | "s1"
  | "s2"
  | "s3"
  | "s4"
  | "previous"
  | "mid"
  | "soft"
  | "ok"
  | "info"
  | "warn"
  | "bad"
  | "idle"
  | "heat1"
  | "heat2"
  | "heat3";

const COLOR: Record<ChartColor, string> = {
  s1: "var(--ops-chart-1)",
  s2: "var(--ops-chart-2)",
  s3: "var(--ops-chart-3)",
  s4: "var(--ops-chart-4)",
  previous: "var(--ops-chart-previous)",
  mid: "var(--ops-chart-mid)",
  soft: "var(--ops-chart-soft)",
  ok: "var(--ops-success)",
  info: "var(--ops-link)",
  warn: "var(--ops-warning)",
  bad: "var(--ops-danger)",
  idle: "var(--ops-idle)",
  heat1: "var(--ops-chart-heat-1)",
  heat2: "var(--ops-chart-heat-2)",
  heat3: "var(--ops-chart-heat-3)",
};

export function colorStyle(color: ChartColor, more?: CSSProperties) {
  return { "--rk-color": COLOR[color], ...more } as CSSProperties;
}

/** Số có dấu: +12, −3, 0. */
export function signed(value: number): string {
  if (!value) return formatQuantity(0);
  return `${value > 0 ? "+" : "−"}${formatQuantity(Math.abs(value))}`;
}

/** Tỷ trọng kiểu Việt Nam: 59,5%. */
export function percent(value: number, total: number): string {
  if (total <= 0) return "–";
  const share = (value / total) * 100;
  return `${share.toLocaleString("vi-VN", {
    minimumFractionDigits: share === 100 ? 0 : 1,
    maximumFractionDigits: share === 100 ? 0 : 1,
  })}%`;
}

const DOCUMENT_STATUS: Record<string, { key: MessageKey; tone: Tone }> = {
  POSTED: { key: "rpt.kit.statusPosted", tone: "ok" },
  SCANNING: { key: "rpt.kit.statusScanning", tone: "info" },
  DRAFT: { key: "rpt.kit.statusDraft", tone: "warn" },
  CANCELLED: { key: "rpt.kit.statusCancelled", tone: "idle" },
};

/** Tên và màu của trạng thái phiếu, dùng chung cho mọi bảng và biểu đồ. */
export function documentStatus(
  status: string,
  t: ReturnType<typeof useT>,
): { label: string; tone: Tone } {
  const known = DOCUMENT_STATUS[status];
  return known
    ? { label: t(known.key), tone: known.tone }
    : { label: reportStatusLabel(status), tone: "idle" };
}
