import type { MessageKey } from "@/shared/i18n/messages";
import type { TranslateFn } from "@/shared/i18n/useT";
import type { IamPermission } from "../types/iam.types";

/** Tên và nhóm quyền dễ đọc, dùng chung cho Vai trò & quyền và Chi tiết nhân viên. */
type PermissionName = Pick<IamPermission, "permission_key" | "permission_name">;

const PERMISSION_MODULE_KEYS: Record<string, MessageKey> = {
  iam: "iam.permissionModule.iam",
  sku: "iam.permissionModule.sku",
  catalog: "iam.permissionModule.catalog",
  supplier: "iam.permissionModule.supplier",
  inbound: "iam.permissionModule.inbound",
  outbound: "iam.permissionModule.outbound",
  inventory: "iam.permissionModule.inventory",
  warranty: "iam.permissionModule.warranty",
  report: "iam.permissionModule.report",
  reports: "iam.permissionModule.report",
  pv: "iam.permissionModule.pv",
  audit: "iam.permissionModule.audit",
  container: "iam.permissionModule.container",
  putaway: "iam.permissionModule.putaway",
  component: "iam.permissionModule.component",
  label: "iam.permissionModule.label",
  scan: "iam.permissionModule.scan",
  warehouse: "iam.permissionModule.warehouse",
  agency: "iam.permissionModule.agency",
  system: "iam.permissionModule.system",
};

/** RFID là từ viết tắt kỹ thuật — không dịch. */
const PERMISSION_MODULE_LITERALS: Record<string, string> = { rfid: "RFID" };

function permissionModuleLabel(
  module: string,
  t: TranslateFn,
): string | undefined {
  const key = PERMISSION_MODULE_KEYS[module];
  if (key) return t(key);
  return PERMISSION_MODULE_LITERALS[module];
}

const PERMISSION_ACTION_KEYS: Record<string, MessageKey> = {
  view: "iam.permissionAction.view",
  manage: "iam.permissionAction.manage",
  create: "iam.permissionAction.create",
  update: "iam.permissionAction.update",
  delete: "iam.permissionAction.remove",
  scan: "iam.permissionAction.scan",
  post: "iam.permissionAction.post",
  cancel: "iam.permissionAction.cancel",
  import: "iam.permissionAction.import",
  export: "iam.permissionAction.export",
  trace: "iam.permissionAction.trace",
  publish: "iam.permissionAction.publish",
  issue: "iam.permissionAction.issue",
  approve: "iam.permissionAction.approve",
  pii: "iam.permissionAction.pii",
};

/**
 * Nhãn tiếng Việt cho các mã có tên BE trùng nhau hoặc tên kỹ thuật quá ngắn.
 *
 * `permission_name` là nguồn chính (xem hàm bên dưới), nhưng các mã alias
 * `scan.*` / `warranty.*` / `outbound.request.*` thường mang tên cũ giống nhau
 * nên ma trận IAM không phân biệt được chức năng. Override đúng các nhóm này;
 * mã mới thêm chỉ cần đặt `permission_name` rõ nghĩa là đủ.
 */
const PERMISSION_LABEL_OVERRIDES_VI: Record<string, string> = {
  "scan.inbound": "Quét mã nhập kho",
  "scan.outbound": "Quét mã xuất kho",
  "scan.warranty": "Quét mã bảo hành",
  "scan.classify": "Phân loại lượt quét",
  "scan.execute": "Phân loại lô quét",
  "warranty.manage": "Quản lý case bảo hành",
  "warranty.view": "Xem case bảo hành",
  "warranty.component_issue": "Xuất linh kiện bảo hành",
  "warranty.temp_only": "Tiếp nhận tạm thời bảo hành",
  "warranty.pii.view": "Xem PII bảo hành",
  "warranty.pii.export": "Xuất PII bảo hành",
  "outbound.view": "Xem chứng từ xuất kho",
  "outbound.import": "Nhập yêu cầu xuất từ Excel",
  "outbound.scan": "Quét mã xuất kho",
  "outbound.post": "Hoàn tất xuất kho",
  "outbound.cancel": "Hủy phiếu xuất nháp",
  "outbound.request.import": "Nhập yêu cầu xuất (Annex C)",
  "outbound.request.confirm": "Xác nhận yêu cầu xuất",
  "outbound.request.manual_create": "Tạo yêu cầu xuất thủ công",
  // Tên BE của ba mã này là ghi chú kỹ thuật ("FE alias cho…").
  "inbound.post": "Hoàn tất nhập kho",
  "inventory.trace": "Quét và truy vết hàng hóa",
  "sku.manage": "Quản lý SKU/sản phẩm",
  "report.view": "Xem dữ liệu báo cáo",
  "report.export": "Xuất dữ liệu báo cáo",
  "report.inventory_flow.view": "Xem báo cáo nhập kho (RPT-01)",
  "report.outbound_flow.view": "Xem báo cáo xuất kho (RPT-01B)",
  "report.stock_reconcile.view": "Xem báo cáo tồn kho & đối soát (RPT-02)",
  "report.traceability.view": "Xem báo cáo truy vết hàng hóa (RPT-03)",
  "report.import_quality.view":
    "Xem báo cáo nhập dữ liệu / đối chiếu & lỗi dữ liệu (RPT-04)",
  "report.packing_label.view": "Xem báo cáo nhãn đóng gói (RPT-05)",
  "report.warranty.view": "Xem báo cáo bảo hành & linh kiện (RPT-06)",
  "report.recipient.view": "Xem báo cáo xuất theo người nhận / đại lý (RPT-07)",
  "report.io_history.view": "Xem báo cáo lịch sử nhập – xuất kho (RPT-08)",
};

export function permissionGroup(
  permission: PermissionName,
  t: TranslateFn,
): string {
  if (permission.permission_name.toLowerCase().startsWith("legacy")) {
    return t("iam.role.legacyGroup");
  }
  const [module] = permission.permission_key.split(".");
  return permissionModuleLabel(module, t) ?? t("iam.role.otherGroup");
}

export function permissionLabel(
  permission: PermissionName,
  t: TranslateFn,
  language: "vi" | "en" | "zh",
): string {
  if (language === "vi") {
    const override = PERMISSION_LABEL_OVERRIDES_VI[permission.permission_key];
    if (override) return override;
    // Tên BE là nguồn mô tả đầy đủ nhất; chỉ bỏ qua khi nó là nhãn rỗng/chung
    // chung để không lặp lại đúng câu "Nghiệp vụ" cho nhiều quyền.
    const canonical = permission.permission_name.trim();
    if (
      canonical &&
      !/^(nghiệp vụ|chức năng|quyền|quét mã|báo cáo)$/i.test(canonical)
    ) {
      return canonical;
    }
  }
  const parts = permission.permission_key.split(".").filter(Boolean);
  const module =
    permissionModuleLabel(parts[0], t) ?? t("iam.role.fallbackModule");
  const actionKey = [...parts]
    .reverse()
    .map((part) => PERMISSION_ACTION_KEYS[part])
    .find(Boolean);
  const action = actionKey ? t(actionKey) : t("iam.role.fallbackAction");
  return t("iam.role.permissionLabel", { action, module });
}
