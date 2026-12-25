import type {
  InboundMisaConnectionSettings,
  InboundMisaSettingsPayload,
} from "@/modules/inbound/services/inboundMisaService";
import {
  SALES_MISA_ACCOUNT_FIELDS,
  type SalesMisaConnection,
  type saveSalesMisaSettings,
} from "@/modules/sales/services/sales-invoice.service";

export type MisaDocumentKind = "inbound" | "sales";
export const INBOUND_ACCOUNT_FIELDS = [
  "debit_account",
  "credit_account",
  "vat_account",
] as const;
type SalesMisaPayload = Parameters<typeof saveSalesMisaSettings>[1];

/** Một công ty MISA: cấu hình phiếu nhập và bán hàng ghép lại; thiếu quyền phần nào thì phần đó trống. */
export interface MisaConnection {
  key: string;
  name: string;
  configured: boolean;
  canEdit: boolean;
  branchId: string | null;
  branches: { id: string; name: string }[];
  accounts: { number: string; name: string }[];
  inbound?: InboundMisaConnectionSettings;
  sales?: SalesMisaConnection;
}

export function mergeConnections(
  inbound: InboundMisaConnectionSettings[],
  sales: SalesMisaConnection[],
): MisaConnection[] {
  const keys = [...new Set([...inbound, ...sales].map((row) => row.key))];
  return keys.map((key) => {
    const receipt = inbound.find((row) => row.key === key);
    const voucher = sales.find((row) => row.key === key);
    const base = (receipt ?? voucher)!;
    const branches = base.branches;
    // Chi nhánh không còn trong danh mục MISA thì phải chọn lại.
    const branchId =
      [receipt?.branch_id, voucher?.branch_id].find((id) =>
        branches.some((row) => row.id === id),
      ) ?? null;
    return {
      key,
      name: base.name,
      configured: base.configured,
      canEdit: Boolean(receipt?.can_edit || voucher?.can_edit),
      branchId,
      branches,
      accounts: base.accounts ?? [],
      inbound: receipt,
      sales: voucher,
    };
  });
}

/** Tài khoản MISA không có hoặc là tài khoản tổng hợp; chưa đọc được danh mục thì không kết luận. */
export function isUnusableAccount(
  accounts: MisaConnection["accounts"],
  number: string,
) {
  return (
    accounts.length > 0 && !accounts.some((row) => row.number === number.trim())
  );
}

/** Số mục phải chọn trước khi gửi được: chi nhánh, kho MISA, tài khoản. */
export function settingsToReview(connection: MisaConnection) {
  const { inbound, sales, accounts } = connection;
  const numbers = [
    ...(inbound ? INBOUND_ACCOUNT_FIELDS.map((field) => inbound[field]) : []),
    ...(sales ? SALES_MISA_ACCOUNT_FIELDS.map((field) => sales[field]) : []),
  ];
  return (
    (connection.branchId ? 0 : 1) +
    // Kho MISA đã chọn nhưng không còn trong danh mục cũng phải chọn lại.
    (inbound?.warehouses.filter(
      (row) => !inbound.stocks.some((stock) => stock.code === row.stock_code),
    ).length ?? 0) +
    numbers.filter((number) => isUnusableAccount(accounts, number)).length
  );
}

export function inboundPayload(
  row: InboundMisaConnectionSettings,
): InboundMisaSettingsPayload {
  return {
    version: row.version,
    enabled: row.enabled,
    debit_account: row.debit_account,
    credit_account: row.credit_account,
    vat_account: row.vat_account,
    default_vat_rate: row.default_vat_rate,
    branch_id: row.branch_id,
    purchase_purpose_id: row.purchase_purpose_id,
    warehouse_stocks: row.warehouses.map((warehouse) => ({
      warehouse_id: warehouse.id,
      stock_code: warehouse.stock_code || null,
    })),
  };
}

export function salesPayload(row: SalesMisaConnection): SalesMisaPayload {
  return {
    version: row.version,
    enabled: row.enabled,
    branch_id: row.branch_id,
    receivable_account: row.receivable_account,
    revenue_account: row.revenue_account,
    vat_account: row.vat_account,
    discount_account: row.discount_account,
    cost_account: row.cost_account,
    stock_account: row.stock_account,
  };
}
