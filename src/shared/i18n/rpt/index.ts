/**
 * Chữ của Tổng quan và 7 màn Báo cáo (mẫu chốt 26/12/2026), mỗi màn một tệp.
 * Khóa gọi: `rpt.<màn>.<tên>`.
 */
import { RPT_KIT_EN, RPT_KIT_VI, RPT_KIT_ZH } from "./kit";
import { RPT_INBOUND_EN, RPT_INBOUND_VI, RPT_INBOUND_ZH } from "./inbound";
import { RPT_OUTBOUND_EN, RPT_OUTBOUND_VI, RPT_OUTBOUND_ZH } from "./outbound";
import { RPT_STOCK_EN, RPT_STOCK_VI, RPT_STOCK_ZH } from "./stock";
import { RPT_HISTORY_EN, RPT_HISTORY_VI, RPT_HISTORY_ZH } from "./history";
import { RPT_WARRANTY_EN, RPT_WARRANTY_VI, RPT_WARRANTY_ZH } from "./warranty";
import { RPT_LABELS_EN, RPT_LABELS_VI, RPT_LABELS_ZH } from "./labels";
import { RPT_IMPORTS_EN, RPT_IMPORTS_VI, RPT_IMPORTS_ZH } from "./imports";
import { RPT_OVERVIEW_EN, RPT_OVERVIEW_VI, RPT_OVERVIEW_ZH } from "./overview";

export const RPT_VI = {
  kit: RPT_KIT_VI,
  inbound: RPT_INBOUND_VI,
  outbound: RPT_OUTBOUND_VI,
  stock: RPT_STOCK_VI,
  history: RPT_HISTORY_VI,
  warranty: RPT_WARRANTY_VI,
  labels: RPT_LABELS_VI,
  imports: RPT_IMPORTS_VI,
  overview: RPT_OVERVIEW_VI,
};

export const RPT_EN = {
  kit: RPT_KIT_EN,
  inbound: RPT_INBOUND_EN,
  outbound: RPT_OUTBOUND_EN,
  stock: RPT_STOCK_EN,
  history: RPT_HISTORY_EN,
  warranty: RPT_WARRANTY_EN,
  labels: RPT_LABELS_EN,
  imports: RPT_IMPORTS_EN,
  overview: RPT_OVERVIEW_EN,
};

export const RPT_ZH = {
  kit: RPT_KIT_ZH,
  inbound: RPT_INBOUND_ZH,
  outbound: RPT_OUTBOUND_ZH,
  stock: RPT_STOCK_ZH,
  history: RPT_HISTORY_ZH,
  warranty: RPT_WARRANTY_ZH,
  labels: RPT_LABELS_ZH,
  imports: RPT_IMPORTS_ZH,
  overview: RPT_OVERVIEW_ZH,
};
