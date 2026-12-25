import type { InboundMisaAccounting, InboundMisaListState } from "./misa";

export * from "./misa";

export type InboundStatus = "DRAFT" | "SCANNING" | "POSTED" | "CANCELLED";

export interface InboundSupplier {
  id: string;
  code: string | null;
  name: string;
  displayName: string;
  status: "ACTIVE" | "INACTIVE";
  version: number;
}

export interface InboundDocument {
  id: string;
  code: string;
  source: string;
  date: string;
  warehouseId: string;
  supplierId?: string;
  /** NCC gắn trên phiếu — API danh sách trả kèm để cột "Nhà cung cấp" hiện ngay trên dòng. */
  supplier?: InboundSupplier | null;
  /** Under the GĐ1 scan-driven contract this mirrors actual scanned quantity. */
  expected: number;
  scanned: number;
  /** Distinct SKU identities from the loaded receipt lines; absent when not supplied. */
  skuCount?: number;
  /**
   * Distinct SKU types from the loaded receipt lines (PRODUCT/COMPONENT).
   * Absent when the list endpoint does not include lines.
   */
  productTypes?: string[];
  posted: number;
  remaining: number;
  status: InboundStatus;
  createdBy: string;
  scannedByNames?: string[];
  postedBy?: string;
  cancelledBy?: string;
  createdAt?: string;
  updatedAt?: string;
  version?: number;
  sourceReference?: string;
  note?: string;
  /**
   * Phiếu còn SKU sinh ra lúc quét mà chưa đủ thông tin (tên thật + đơn vị
   * tính) nên chưa Ghi nhận nhập kho được — hay gặp nhất với phiếu do Mini App
   * gửi lên. BE tính bằng SkuInboundInfoRule, FE KHÔNG tự suy ra.
   */
  pendingProductInfo: boolean;
  /** Số SKU đang thiếu thông tin trong phiếu (0 khi đã đủ). */
  pendingProductInfoCount: number;
  /**
   * PLANNED: phiếu lập danh sách hàng trước, quét để đối chiếu (từ 18/12/2026).
   * SCAN_DRIVEN: phiếu cũ / mini app — dòng sinh từ lượt quét.
   */
  lineMode?: InboundLineMode;
  /** BE cho biết người xem có quyền thấy đơn giá (inbound.price.manage) hay không. */
  priceVisible?: boolean;
  postingDate?: string;
  /** Giờ hạch toán HH:MM:SS (giờ Việt Nam); phiếu cũ không có. */
  postingTime?: string;
  delivererName?: string;
  journalMemo?: string;
  originalDocCount?: number | null;
  /** Loại nhập: OTHER gửi MISA phiếu Nhập kho khác, DOMESTIC gửi Mua hàng nhập kho, IMPORT không gửi. */
  purchaseType?: InboundPurchaseType;
  supplierAddress?: string;
  invoiceStatus?: InboundInvoiceStatus;
  invoiceTemplate?: string;
  invoiceSeries?: string;
  invoiceNo?: string;
  invoiceDate?: string;
  /** Phiếu nháp chưa gửi MISA (kho đã bật gửi): chưa quét được. Ai cũng thấy. */
  misaDraft?: boolean;
  /** Trạng thái MISA — chỉ có khi priceVisible. */
  misaState?: InboundMisaListState;
  /** Kết quả gửi MISA ngay khi tạo phiếu. */
  misaResult?: { sent: boolean; draft: boolean };
  /** Tổng tiền hàng theo chứng từ — chỉ có khi priceVisible (danh sách). */
  totalAmount?: number | null;
  lineNotes?: InboundLineNote[];
  /** Có khi tạo phiếu bị tách theo kho: mọi phiếu đã tạo, phiếu đầu là phiếu trả về. */
  splitDocuments?: InboundSplitDocument[];
  /** Lý do nhận thiếu ghi lúc Ghi nhận nhập kho (phiếu PLANNED). */
  shortageReason?: string;
}

export type InboundLineMode = "PLANNED" | "SCAN_DRIVEN";
export type InboundPriceSource = "FIXED" | "LAST" | "SALE" | "MANUAL";

export interface InboundLine {
  id: string;
  documentId: string;
  productId: string;
  sku: string;
  skuName: string;
  /** PRODUCT/COMPONENT gắn thẳng trên dòng (BE) — không phụ thuộc danh sách SKU tải sẵn (bị giới hạn per_page). */
  productType: string;
  scanTarget: string;
  /** Compatibility field; canonical source is actual scan quantity. */
  expected: number;
  scanned: number;
  posted: number;
  remaining: number;
  validation: "VALID" | "INVALID" | "UNKNOWN";
  /**
   * SKU của dòng đã đủ thông tin để được Ghi nhận nhập kho hay chưa (BE tính
   * theo SkuInboundInfoRule, KHÔNG suy ra ở FE): SKU sinh tự động lúc quét chỉ
   * có mã, tên tạm bằng chính mã và chưa có đơn vị tính.
   */
  /** Đơn vị tính hiện tại của SKU — để form bổ sung thông tin prefill đúng. */
  productUnit: string;
  infoComplete: boolean;
  /** Các trường còn thiếu — hiện tại BE trả "sku_name" và/hoặc "unit". */
  missingInfo: string[];
  selected: boolean;
  note?: string;
  /** SL chứng từ (phiếu PLANNED); null với phiếu cũ. */
  qtyDocument?: number | null;
  /** Chỉ có khi người xem có quyền giá. */
  unitPrice?: number | null;
  priceSource?: InboundPriceSource | null;
  /** TK Nợ / TK Có của dòng — chỉ có khi người xem có quyền giá. */
  debitAccount?: string | null;
  creditAccount?: string | null;
}

/** Dòng ghi chú (diễn giải MISA): position = số dòng hàng đứng trước nó. */
export interface InboundLineNote {
  position: number;
  text: string;
}

/** Phiếu được tách theo kho khi tạo (dòng nhận vào nhiều kho). */
export interface InboundSplitDocument {
  id: string;
  docNo: string;
  warehouseId: string;
}

/** Payload bổ sung thông tin cho SKU mới của một dòng phiếu nhập. */
export interface CompleteInboundLineSkuPayload {
  skuName: string;
  unit: string;
  brandId?: string | null;
  categoryId?: string | null;
  modelId?: string | null;
  powerSourceId?: string | null;
}

export interface CompleteInboundLineSkuResult {
  documentId: string;
  lineId: string;
  skuId: string;
  skuCode: string;
  skuName: string;
  unit: string;
  infoComplete: boolean;
  missingInfo: string[];
}

export interface InboundDetail {
  document: InboundDocument & { version: number };
  supplier?: InboundSupplier | null;
  lines: InboundLine[];
  operationHistory?: InboundOperationEvent[];
  /** Dữ liệu kế toán MISA thật BE trả (nếu có) — thiếu thì UI ẩn khối MISA. */
  misa?: InboundMisaAccounting;
  statusHistory: Array<{
    id: string;
    fromStatus: string;
    toStatus: string;
    action: string;
    changedAt: string;
    changedBy: string;
    note: string;
  }>;
}

export interface InboundOperationEvent {
  id: string;
  action: string;
  actorName: string;
  occurredAt?: string;
  note: string;
}

/**
 * Legacy shape kept only for response/read compatibility. GĐ1 UI must not submit
 * manual inbound lines; SKU and quantity are derived from physical scans.
 */
export interface InboundLinePayload {
  id?: string;
  product_id: string;
  qty_planned: number;
  import_batch_id?: string | null;
  note?: string | null;
}

/** Dòng hàng của phiếu lập danh sách trước (PLANNED). */
export interface InboundPlannedLinePayload {
  id?: string;
  product_id: string;
  /** SL chứng từ. */
  qty_document: number;
  /** BE bỏ qua khi người gửi không có quyền giá; bỏ trống = giá mặc định theo SKU. */
  unit_price?: number | null;
  price_source?: InboundPriceSource | null;
  note?: string | null;
  debit_account?: string | null;
  credit_account?: string | null;
  /** Chỉ khi tạo phiếu: kho nhận của dòng (khác nhau → tách mỗi kho một phiếu). */
  warehouse_id?: string | null;
}

export type InboundPurchaseType = "DOMESTIC" | "IMPORT" | "OTHER";
export type InboundInvoiceStatus =
  "WITH_INVOICE" | "INVOICE_LATER" | "NO_INVOICE";

/** Các ô đầu phiếu theo mẫu "Phiếu nhập kho" của MISA. */
export interface InboundHeaderExtraPayload {
  posting_date?: string | null;
  posting_time?: string | null;
  deliverer_name?: string | null;
  journal_memo?: string | null;
  original_doc_count?: number | null;
  purchase_type?: InboundPurchaseType | null;
  supplier_address?: string | null;
  invoice_status?: InboundInvoiceStatus | null;
  invoice_template?: string | null;
  invoice_series?: string | null;
  invoice_no?: string | null;
  invoice_date?: string | null;
}

export interface CreateInboundPayload extends InboundHeaderExtraPayload {
  /** SUBMIT: gửi MISA ngay, MISA không nhận thì không tạo phiếu. DRAFT: chỉ lưu nháp. */
  misa_action?: "DRAFT" | "SUBMIT";
  doc_no?: string | null;
  doc_date?: string | null;
  dst_warehouse_id: string;
  source_reference?: string | null;
  supplier_id?: string | null;
  note?: string | null;
  /** Có dòng → phiếu PLANNED; không gửi → phiếu cũ (dòng sinh từ quét). */
  lines?: InboundPlannedLinePayload[];
  line_notes?: InboundLineNote[] | null;
}

export interface UpdateInboundPayload extends InboundHeaderExtraPayload {
  doc_no?: string | null;
  doc_date?: string | null;
  source_reference?: string | null;
  supplier_id?: string | null;
  note?: string | null;
  /** Chỉ phiếu PLANNED (hoặc phiếu chưa có dòng) mới sửa được danh sách hàng. */
  lines?: InboundPlannedLinePayload[];
  line_notes?: InboundLineNote[] | null;
}

/**
 * GĐ1 COMPONENT theo Box: kết quả materialize dòng linh kiện (idempotent theo
 * document + SKU, qty_planned luôn 0 — số lượng đến từ scan/đếm thực tế).
 */
export interface ComponentLineEnsureResult {
  line_id: string;
  document_id: string;
  sku_id: string;
  sku_code: string;
  sku_name: string;
  is_serial_tracked: boolean;
  scanned_qty: number;
  quantity_source: "ACTUAL_CODE_SCAN" | "ACTUAL_BOX_COUNT";
}

export interface InboundScanEntry {
  id: string;
  lineId: string;
  itemId?: string;
  itemCode?: string;
  serialNumber?: string;
  containerId?: string;
  containerCode?: string;
  candidateItemUnique?: string;
  candidateSerialNumber?: string;
  /** Số lô nhà sản xuất ghi lúc quét (nhiều chiếc dùng chung). */
  lotNo?: string;
  sku: string;
  skuName: string;
  quantity: number;
  scanSource: string;
  status: "ACTIVE" | "REMOVED";
  capturedAt?: string;
}

export interface ActiveCarton {
  /** Trống khi thùng mở bằng mã gõ/quét: server tạo thùng ở lần quét máy đầu tiên. */
  id?: string;
  code: string;
  skuId?: string;
}

export interface InboundCartonCompleteResult {
  documentId: string;
  containerId: string;
  cartonCode: string;
  actualItemQty: number;
  completedAt?: string;
}

export interface InboundUnscanResult {
  documentId: string;
  lineId: string;
  entryId: string;
  itemId?: string;
  status: "REMOVED";
  requiredQuantity: number;
  scannedQuantity: number;
  version: number;
}

export interface ReceiptEvidenceMovement {
  id: string;
  /** movement_no đọc được (vd "MV-20260830-A1B2C3D4") — thiếu ở response cũ/replay trước khi BE thêm trường này. */
  code?: string;
}

export interface ReceiptEvidence {
  receiptId: string;
  /** doc_no đọc được (vd "NK00001"; phiếu cũ "PN-20260830153015") — thiếu ở response cũ/replay trước khi BE thêm trường này. */
  receiptCode?: string;
  movementRef: string;
  movementRefs: string[];
  movements: ReceiptEvidenceMovement[];
  requestId: string;
  traceSource: "stock_document.movements";
  replayed?: boolean;
  version?: number;
}

export interface PostReceiptRequest {
  documentId: string;
  idempotencyKey: string;
  ifMatch: number;
  /** Phiếu PLANNED nhận thiếu so với SL chứng từ: bắt buộc. */
  shortageReason?: string;
}

export type InboundScanStatus = "VALID" | "DUPLICATE" | "UNKNOWN" | "INVALID";

export interface InboundScanResult {
  code_value: string;
  status: InboundScanStatus;
  sku?: string;
  line_id?: string;
  item_id?: string;
  item_unique?: string;
  serial_number?: string;
  lot_no?: string;
  payload_format?: "COMPOSITE_V1" | "LEGACY_CODE_VALUE";
  resolution_status?: "NEW_ITEM_CANDIDATE" | "EXISTING_ITEM" | "LEGACY_ITEM";
  message?: string;
  version: number;
  idempotency_key?: string;
  replayed?: boolean;
}
