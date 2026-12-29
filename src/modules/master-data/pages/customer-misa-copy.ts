/** Chữ của danh sách "Khách hàng MISA chưa đồng bộ" và các hộp thêm, liên kết từ danh sách này. */
import { useLanguageStore } from "@/shared/i18n/language.store";
import { usePartnerParty } from "@/modules/master-data/components/customer/partner-party";
import { SUPPLIER_MISA_COPY } from "./supplier-copy";

const vi = {
  open: "Chưa đồng bộ",
  openHint: "Khách có trên MISA nhưng chưa có trên WMS",
  title: "Khách hàng MISA chưa đồng bộ",
  back: "Danh sách khách hàng",
  importButton: "Thêm vào WMS",
  search: "Tìm khách MISA chưa đồng bộ",
  searchPlaceholder: "Tìm mã, tên, mã số thuế...",
  filters: "Tìm kiếm và lọc khách MISA chưa đồng bộ",
  group: "Nhóm",
  noGroup: "Không có nhóm",
  tracked: "Đang theo dõi",
  untracked: "Ngừng theo dõi",
  colCode: "Mã MISA",
  onWms: "Đã có trên WMS, chưa liên kết",
  add: "Thêm",
  link: "Liên kết",
  selectPage: "Chọn mọi khách trên trang",
  select: "Chọn",
  selected: (n: string) => `Đã chọn ${n}`,
  selectAll: "Chọn tất cả các trang",
  selectingAll: "Đang chọn...",
  clearSelection: "Bỏ chọn",
  unit: "khách",
  error: "Không tải được danh sách khách MISA chưa đồng bộ",
  loading: "Đang tải khách MISA...",
  empty: "Mọi khách trên MISA đã có trên WMS",
  emptyHelp: "Bấm Đồng bộ MISA để lấy khách mới từ MISA.",

  importTitle: (n: string) => `Thêm ${n} khách hàng vào WMS`,
  importText:
    "Mã, tên, mã số thuế, địa chỉ, liên hệ, nhóm và công nợ lấy theo MISA. Khách được liên kết với MISA ngay khi thêm.",
  importUntracked: (n: string) =>
    `${n} khách MISA đã ngừng theo dõi sẽ được thêm ở trạng thái Ngừng sử dụng.`,
  importInvalid: (n: string) =>
    `${n} khách có dữ liệu trên MISA chưa đúng định dạng.`,
  importInvalidHelp: "Khách vẫn được thêm, ô sai để trống:",
  importAction: (n: string) => `Thêm ${n} khách`,
  importing: (done: string, total: string) => `Đang thêm ${done}/${total}...`,
  imported: (n: string) => `Đã thêm ${n} khách hàng`,
  importedHelp: "Các khách này đã được liên kết với MISA.",
  notImported: (n: string) => `${n} khách chưa thêm được`,
  failed: "Chưa thêm được",
  incomplete: "Đã thêm, cần bổ sung",
  leftBlank: "Để trống vì chưa đúng định dạng:",
  stopped: "Bị dừng giữa chừng, chưa xử lý hết các khách đã chọn.",
  stoppedHelp:
    "Khách nào còn trong danh sách chưa đồng bộ thì chọn và thêm lại.",
  seeCustomers: "Xem danh sách khách hàng",
  fields: {
    tax_code: "mã số thuế",
    phone: "số điện thoại",
    landline: "điện thoại cố định",
    credit_days: "số ngày được nợ",
    credit_limit: "số nợ tối đa",
  } as Record<string, string>,

  linkTitle: (code: string) => `Liên kết ${code} với MISA`,
  linkText:
    "WMS đã có khách mã này. Liên kết chỉ nối hai khách với nhau, thông tin trên WMS giữ nguyên.",
  linkReplace: (names: string) =>
    `Khách này đang liên kết với một khách khác trên MISA ${names}. Liên kết mới sẽ thay liên kết đó.`,
  field: "Thông tin",
  onWmsColumn: "Trên WMS",
  onMisaColumn: "Trên MISA",
  linked: "Đã liên kết với MISA",
  linkLoading: "Đang tải khách trên WMS...",
  linkLoadError: "Không tải được khách trên WMS",
};
export type CustomerMisaCopy = typeof vi;

const en: CustomerMisaCopy = {
  open: "Not synced",
  openHint: "Customers on MISA that are not on WMS yet",
  title: "MISA customers not synced",
  back: "Customer list",
  importButton: "Add to WMS",
  search: "Search MISA customers not synced",
  searchPlaceholder: "Search code, name, tax code...",
  filters: "Search and filter MISA customers not synced",
  group: "Group",
  noGroup: "No group",
  tracked: "Tracked",
  untracked: "Not tracked",
  colCode: "MISA code",
  onWms: "Already on WMS, not linked",
  add: "Add",
  link: "Link",
  selectPage: "Select every customer on this page",
  select: "Select",
  selected: (n) => `${n} selected`,
  selectAll: "Select all pages",
  selectingAll: "Selecting...",
  clearSelection: "Clear selection",
  unit: "customers",
  error: "Could not load MISA customers",
  loading: "Loading MISA customers...",
  empty: "Every MISA customer is on WMS",
  emptyHelp: "Use Sync MISA to get new customers from MISA.",

  importTitle: (n) => `Add ${n} customers to WMS`,
  importText:
    "Code, name, tax code, address, contact, group and credit terms come from MISA. Customers are linked to MISA as they are added.",
  importUntracked: (n) =>
    `${n} customers no longer tracked on MISA will be added as Not in use.`,
  importInvalid: (n) => `${n} customers have data on MISA in the wrong format.`,
  importInvalidHelp: "They are still added, with these fields left blank:",
  importAction: (n) => `Add ${n} customers`,
  importing: (done, total) => `Adding ${done}/${total}...`,
  imported: (n) => `Added ${n} customers`,
  importedHelp: "They are linked to MISA.",
  notImported: (n) => `${n} customers were not added`,
  failed: "Not added",
  incomplete: "Added, needs more information",
  leftBlank: "Left blank because of the wrong format:",
  stopped: "Stopped partway, not every selected customer was processed.",
  stoppedHelp:
    "Select and add again any customer still in the not synced list.",
  seeCustomers: "View customer list",
  fields: {
    tax_code: "tax code",
    phone: "phone number",
    landline: "landline",
    credit_days: "credit days",
    credit_limit: "credit limit",
  },

  linkTitle: (code) => `Link ${code} to MISA`,
  linkText:
    "WMS already has a customer with this code. Linking only connects the two, the WMS details stay the same.",
  linkReplace: (names) =>
    `This customer is linked to another customer on MISA ${names}. The new link will replace it.`,
  field: "Detail",
  onWmsColumn: "On WMS",
  onMisaColumn: "On MISA",
  linked: "Linked to MISA",
  linkLoading: "Loading the WMS customer...",
  linkLoadError: "Could not load the WMS customer",
};

const zh: CustomerMisaCopy = {
  open: "未同步",
  openHint: "MISA 上有但 WMS 上还没有的客户",
  title: "未同步的 MISA 客户",
  back: "客户列表",
  importButton: "添加到 WMS",
  search: "搜索未同步的 MISA 客户",
  searchPlaceholder: "搜索编码、名称、税号...",
  filters: "搜索和筛选未同步的 MISA 客户",
  group: "分组",
  noGroup: "无分组",
  tracked: "跟踪中",
  untracked: "已停止跟踪",
  colCode: "MISA 编码",
  onWms: "WMS 上已有，尚未关联",
  add: "添加",
  link: "关联",
  selectPage: "选择本页所有客户",
  select: "选择",
  selected: (n) => `已选 ${n}`,
  selectAll: "选择所有页",
  selectingAll: "正在选择...",
  clearSelection: "取消选择",
  unit: "个客户",
  error: "无法加载未同步的 MISA 客户",
  loading: "正在加载 MISA 客户...",
  empty: "MISA 上的客户都已在 WMS 上",
  emptyHelp: "点击同步 MISA 获取新客户。",

  importTitle: (n) => `将 ${n} 个客户添加到 WMS`,
  importText:
    "编码、名称、税号、地址、联系人、分组和欠款条件取自 MISA。添加后客户即与 MISA 关联。",
  importUntracked: (n) => `${n} 个 MISA 已停止跟踪的客户将以停用状态添加。`,
  importInvalid: (n) => `${n} 个客户在 MISA 上的数据格式不正确。`,
  importInvalidHelp: "客户仍会添加，以下字段留空：",
  importAction: (n) => `添加 ${n} 个客户`,
  importing: (done, total) => `正在添加 ${done}/${total}...`,
  imported: (n) => `已添加 ${n} 个客户`,
  importedHelp: "这些客户已与 MISA 关联。",
  notImported: (n) => `${n} 个客户未能添加`,
  failed: "未能添加",
  incomplete: "已添加，需要补充",
  leftBlank: "因格式不正确而留空：",
  stopped: "中途停止，所选客户未全部处理。",
  stoppedHelp: "仍在未同步列表中的客户，请重新选择并添加。",
  seeCustomers: "查看客户列表",
  fields: {
    tax_code: "税号",
    phone: "电话号码",
    landline: "固定电话",
    credit_days: "欠款天数",
    credit_limit: "欠款限额",
  },

  linkTitle: (code) => `将 ${code} 与 MISA 关联`,
  linkText: "WMS 上已有此编码的客户。关联只连接两者，WMS 上的信息保持不变。",
  linkReplace: (names) =>
    `该客户已与 MISA ${names} 上的另一客户关联。新的关联将替换它。`,
  field: "信息",
  onWmsColumn: "WMS",
  onMisaColumn: "MISA",
  linked: "已与 MISA 关联",
  linkLoading: "正在加载 WMS 客户...",
  linkLoadError: "无法加载 WMS 客户",
};

const COPY = { vi, en, zh };
const SUPPLIER = {
  vi: { ...vi, ...SUPPLIER_MISA_COPY.vi },
  en: { ...en, ...SUPPLIER_MISA_COPY.en },
  zh: { ...zh, ...SUPPLIER_MISA_COPY.zh },
};

export function useCustomerMisaCopy(): CustomerMisaCopy {
  const language = useLanguageStore((state) => state.language);
  return (usePartnerParty().role === "supplier" ? SUPPLIER : COPY)[language];
}
