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
  "agency.view": "Xem khách hàng",
  "agency.manage": "Quản lý khách hàng",
  "audit_log.view": "Xem nhật ký hoạt động",
  "audit_log.view_all": "Xem nhật ký của mọi phân hệ",
  "catalog.view": "Xem danh mục",
  "catalog.manage": "Quản lý danh mục",
  "container.view": "Xem vật chứa",
  "container.manage": "Quản lý vật chứa",
  "iam.permission.view": "Xem danh mục quyền",
  "iam.role.view": "Xem vai trò",
  "iam.role.manage": "Quản lý vai trò và quyền",
  "iam.user.view": "Xem nhân viên",
  "iam.user.manage": "Quản lý nhân viên và gán vai trò",
  "inventory.reversal.post": "Ghi sổ điều chỉnh, đảo bút toán",
  "item_instance.view": "Xem mặt hàng",
  "item_instance.manage": "Quản lý mặt hàng",
  "packing_label.preview": "Xem trước nhãn đóng gói",
  "packing_label.ready": "Chốt nhãn để in",
  "packing_label.reprint": "In lại nhãn sau khi hoàn tất",
  "physical_code.create": "Cấp mã Barcode/QR mới",
  "physical_code.assign_rfid": "Gán hoặc thu hồi mã RFID",
  "putaway.view": "Xem tác vụ xếp khay",
  "putaway.manage": "Tạo, xác nhận, hủy tác vụ xếp khay",
  "sku.view": "Xem SKU, sản phẩm",
  "supplier.view": "Xem nhà cung cấp",
  "supplier.create": "Thêm nhà cung cấp",
  "supplier.update": "Sửa nhà cung cấp",
  "scan.inbound": "Quét mã nhập kho",
  "scan.outbound": "Quét mã xuất kho",
  "scan.warranty": "Quét mã bảo hành",
  "scan.classify": "Phân loại lượt quét",
  "scan.execute": "Phân loại lô quét",
  "warranty.manage": "Quản lý phiếu bảo hành",
  "warranty.view": "Xem phiếu bảo hành",
  "warranty.component_issue": "Xuất linh kiện bảo hành",
  "warranty.temp_only": "Tiếp nhận tạm thời",
  "warranty.pii.view": "Xem thông tin cá nhân của khách",
  "warranty.pii.export": "Xuất thông tin cá nhân của khách",
  "outbound.view": "Xem chứng từ xuất kho",
  "outbound.import": "Nhập yêu cầu xuất từ Excel",
  "outbound.scan": "Quét mã xuất kho",
  "outbound.post": "Hoàn tất xuất kho",
  "outbound.cancel": "Hủy phiếu xuất nháp",
  "outbound.request.import": "Nhập yêu cầu xuất",
  "outbound.request.confirm": "Xác nhận yêu cầu xuất",
  "outbound.request.manual_create": "Tạo yêu cầu xuất thủ công",
  // Tên BE của ba mã này là ghi chú kỹ thuật ("FE alias cho…").
  "inbound.post": "Hoàn tất nhập kho",
  "inventory.trace": "Quét và truy vết hàng hóa",
  "sku.manage": "Quản lý SKU, sản phẩm",
  "report.view": "Xem dữ liệu báo cáo",
  "report.export": "Xuất dữ liệu báo cáo",
  "report.consolidated.view": "Báo cáo tổng hợp nhiều kho",
  "report.inventory_flow.view": "Báo cáo nhập kho",
  "report.outbound_flow.view": "Báo cáo xuất kho",
  "report.stock_reconcile.view": "Báo cáo tồn kho & đối soát",
  "report.traceability.view": "Báo cáo truy vết hàng hóa",
  "report.import_quality.view": "Báo cáo nhập dữ liệu & lỗi dữ liệu",
  "report.packing_label.view": "Báo cáo nhãn đóng gói",
  "report.warranty.view": "Báo cáo bảo hành & linh kiện",
  "report.recipient.view": "Báo cáo xuất theo người nhận",
  "report.io_history.view": "Báo cáo lịch sử nhập – xuất kho",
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
