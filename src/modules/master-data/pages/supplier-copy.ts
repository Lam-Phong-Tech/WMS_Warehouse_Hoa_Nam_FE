/**
 * Chữ riêng của danh mục Nhà cung cấp, ghi đè lên bộ chữ Khách hàng (customer-copy,
 * customer-misa-copy). Câu không nhắc tới khách hàng thì dùng chung, không lặp lại ở đây.
 */
import type { CustomerCopy } from "./customer-copy";
import type { CustomerMisaCopy } from "./customer-misa-copy";

const vi = {
  title: "Danh sách nhà cung cấp",
  create: "Thêm nhà cung cấp",
  edit: "Sửa nhà cung cấp",
  search: "Tìm nhà cung cấp",
  filters: "Tìm kiếm và lọc nhà cung cấp",
  colCode: "Mã NCC",
  colName: "Tên nhà cung cấp",
  otherTag: "KH",
  otherTagHint: "Nhà cung cấp này cũng là khách hàng",
  denied: "Bạn không có quyền xem danh sách nhà cung cấp.",
  error: "Không tải được danh sách nhà cung cấp",
  loading: "Đang tải nhà cung cấp...",
  empty: "Chưa có nhà cung cấp",
  emptyHelp: "Thêm nhà cung cấp để dùng khi lập phiếu nhập kho.",
  noResults: "Không tìm thấy nhà cung cấp phù hợp",
  unit: "nhà cung cấp",
  pageSize: "Số nhà cung cấp mỗi trang",
  created: "Đã thêm nhà cung cấp",
  updated: "Đã cập nhật nhà cung cấp",
  syncUnlinked: "nhà cung cấp MISA chưa có trên WMS",
  isOther: "Là khách hàng",
  loadingForm: "Đang tải hồ sơ nhà cung cấp...",
  loadFormError: "Không tải được hồ sơ nhà cung cấp",
  deactivateTitle: "Ngừng sử dụng nhà cung cấp?",
  deactivateText:
    "Nhà cung cấp này sẽ không còn hiện khi lập phiếu mới. Phiếu cũ và báo cáo giữ nguyên.",
  stale:
    "Nhà cung cấp vừa được người khác sửa. Đóng form và mở lại để lấy dữ liệu mới, nội dung bạn vừa nhập chưa được lưu.",
  ambiguous:
    "Chưa biết nhà cung cấp đã được thêm hay chưa vì mất kết nối. Đóng form và kiểm tra danh sách trước khi thêm lại.",
  code: "Mã nhà cung cấp",
  name: "Tên nhà cung cấp",
  group: "Nhóm nhà cung cấp",
  addGroup: "Thêm nhóm nhà cung cấp",
  salesUser: "Nhân viên mua hàng",
  internalText:
    "Đánh dấu khi đây là đơn vị thuộc nội bộ công ty, không phải nhà cung cấp bên ngoài.",
  sameAddress: "Giống địa chỉ nhà cung cấp",
  noCustomerAddress: "Chưa nhập địa chỉ nhà cung cấp",
  stripPromptEdit:
    "Chưa liên kết. Chọn nhà cung cấp tương ứng trên MISA để gửi được chứng từ.",
  stripMissing: "Nhà cung cấp này đã bị xóa trên MISA:",
  linkThis: "Liên kết nhà cung cấp này",
  pickerTitle: "Lấy từ MISA: Nhà cung cấp",
  pickerSearch: "Tìm nhà cung cấp trên MISA",
  pickerEmpty: "Không tìm thấy nhà cung cấp phù hợp.",
  pickerNeverSynced:
    "Chưa có dữ liệu nhà cung cấp từ MISA. Bấm “Đồng bộ MISA” ở danh sách rồi thử lại.",
  joined: "Đã có:",
  taxNotOnMisa: "MISA chưa có nhà cung cấp dùng mã số thuế này.",
  taxUsed: (code: string) => `Đã có nhà cung cấp ${code} dùng mã số thuế này.`,
  errCode: "Nhập mã nhà cung cấp.",
  errName: "Nhập tên nhà cung cấp.",
} satisfies Partial<CustomerCopy>;

const en: typeof vi = {
  title: "Supplier list",
  create: "Add supplier",
  edit: "Edit supplier",
  search: "Search suppliers",
  filters: "Search and filter suppliers",
  colCode: "Supplier code",
  colName: "Supplier name",
  otherTag: "Customer",
  otherTagHint: "This supplier is also a customer",
  denied: "You do not have permission to view suppliers.",
  error: "Unable to load suppliers",
  loading: "Loading suppliers...",
  empty: "No suppliers yet",
  emptyHelp: "Add a supplier to use it on receipt documents.",
  noResults: "No matching suppliers",
  unit: "suppliers",
  pageSize: "Suppliers per page",
  created: "Supplier added",
  updated: "Supplier updated",
  syncUnlinked: "MISA suppliers not in WMS",
  isOther: "Is a customer",
  loadingForm: "Loading supplier...",
  loadFormError: "Unable to load the supplier",
  deactivateTitle: "Stop using this supplier?",
  deactivateText:
    "This supplier will no longer appear on new documents. Existing documents and reports stay unchanged.",
  stale:
    "Someone else has just edited this supplier. Close the form and open it again to get the latest data. What you typed has not been saved.",
  ambiguous:
    "The connection was lost, so it is unclear whether the supplier was added. Close the form and check the list before adding it again.",
  code: "Supplier code",
  name: "Supplier name",
  group: "Supplier group",
  addGroup: "Add supplier group",
  salesUser: "Purchasing staff",
  internalText:
    "Tick this when the party belongs to the company and is not an outside supplier.",
  sameAddress: "Same as the supplier address",
  noCustomerAddress: "The supplier address is empty",
  stripPromptEdit:
    "Not linked. Choose the matching supplier on MISA to be able to send vouchers.",
  stripMissing: "This supplier has been deleted on MISA:",
  linkThis: "Link this supplier",
  pickerTitle: "Pick from MISA: Suppliers",
  pickerSearch: "Search suppliers on MISA",
  pickerEmpty: "No matching suppliers.",
  pickerNeverSynced:
    "There is no supplier data from MISA yet. Use “Sync MISA” on the list, then try again.",
  joined: "Already on WMS:",
  taxNotOnMisa: "No MISA supplier uses this tax code.",
  taxUsed: (code) => `Supplier ${code} already uses this tax code.`,
  errCode: "Enter the supplier code.",
  errName: "Enter the supplier name.",
};

const zh: typeof vi = {
  title: "供应商列表",
  create: "添加供应商",
  edit: "编辑供应商",
  search: "搜索供应商",
  filters: "搜索和筛选供应商",
  colCode: "供应商编码",
  colName: "供应商名称",
  otherTag: "客户",
  otherTagHint: "该供应商同时是客户",
  denied: "您没有查看供应商列表的权限。",
  error: "无法加载供应商列表",
  loading: "正在加载供应商...",
  empty: "暂无供应商",
  emptyHelp: "添加供应商后即可在入库单中使用。",
  noResults: "未找到符合条件的供应商",
  unit: "个供应商",
  pageSize: "每页供应商数",
  created: "已添加供应商",
  updated: "已更新供应商",
  syncUnlinked: "MISA 供应商尚未在 WMS 中",
  isOther: "同时是客户",
  loadingForm: "正在加载供应商资料...",
  loadFormError: "无法加载供应商资料",
  deactivateTitle: "停用该供应商？",
  deactivateText: "新单据中将不再显示该供应商。已有单据和报表保持不变。",
  stale:
    "该供应商刚被其他人修改。请关闭表单并重新打开以获取最新数据，您刚输入的内容尚未保存。",
  ambiguous:
    "连接已中断，无法确认供应商是否已添加。请关闭表单并检查列表后再重新添加。",
  code: "供应商编码",
  name: "供应商名称",
  group: "供应商分组",
  addGroup: "添加供应商分组",
  salesUser: "采购人员",
  internalText: "当该对象属于公司内部而非外部供应商时勾选。",
  sameAddress: "与供应商地址相同",
  noCustomerAddress: "尚未输入供应商地址",
  stripPromptEdit: "尚未关联。请选择 MISA 中对应的供应商，以便发送凭证。",
  stripMissing: "该供应商已在 MISA 中删除：",
  linkThis: "关联此供应商",
  pickerTitle: "从 MISA 获取：供应商",
  pickerSearch: "搜索 MISA 供应商",
  pickerEmpty: "未找到符合条件的供应商。",
  pickerNeverSynced:
    "尚无 MISA 供应商数据。请在列表中点击“同步 MISA”，然后重试。",
  joined: "WMS 已有：",
  taxNotOnMisa: "MISA 中没有使用此税号的供应商。",
  taxUsed: (code) => `供应商 ${code} 已使用此税号。`,
  errCode: "请输入供应商编码。",
  errName: "请输入供应商名称。",
};

export const SUPPLIER_COPY = { vi, en, zh };

const misaVi = {
  openHint: "Nhà cung cấp có trên MISA nhưng chưa có trên WMS",
  title: "Nhà cung cấp MISA chưa đồng bộ",
  back: "Danh sách nhà cung cấp",
  search: "Tìm nhà cung cấp MISA chưa đồng bộ",
  filters: "Tìm kiếm và lọc nhà cung cấp MISA chưa đồng bộ",
  selectPage: "Chọn mọi nhà cung cấp trên trang",
  unit: "nhà cung cấp",
  error: "Không tải được danh sách nhà cung cấp MISA chưa đồng bộ",
  loading: "Đang tải nhà cung cấp MISA...",
  empty: "Mọi nhà cung cấp trên MISA đã có trên WMS",
  emptyHelp: "Bấm Đồng bộ MISA để lấy nhà cung cấp mới từ MISA.",
  importTitle: (n: string) => `Thêm ${n} nhà cung cấp vào WMS`,
  importText:
    "Mã, tên, mã số thuế, địa chỉ, liên hệ, nhóm và công nợ lấy theo MISA. Nhà cung cấp được liên kết với MISA ngay khi thêm.",
  importUntracked: (n: string) =>
    `${n} nhà cung cấp MISA đã ngừng theo dõi sẽ được thêm ở trạng thái Ngừng sử dụng.`,
  importInvalid: (n: string) =>
    `${n} nhà cung cấp có dữ liệu trên MISA chưa đúng định dạng.`,
  importInvalidHelp: "Nhà cung cấp vẫn được thêm, ô sai để trống:",
  importAction: (n: string) => `Thêm ${n} nhà cung cấp`,
  imported: (n: string) => `Đã thêm ${n} nhà cung cấp`,
  importedHelp: "Các nhà cung cấp này đã được liên kết với MISA.",
  notImported: (n: string) => `${n} nhà cung cấp chưa thêm được`,
  stopped: "Bị dừng giữa chừng, chưa xử lý hết các nhà cung cấp đã chọn.",
  stoppedHelp:
    "Nhà cung cấp nào còn trong danh sách chưa đồng bộ thì chọn và thêm lại.",
  seeCustomers: "Xem danh sách nhà cung cấp",
  linkText:
    "WMS đã có nhà cung cấp này. Liên kết chỉ nối hai bên với nhau, thông tin trên WMS giữ nguyên.",
  linkReplace: (names: string) =>
    `Nhà cung cấp này đang liên kết với một nhà cung cấp khác trên MISA ${names}. Liên kết mới sẽ thay liên kết đó.`,
  linkLoading: "Đang tải nhà cung cấp trên WMS...",
  linkLoadError: "Không tải được nhà cung cấp trên WMS",
} satisfies Partial<CustomerMisaCopy>;

const misaEn: typeof misaVi = {
  openHint: "Suppliers on MISA that are not on WMS yet",
  title: "MISA suppliers not synced",
  back: "Supplier list",
  search: "Search MISA suppliers not synced",
  filters: "Search and filter MISA suppliers not synced",
  selectPage: "Select every supplier on this page",
  unit: "suppliers",
  error: "Could not load MISA suppliers",
  loading: "Loading MISA suppliers...",
  empty: "Every MISA supplier is on WMS",
  emptyHelp: "Use Sync MISA to get new suppliers from MISA.",
  importTitle: (n) => `Add ${n} suppliers to WMS`,
  importText:
    "Code, name, tax code, address, contact, group and credit terms come from MISA. Suppliers are linked to MISA as they are added.",
  importUntracked: (n) =>
    `${n} suppliers no longer tracked on MISA will be added as Not in use.`,
  importInvalid: (n) => `${n} suppliers have data on MISA in the wrong format.`,
  importInvalidHelp: "They are still added, with these fields left blank:",
  importAction: (n) => `Add ${n} suppliers`,
  imported: (n) => `Added ${n} suppliers`,
  importedHelp: "They are linked to MISA.",
  notImported: (n) => `${n} suppliers were not added`,
  stopped: "Stopped partway, not every selected supplier was processed.",
  stoppedHelp:
    "Select and add again any supplier still in the not synced list.",
  seeCustomers: "View supplier list",
  linkText:
    "WMS already has this supplier. Linking only connects the two, the WMS details stay the same.",
  linkReplace: (names) =>
    `This supplier is linked to another supplier on MISA ${names}. The new link will replace it.`,
  linkLoading: "Loading the WMS supplier...",
  linkLoadError: "Could not load the WMS supplier",
};

const misaZh: typeof misaVi = {
  openHint: "MISA 上有但 WMS 上还没有的供应商",
  title: "未同步的 MISA 供应商",
  back: "供应商列表",
  search: "搜索未同步的 MISA 供应商",
  filters: "搜索和筛选未同步的 MISA 供应商",
  selectPage: "选择本页所有供应商",
  unit: "个供应商",
  error: "无法加载未同步的 MISA 供应商",
  loading: "正在加载 MISA 供应商...",
  empty: "MISA 上的供应商都已在 WMS 上",
  emptyHelp: "点击同步 MISA 获取新供应商。",
  importTitle: (n) => `将 ${n} 个供应商添加到 WMS`,
  importText:
    "编码、名称、税号、地址、联系人、分组和欠款条件取自 MISA。添加后供应商即与 MISA 关联。",
  importUntracked: (n) => `${n} 个 MISA 已停止跟踪的供应商将以停用状态添加。`,
  importInvalid: (n) => `${n} 个供应商在 MISA 上的数据格式不正确。`,
  importInvalidHelp: "供应商仍会添加，以下字段留空：",
  importAction: (n) => `添加 ${n} 个供应商`,
  imported: (n) => `已添加 ${n} 个供应商`,
  importedHelp: "这些供应商已与 MISA 关联。",
  notImported: (n) => `${n} 个供应商未能添加`,
  stopped: "中途停止，所选供应商未全部处理。",
  stoppedHelp: "仍在未同步列表中的供应商，请重新选择并添加。",
  seeCustomers: "查看供应商列表",
  linkText: "WMS 上已有此供应商。关联只连接两者，WMS 上的信息保持不变。",
  linkReplace: (names) =>
    `该供应商已与 MISA ${names} 上的另一供应商关联。新的关联将替换它。`,
  linkLoading: "正在加载 WMS 供应商...",
  linkLoadError: "无法加载 WMS 供应商",
};

export const SUPPLIER_MISA_COPY = { vi: misaVi, en: misaEn, zh: misaZh };
