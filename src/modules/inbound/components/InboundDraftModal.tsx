import {
  businessDateOnly,
  businessNow,
  businessToday,
} from "@/shared/utils/date-time";
import { useEffect, useRef, useState } from "react";
import dayjs from "dayjs";
import {
  Box,
  Grid,
  Stack,
  Switch,
  UiAlert,
  UiAutocomplete,
  UiDrawer,
  UiIcon,
  UiFormField,
  UiVuexyDateField,
  UiTextField,
} from "@/shared/ui";
import { toast } from "sonner";
import {
  getApiErrorMessage,
  normalizeError,
  resolveFormErrors,
} from "@/shared/api/api-error";
import { useDialogExit } from "@/shared/utils/useDialogExit";
import { useT } from "@/shared/i18n/useT";
import { uploadDocumentAttachment } from "@/shared/api/documentAttachmentService";
import { checkFile, FILE_RULES } from "@/shared/validation/file-rules";
import {
  PendingDocumentAttachments,
  type PendingDocumentAttachment,
} from "@/shared/components/PendingDocumentAttachments";
import { DocumentAttachmentsPanel } from "@/shared/components/DocumentAttachmentsPanel";
import {
  hasAnyWmsPermission,
  WMS_PERMISSION_CATALOG as P,
} from "@/shared/constants/wms-permissions";
import { useAuthStore } from "@/shared/store/auth.store";
import { useActiveWarehouses } from "@/shared/data/reference-queries";
import {
  useCreateInbound,
  useInboundDetail,
  useUpdateInbound,
} from "@/modules/inbound/hooks/use-inbound";
import { useInboundSupplierSearch } from "@/modules/inbound/hooks/use-inbound-supplier-search";
import {
  useInboundMisaSummary,
  useInboundMisaVendorSearch,
  useSubmitInboundMisa,
} from "@/modules/inbound/hooks/use-inbound-misa";
import {
  inboundMisaFailure,
  type InboundMisaFailure,
} from "@/modules/inbound/services/inboundMisaService";
import {
  InboundMisaCreatedDialog,
  InboundMisaFailDialog,
} from "@/modules/inbound/components/InboundMisaDialogs";
import type {
  CreateInboundPayload,
  InboundSplitDocument,
  InboundPurchaseType,
  InboundPlannedLinePayload,
  UpdateInboundPayload,
} from "@/modules/inbound/types";
import { InboundLinesEditor } from "@/modules/inbound/components/InboundLinesEditor";
import {
  lineAmount,
  isBlankLine,
  newDraftLine,
  newNoteLine,
  validateDraftLines,
  type DraftLine,
} from "@/modules/inbound/components/inbound-draft-lines";
import {
  lookupInboundSkus,
  peekInboundNumbers,
  type InboundNextNumber,
} from "@/modules/inbound/services/inboundSkuLookupService";
import { ActionButton, ActionIconButton } from "@/shared/components/actions";
import { checkDate, pastDateBounds } from "@/shared/validation/date-rules";

import "./inbound-draft.css";

interface FormValues {
  /** Số chứng từ tự nhập; chỉ dùng khi người dùng đã sửa ô (docNoEdited). */
  docNo: string;
  warehouseId: string;
  documentDate: string;
  supplierId: string;
  sourceName: string;
  note: string;
  /** Ngày hạch toán (gửi MISA). */
  postingDate: string;
  /** Giờ hạch toán HH:mm:ss; "" = phiếu cũ chưa có giờ. */
  postingTime: string;
  delivererName: string;
  /** Diễn giải — tự gợi ý theo NCC cho tới khi người dùng sửa. */
  journalMemo: string;
  originalDocCount: string;
  /** "" = phiếu cũ chưa chọn loại nhập (không tự gán, tránh bắt nhập hóa đơn khi sửa). */
  purchaseType: InboundPurchaseType | "";
  supplierAddress: string;
}

/** Quyền xem/sửa đơn giá dòng phiếu nhập (kế toán, quản lý). */
const INBOUND_PRICE_PERMISSION = "inbound.price.manage";

export interface InboundDraftModalProps {
  documentId: string | null;
  onClose: () => void;
  onSaved: (documentId: string) => void;
  /** "Lưu nháp": phiếu đã lưu, đóng form mà không mở màn quét. */
  onDraftSaved?: (documentId: string) => void;
  onBusyChange?: (busy: boolean) => void;
}

/**
 * Tách bảng thành dòng hàng (bỏ dòng trống mặc định) và dòng ghi chú; vị trí ghi chú =
 * số dòng hàng đứng trước nó (BE đặt lại ghi chú đúng chỗ khi mở phiếu).
 */
function splitDraft(lines: DraftLine[]): {
  goods: DraftLine[];
  notes: { position: number; text: string }[];
} {
  const goods: DraftLine[] = [];
  const notes: { position: number; text: string }[] = [];
  for (const line of lines) {
    if (line.isNote) {
      const text = line.noteText?.trim() ?? "";
      if (text) notes.push({ position: goods.length, text });
    } else if (!isBlankLine(line)) {
      goods.push(line);
    }
  }
  return { goods, notes };
}

/** Chèn dòng ghi chú đã lưu vào giữa dòng hàng theo position. */
function withNotes(
  goods: DraftLine[],
  notes: { position: number; text: string }[],
): DraftLine[] {
  const out: DraftLine[] = [];
  const sorted = [...notes].sort((a, b) => a.position - b.position);
  let next = 0;
  goods.forEach((line, index) => {
    while (next < sorted.length && sorted[next].position <= index) {
      out.push({ ...newNoteLine(), noteText: sorted[next].text });
      next += 1;
    }
    out.push(line);
  });
  for (; next < sorted.length; next += 1) {
    out.push({ ...newNoteLine(), noteText: sorted[next].text });
  }
  return out;
}

function localToday(): string {
  return businessToday().format("YYYY-MM-DD");
}

function text(value: unknown): string {
  return value === undefined || value === null ? "" : String(value);
}

function useInboundPermission(code: string) {
  const permissionCodes = useAuthStore((state) => state.permissionCodes);
  const isSuperAdmin = useAuthStore((state) => state.isSuperAdmin);
  return hasAnyWmsPermission(permissionCodes, [code], isSuperAdmin);
}

const EMPTY_FORM: FormValues = {
  docNo: "",
  warehouseId: "",
  documentDate: "",
  supplierId: "",
  sourceName: "",
  note: "",
  postingDate: "",
  postingTime: "",
  delivererName: "",
  journalMemo: "",
  originalDocCount: "",
  purchaseType: "DOMESTIC",
  supplierAddress: "",
};

/** Gợi ý Diễn giải: "Mua hàng của <NCC>". */
function memoFor(supplierLabel: string): string {
  return supplierLabel ? `Mua hàng của ${supplierLabel}` : "";
}

function linePayload(
  line: DraftLine,
  priceVisible: boolean,
  warehouseId?: string,
): InboundPlannedLinePayload {
  const payload: InboundPlannedLinePayload = {
    ...(line.id ? { id: line.id } : {}),
    product_id: line.productId,
    qty_document: Number(line.qty),
    ...(warehouseId ? { warehouse_id: warehouseId } : {}),
  };
  if (priceVisible) {
    payload.debit_account = line.debitAccount || null;
    payload.credit_account = line.creditAccount || null;
  }
  // Người không có quyền giá: không gửi gì, BE tự lấy giá mặc định theo SKU.
  if (priceVisible && line.priceSource) {
    payload.price_source = line.priceSource;
    if (line.priceSource === "MANUAL") {
      payload.unit_price = Number(line.unitPrice);
    }
  }
  return payload;
}

/**
 * Nối tên trường của server về đúng ô nhập trên form.
 *
 * Server báo lỗi theo tên trường của payload (`doc_date`, `dst_warehouse_id`,
 * `source_reference` — đã được chuyển sang camelCase), còn form đặt tên riêng
 * (`documentDate`, `warehouseId`, `sourceName`). Thiếu bảng nối này thì lỗi
 * server rơi vào khoá không ô nào đọc và biến mất im lặng.
 *
 * CHỈ liệt kê trường thực sự có `error` + `helperText` trên form — liệt kê dư
 * cũng là nuốt lỗi.
 */
const SERVER_FIELD_TO_FORM_FIELD: Record<string, keyof FormValues> = {
  docNo: "docNo",
  docDate: "documentDate",
  documentDate: "documentDate",
  dstWarehouseId: "warehouseId",
  warehouseId: "warehouseId",
  supplierId: "supplierId",
  supplier_id: "supplierId",
  sourceReference: "sourceName",
  sourceName: "sourceName",
  note: "note",
  postingDate: "postingDate",
  postingTime: "postingDate",
  delivererName: "delivererName",
  journalMemo: "journalMemo",
  originalDocCount: "originalDocCount",
  supplierAddress: "supplierAddress",
};

const SERVER_ERROR_FIELDS = Object.keys(SERVER_FIELD_TO_FORM_FIELD);

/**
 * Tạo/sửa phiếu nhập kiểu MISA (docs/MISA_AMIS_Inbound_Purchase_Plan.md §1 mục 7,
 * mockup Hoa_Nam_UIUX_V2/nhap_kho/luong_nhap_kho_misa.html): đầu phiếu + danh sách
 * hàng (mã hàng, số lượng chứng từ, đơn giá cho kế toán). Quét sau đó để đối chiếu.
 * Phiếu cũ có dòng sinh từ quét chỉ sửa được đầu phiếu.
 */
export function InboundDraftModal({
  documentId,
  onClose,
  onSaved,
  onDraftSaved,
  onBusyChange,
}: InboundDraftModalProps) {
  const submittingRef = useRef(false);
  const createdReceiptRef = useRef<{
    id: string;
    code?: string;
    splitDocuments?: InboundSplitDocument[];
    misaResult?: { sent: boolean; draft: boolean };
  } | null>(null);
  /** MISA chưa nhận đề nghị: hiện lý do, dữ liệu trên form giữ nguyên. */
  const [misaFailure, setMisaFailure] = useState<InboundMisaFailure | null>(
    null,
  );
  /** Phiếu vừa tạo, MISA đã nhận: hỏi bắt đầu quét. */
  const [misaCreated, setMisaCreated] = useState<{
    id: string;
    code: string;
    lineCount: number;
    quantity: number;
  } | null>(null);
  const [createdReceipt, setCreatedReceipt] = useState<{
    id: string;
    code?: string;
  } | null>(null);
  const [pendingFiles, setPendingFiles] = useState<PendingDocumentAttachment[]>(
    [],
  );
  const [submitting, setSubmitting] = useState(false);
  const dialog = useDialogExit(onClose);
  const t = useT();
  const [formValues, setFormValues] = useState<FormValues>(EMPTY_FORM);
  const [selectedSupplier, setSelectedSupplier] = useState<{
    value: string;
    label: string;
  } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [lines, setLines] = useState<DraftLine[]>(() => [newDraftLine()]);
  const [lineErrors, setLineErrors] = useState<Record<string, string>>({});
  const [memoEdited, setMemoEdited] = useState(false);
  /** Người dùng tự nhập số chứng từ; chưa sửa thì hệ thống cấp số kế tiếp lúc lưu. */
  const [docNoEdited, setDocNoEdited] = useState(false);
  const [expanded, setExpanded] = useState(true);
  const [savingDraft, setSavingDraft] = useState(false);
  /** Công tắc "Hiển thị tài khoản" ở chân form (cột TK Nợ / TK Có). */
  const [showAccounts, setShowAccounts] = useState(true);
  const [barSlot, setBarSlot] = useState<HTMLElement | null>(null);
  /** Tệp đã tải lên phiếu nào (phiếu tách theo kho) — thử lại không tải trùng. */
  const uploadedRef = useRef(new Map<string, Set<string>>());
  const initializedRef = useRef<string | null>(null);
  const detailQuery = useInboundDetail(documentId);
  // Dùng chung query kho ACTIVE của toàn app (@/shared/data/reference-queries)
  // thay vì khoá riêng: chín màn hình từng giữ chín khoá khác nhau cho cùng một
  // danh mục. `per_page` cũ ở đây vô nghĩa vì hợp đồng canonical chỉ có 1 kho ACTIVE.
  const warehousesQuery = useActiveWarehouses();
  const createMutation = useCreateInbound();
  const updateMutation = useUpdateInbound();
  const submitMisaMutation = useSubmitInboundMisa();
  const misaSummary = useInboundMisaSummary();
  const canCreate = useInboundPermission(P.INBOUND_CREATE);
  const canPrice = useInboundPermission(INBOUND_PRICE_PERMISSION);
  const detail = detailQuery.data;
  const priceVisible = detail
    ? Boolean(detail.document.priceVisible)
    : canPrice;
  // Phiếu cũ có dòng sinh từ quét: giữ cách cũ, không sửa danh sách hàng ở đây.
  const legacyScanDriven = Boolean(
    detail &&
    detail.document.lineMode !== "PLANNED" &&
    (detail.lines?.length ?? 0) > 0,
  );
  const editLines = !legacyScanDriven;
  /**
   * Kho khóa cho mọi dòng: phiếu đã tạo luôn một kho; phiếu mới theo Kho nhận đầu phiếu nếu
   * có chọn. Trống → mỗi dòng tự chọn kho, khác kho thì khi lưu tách mỗi kho một phiếu.
   */
  const lineWarehouse = documentId
    ? (detail?.document.warehouseId ?? "")
    : formValues.warehouseId;
  const status = detail?.document.status;
  const mutable = !documentId || status === "DRAFT" || status === "SCANNING";
  /** Phiếu nháp của kho đã bật gửi MISA: "Lưu & quét hàng" mới gửi MISA và tạo phiếu. */
  const misaDraft = Boolean(detail?.document.misaDraft);
  /**
   * Kho dùng danh mục nhà cung cấp MISA. Phiếu nhiều kho lấy danh mục theo dòng đầu;
   * BE tự khớp nhà cung cấp cho kết nối còn lại, không khớp thì báo thiếu.
   */
  const firstWarehouseRow = warehousesQuery.data?.[0] as
    Record<string, unknown> | undefined;
  const vendorWarehouse =
    lineWarehouse ||
    lines.find((line) => !line.isNote && line.warehouseId)?.warehouseId ||
    text(firstWarehouseRow?.id ?? firstWarehouseRow?.warehouse_id);
  const misaOn = Boolean(
    vendorWarehouse &&
    misaSummary.data?.warehouseIds.includes(vendorWarehouse) &&
    // Phiếu cũ lập trước khi bật gửi vẫn theo danh mục WMS.
    (!detail || misaDraft || detail.misa),
  );
  const wmsSupplierLookup = useInboundSupplierSearch(!misaOn);
  const misaVendorLookup = useInboundMisaVendorSearch(vendorWarehouse, misaOn);
  const supplierLookup = misaOn ? misaVendorLookup : wmsSupplierLookup;
  const [linkingVendor, setLinkingVendor] = useState(false);
  const saving =
    submitting ||
    linkingVendor ||
    createMutation.isPending ||
    updateMutation.isPending;
  const headerLocked = saving || Boolean(createdReceipt);
  const documentDateBounds = pastDateBounds();
  const parsedDocumentDate = dayjs(formValues.documentDate);
  // Preserve malformed server values for submit validation without allowing
  // dayjs to display a rolled-over date as though it were valid.
  const documentDateValue =
    parsedDocumentDate.isValid() &&
    parsedDocumentDate.format("YYYY-MM-DD") === formValues.documentDate
      ? parsedDocumentDate
      : null;
  const supplierOptions =
    selectedSupplier &&
    !supplierLookup.options.some(
      (option) => option.value === selectedSupplier.value,
    )
      ? [selectedSupplier, ...supplierLookup.options]
      : supplierLookup.options;

  const applySupplier = (
    option: { value: string; label: string } | null,
    address?: string,
  ) => {
    setSelectedSupplier(option);
    setFormValues((current) => ({
      ...current,
      supplierId: option?.value ?? "",
      ...(address === undefined ? {} : { supplierAddress: address }),
      ...(memoEdited ? {} : { journalMemo: memoFor(option?.label ?? "") }),
    }));
    if (fieldErrors.supplierId) {
      setFieldErrors((current) => ({ ...current, supplierId: "" }));
    }
  };

  /** Danh mục MISA: lấy nhà cung cấp WMS đã liên kết (BE tạo nếu chưa có) rồi gắn vào phiếu. */
  const pickMisaVendor = async (value: string) => {
    if (value === formValues.supplierId) return;
    setLinkingVendor(true);
    try {
      const supplier = await misaVendorLookup.select(value);
      if (supplier)
        applySupplier(
          { value: supplier.id, label: supplier.label },
          supplier.address,
        );
    } catch (error) {
      toast.error(getApiErrorMessage(error, t("inbound.misa.vendor.error")));
    } finally {
      setLinkingVendor(false);
    }
  };

  const updateDocumentDate = (value: string) => {
    setFormValues((current) => ({ ...current, documentDate: value }));
    if (fieldErrors.documentDate) {
      setFieldErrors((current) => ({ ...current, documentDate: "" }));
    }
  };

  useEffect(() => {
    if (!documentId) {
      if (createdReceiptRef.current) return;
      const firstWarehouse = warehousesQuery.data?.[0] as
        Record<string, unknown> | undefined;
      // Kho nhận đầu phiếu để trống (tùy chọn, như mockup): mỗi dòng tự chọn kho,
      // mặc định kho đầu tiên. Bảng có sẵn một dòng trống để nhập ngay.
      setFormValues({
        ...EMPTY_FORM,
        documentDate: localToday(),
        postingDate: localToday(),
        postingTime: businessNow().format("HH:mm:ss"),
      });
      setLines([
        newDraftLine(text(firstWarehouse?.id ?? firstWarehouse?.warehouse_id)),
      ]);
      setLineErrors({});
      setDocNoEdited(false);
      setSelectedSupplier(null);
      setFieldErrors({});
      return;
    }
    if (!detail || initializedRef.current === documentId) return;
    const detailSupplier = detail.supplier;
    setFormValues({
      docNo: "",
      // `date` có thể là timestamp ISO (created_at/doc_date) — đổi sang ngày
      // lịch Việt Nam thay vì cắt 10 ký tự UTC làm lùi một ngày.
      documentDate: businessDateOnly(detail.document.date) || localToday(),
      warehouseId: detail.document.warehouseId,
      supplierId: detailSupplier?.id ?? detail.document.supplierId ?? "",
      sourceName: detail.document.source === "-" ? "" : detail.document.source,
      note: detail.document.note ?? "",
      postingDate: detail.document.postingDate ?? "",
      postingTime: detail.document.postingTime ?? "",
      delivererName: detail.document.delivererName ?? "",
      journalMemo: detail.document.journalMemo ?? "",
      originalDocCount:
        detail.document.originalDocCount === null ||
        detail.document.originalDocCount === undefined
          ? ""
          : String(detail.document.originalDocCount),
      purchaseType: detail.document.purchaseType ?? "",
      supplierAddress: detail.document.supplierAddress ?? "",
    });
    setMemoEdited(Boolean(detail.document.journalMemo));
    const loaded: DraftLine[] = (detail.lines ?? []).map((line) => ({
      ...newDraftLine(),
      id: line.id,
      productId: line.productId,
      skuCode: line.sku,
      skuName: line.skuName,
      unit: line.productUnit,
      qty: String(line.qtyDocument ?? line.expected),
      priceSource: line.priceSource ?? "",
      unitPrice:
        line.unitPrice === null || line.unitPrice === undefined
          ? ""
          : String(line.unitPrice),
      scanned: line.scanned,
      warehouseId: detail.document.warehouseId,
      debitAccount: line.debitAccount ?? "",
      creditAccount: line.creditAccount ?? "",
    }));
    // Phiếu cũ chỉ có đầu phiếu: để trống, người dùng tự Thêm dòng nếu muốn lập danh sách.
    setLines(withNotes(loaded, detail.document.lineNotes ?? []));
    setLineErrors({});
    // Kế toán cần giá mua cố định / gần nhất của từng mã để đổi nguồn đơn giá.
    if (detail.document.priceVisible && loaded.length) {
      void lookupInboundSkus({ ids: loaded.map((line) => line.productId) })
        .then((options) => {
          const byId = new Map(options.map((option) => [option.skuId, option]));
          setLines((current) =>
            current.map((line) => {
              const option = byId.get(line.productId);
              return option
                ? {
                    ...line,
                    fixedPrice: option.fixedUnitPrice ?? null,
                    lastPrice: option.lastUnitPrice ?? null,
                  }
                : line;
            }),
          );
        })
        .catch(() => undefined);
    }
    setSelectedSupplier(
      detailSupplier
        ? {
            value: detailSupplier.id,
            label: detailSupplier.displayName || detailSupplier.name,
          }
        : null,
    );
    setFieldErrors({});
    initializedRef.current = documentId;
  }, [detail, documentId, warehousesQuery.data]);

  const warehouseOptions = (warehousesQuery.data ?? []).map(
    (warehouse: Record<string, unknown>) => {
      const id = text(warehouse.id ?? warehouse.warehouse_id);
      const label = [text(warehouse.code), text(warehouse.name)]
        .filter(Boolean)
        .join(" · ");
      return { value: id, label: label || id };
    },
  );
  // Giá trị kho đang chọn có thể chưa nằm trong danh sách (danh sách đang tải
  // hoặc kho đã ngừng hoạt động) — vẫn phải liệt kê để Select hiển thị đúng
  // lựa chọn hiện tại thay vì cảnh báo out-of-range và hiện rỗng.
  const warehouseSelectOptions =
    formValues.warehouseId &&
    !warehouseOptions.some((option) => option.value === formValues.warehouseId)
      ? [
          ...warehouseOptions,
          { value: formValues.warehouseId, label: formValues.warehouseId },
        ]
      : warehouseOptions;

  /**
   * Số NK dự kiến hiện trong ô "Số chứng từ" khi tạo phiếu (như MISA hiện số kế tiếp):
   * theo Kho nhận đầu phiếu, hoặc theo kho các dòng; nhiều kho thì mỗi kho một số.
   */
  const previewWarehouseIds = documentId
    ? []
    : lineWarehouse
      ? [lineWarehouse]
      : [
          ...new Set(
            lines
              .filter((line) => !line.isNote && line.warehouseId)
              .map((line) => line.warehouseId),
          ),
        ];
  const previewKey = previewWarehouseIds.join(",");
  const [nextNumbers, setNextNumbers] = useState<InboundNextNumber[]>([]);
  useEffect(() => {
    if (!previewKey) return;
    let active = true;
    peekInboundNumbers(previewKey.split(","))
      .then((rows) => {
        if (active) setNextNumbers(rows);
      })
      .catch(() => {
        if (active) setNextNumbers([]);
      });
    return () => {
      active = false;
    };
  }, [previewKey]);
  const shownNumbers = previewKey
    ? previewKey
        .split(",")
        .map((id) => ({
          id,
          docNo: nextNumbers.find((row) => row.warehouseId === id)?.docNo,
        }))
        .filter((row): row is { id: string; docNo: string } =>
          Boolean(row.docNo),
        )
    : [];
  const nextNumberText =
    shownNumbers.length === 1
      ? shownNumbers[0].docNo
      : shownNumbers
          .map(
            (row) =>
              `${warehouseOptions.find((option) => option.value === row.id)?.label.split(" · ")[0] ?? ""}: ${row.docNo}`,
          )
          .join(" · ");
  /** Nhiều kho thì tách mỗi kho một phiếu, mỗi phiếu một số: không nhập chung một số được. */
  const docNoEditable =
    !documentId && !createdReceipt && previewWarehouseIds.length <= 1;
  const customDocNo =
    docNoEditable && docNoEdited ? formValues.docNo.trim() : "";
  const shownDocNo =
    detail?.document.code ??
    createdReceipt?.code ??
    (docNoEditable && docNoEdited ? formValues.docNo : nextNumberText);

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};
    // Ngày chứng từ là ngày ĐÃ XẢY RA: kiểm bằng mốc chung (2000 → hôm nay)
    // thay vì so chuỗi — so chuỗi không bắt được "2026-22-01" hay năm 9999.
    if (!formValues.documentDate) {
      errors.documentDate = t("inbound.draft.errDocumentDate");
    } else {
      const dateCheck = checkDate(formValues.documentDate, {
        ...pastDateBounds(),
        required: true,
      });
      if (!dateCheck.ok) {
        // Ngày hợp lệ nhưng ở tương lai → giữ câu báo riêng của màn; mọi lỗi
        // khác (sai định dạng, trước 2000) lấy thẳng từ checkDate.
        const parsed = dayjs(formValues.documentDate);
        const wellFormed =
          parsed.isValid() &&
          parsed.format("YYYY-MM-DD") === formValues.documentDate;
        errors.documentDate =
          wellFormed && parsed.isAfter(businessToday(), "day")
            ? t("inbound.draft.errDocumentDateFuture")
            : dateCheck.message;
      }
    }
    if (customDocNo && !/^[A-Za-z0-9][A-Za-z0-9./_-]*$/.test(customDocNo)) {
      errors.docNo =
        "Số chứng từ chỉ gồm chữ không dấu, số và các ký tự . / _ -";
    }
    // Kho nhận đầu phiếu là tùy chọn: trống thì kho lấy theo từng dòng (cột Kho).
    // Nhập khác (hàng mượn, hàng gửi…) không cần nhà cung cấp — mockup ẩn ô này.
    if (!formValues.supplierId && formValues.purchaseType !== "OTHER") {
      errors.supplierId = t("inbound.draft.errSupplier");
    }
    if (
      formValues.postingDate &&
      !checkDate(formValues.postingDate, {
        ...pastDateBounds(),
        required: true,
      }).ok
    ) {
      errors.postingDate = "Ngày hạch toán không hợp lệ hoặc ở tương lai.";
    }
    if (
      formValues.originalDocCount !== "" &&
      !/^\d{1,3}$/.test(formValues.originalDocCount)
    ) {
      errors.originalDocCount = "Nhập số chứng từ gốc từ 0 đến 999.";
    }
    let linesOk = true;
    if (editLines) {
      // Dòng trống mặc định không tính; còn lại kiểm từng dòng (kể cả dòng ghi chú).
      const checked = lines
        .filter((line) => !isBlankLine(line))
        .map((line) =>
          lineWarehouse && !line.isNote
            ? { ...line, warehouseId: lineWarehouse }
            : line,
        );
      const nextLineErrors = validateDraftLines(checked, priceVisible);
      setLineErrors(nextLineErrors);
      // Phiếu mới / phiếu lập danh sách phải có dòng; phiếu cũ chỉ đầu phiếu được lưu không dòng.
      if (
        !checked.some((line) => !line.isNote) &&
        (!detail || detail.document.lineMode === "PLANNED")
      ) {
        errors.lines = "Phiếu nhập phải có ít nhất một dòng hàng.";
      }
      linesOk = Object.keys(nextLineErrors).length === 0;
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0 && linesOk;
  };

  const selectFiles = (files: File[]) => {
    if (submittingRef.current || createdReceiptRef.current) return;
    const accepted: PendingDocumentAttachment[] = [];
    for (const file of files) {
      const result = checkFile(file, FILE_RULES.documentAttachment);
      if (!result.ok) {
        toast.error(result.message);
        continue;
      }
      accepted.push({ id: crypto.randomUUID(), file, status: "selected" });
    }
    setPendingFiles((current) => [...current, ...accepted]);
  };

  const headerExtra = () => ({
    posting_date: formValues.postingDate || null,
    posting_time: formValues.postingTime || null,
    deliverer_name: formValues.delivererName.trim() || null,
    journal_memo: formValues.journalMemo.trim() || null,
    original_doc_count:
      formValues.originalDocCount === ""
        ? null
        : Number(formValues.originalDocCount),
    purchase_type: formValues.purchaseType || null,
    supplier_address:
      formValues.purchaseType === "OTHER"
        ? null
        : formValues.supplierAddress.trim() || null,
  });

  const setField = (field: keyof FormValues, value: string) => {
    setFormValues((current) => ({ ...current, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((current) => ({ ...current, [field]: "" }));
    }
  };

  /** openScan=false là "Lưu nháp": lưu xong đóng form, không gửi MISA, không mở màn quét. */
  const handleSave = async (openScan = true) => {
    const finish = (id: string) =>
      openScan || !onDraftSaved ? onSaved(id) : onDraftSaved(id);
    if (submittingRef.current || !canCreate || !mutable) return;
    if (!createdReceiptRef.current && !validateForm()) return;
    submittingRef.current = true;
    setMisaFailure(null);
    onBusyChange?.(true);
    setSubmitting(true);
    try {
      const draft = splitDraft(lines);
      if (documentId) {
        if (!detail) return;
        const payload: UpdateInboundPayload = {
          doc_date: formValues.documentDate || null,
          source_reference: formValues.sourceName?.trim() || null,
          supplier_id:
            formValues.purchaseType === "OTHER"
              ? null
              : formValues.supplierId || null,
          note: formValues.note?.trim() || null,
          ...headerExtra(),
          ...(editLines && draft.goods.length > 0
            ? {
                lines: draft.goods.map((line) =>
                  linePayload(line, priceVisible),
                ),
                line_notes: draft.notes,
              }
            : {}),
        };
        const updated = await updateMutation.mutateAsync({
          id: documentId,
          payload,
          ifMatch: detail.document.version,
        });
        if (misaDraft && openScan) {
          // Nháp đã lưu; giờ mới gửi MISA. MISA không nhận thì phiếu vẫn là nháp.
          await submitMisaMutation.mutateAsync({
            id: documentId,
            ifMatch: updated.version ?? detail.document.version,
          });
          setMisaCreated({
            id: documentId,
            code: detail.document.code,
            lineCount: draft.goods.length,
            quantity: draft.goods.reduce(
              (sum, line) => sum + Number(line.qty || 0),
              0,
            ),
          });
          return;
        }
        toast.success(t("inbound.draft.updated"));
        finish(updated.id);
        return;
      }

      const goodsWarehouse = (line: DraftLine) =>
        lineWarehouse || line.warehouseId;
      const payload: CreateInboundPayload = {
        misa_action: openScan ? "SUBMIT" : "DRAFT",
        // Chưa sửa ô số: để hệ thống cấp, tránh trùng khi người khác vừa lưu số dự kiến.
        ...(customDocNo && customDocNo !== nextNumberText
          ? { doc_no: customDocNo.toUpperCase() }
          : {}),
        doc_date: formValues.documentDate || null,
        dst_warehouse_id: lineWarehouse || goodsWarehouse(draft.goods[0]),
        source_reference: formValues.sourceName?.trim() || null,
        supplier_id:
          formValues.purchaseType === "OTHER"
            ? null
            : formValues.supplierId || null,
        note: formValues.note?.trim() || null,
        ...headerExtra(),
        lines: draft.goods.map((line) =>
          linePayload(line, priceVisible, goodsWarehouse(line)),
        ),
        line_notes: draft.notes,
      };
      let created = createdReceiptRef.current;
      if (!created) {
        created = await createMutation.mutateAsync(payload);
        // Retain identity before any upload; retries must never create a second receipt.
        createdReceiptRef.current = created;
        setCreatedReceipt(created);
        const split = created.splitDocuments ?? [];
        // MISA đã nhận: hộp "Đã tạo phiếu" báo kết quả, không báo thêm lần nữa.
        if (!created.misaResult?.sent || !openScan)
          toast.success(
            split.length > 1
              ? `Đã tạo ${split.length} phiếu nhập, mỗi kho một phiếu: ${split.map((doc) => doc.docNo).join(", ")}.`
              : created.misaResult?.draft
                ? t("inbound.misa.created.draftSaved", {
                    code: created.code ?? "",
                  })
                : t("inbound.draft.created"),
          );
      }
      // Phiếu tách theo kho: chứng từ đính kèm gắn vào từng phiếu.
      const targets = (created.splitDocuments ?? []).map((doc) => doc.id);
      const attachTo = targets.length ? targets : [created.id];
      let failed = false;
      for (const entry of pendingFiles) {
        if (entry.status === "uploaded") continue;
        setPendingFiles((current) =>
          current.map((item) =>
            item.id === entry.id
              ? { ...item, status: "uploading", error: undefined }
              : item,
          ),
        );
        try {
          const done = uploadedRef.current.get(entry.id) ?? new Set<string>();
          uploadedRef.current.set(entry.id, done);
          for (const target of attachTo) {
            if (done.has(target)) continue;
            await uploadDocumentAttachment({
              documentType: "INBOUND",
              documentId: target,
              file: entry.file,
            });
            done.add(target);
          }
          setPendingFiles((current) =>
            current.map((item) =>
              item.id === entry.id ? { ...item, status: "uploaded" } : item,
            ),
          );
        } catch (error) {
          failed = true;
          setPendingFiles((current) =>
            current.map((item) =>
              item.id === entry.id
                ? {
                    ...item,
                    status: "failed",
                    error: getApiErrorMessage(
                      error,
                      t("shared.attachments.uploadError"),
                    ),
                  }
                : item,
            ),
          );
        }
      }
      if (failed) return;
      if (created.misaResult?.sent && openScan) {
        setMisaCreated({
          id: created.id,
          code:
            (created.splitDocuments ?? []).map((doc) => doc.docNo).join(", ") ||
            created.code ||
            created.id,
          lineCount: draft.goods.length,
          quantity: draft.goods.reduce(
            (sum, line) => sum + Number(line.qty || 0),
            0,
          ),
        });
        return;
      }
      finish(created.id);
    } catch (error) {
      const failure = inboundMisaFailure(error);
      if (failure) {
        setMisaFailure(failure);
        return;
      }
      // Lỗi nhập liệu từ server phải hiện ngay dưới ô sai, không dồn hết vào
      // một câu tổng chung chung; `message` là phần còn lại không gắn được vào
      // ô nào, `null` nghĩa là đã gắn hết nên không cần toast tổng nữa.
      const { fieldErrors: serverFieldErrors, message } = resolveFormErrors(
        error,
        SERVER_ERROR_FIELDS,
      );
      const mappedErrors: Record<string, string> = {};
      for (const [field, fieldMessage] of Object.entries(serverFieldErrors)) {
        mappedErrors[SERVER_FIELD_TO_FORM_FIELD[field]] = fieldMessage;
      }
      const hasFieldErrors = Object.keys(mappedErrors).length > 0;
      setFieldErrors((current) => ({ ...current, ...mappedErrors }));

      if (message !== null) {
        toast.error(
          hasFieldErrors
            ? message
            : getApiErrorMessage(error, t("inbound.draft.saveError")),
        );
      }

      // Nạp lại phiếu để lấy version mới (vd 412 STALE_VERSION). Bỏ qua khi là
      // lỗi nhập liệu: refetch sẽ ghi đè form từ server và xoá sạch fieldErrors
      // vừa gắn, người dùng mất cả nội dung đang sửa lẫn chỗ báo sai.
      if (documentId && !hasFieldErrors) {
        initializedRef.current = null;
        await detailQuery.refetch();
      }
    } finally {
      submittingRef.current = false;
      onBusyChange?.(false);
      setSubmitting(false);
    }
  };

  const saveDraftOnly = () => {
    setSavingDraft(true);
    void handleSave(false).finally(() => setSavingDraft(false));
  };

  return (
    <>
      <UiDrawer
        {...dialog.dialogProps}
        onClose={(event, reason) => {
          if (!submittingRef.current) dialog.dialogProps.onClose(event, reason);
        }}
        anchor="right"
        width={expanded ? 1600 : 1040}
        className={`hn-inbound-draft${expanded ? " is-expanded" : ""}`}
        slotProps={{
          paper: { role: "dialog", "aria-modal": true },
        }}
        actions={
          mutable && canCreate ? (
            <>
              {priceVisible && editLines ? (
                <Box
                  component="label"
                  className="hn-inbound-draft__acc-switch"
                  title="Ẩn/hiện cột TK Nợ, TK Có"
                >
                  <Switch
                    size="small"
                    checked={showAccounts}
                    onChange={(event) => setShowAccounts(event.target.checked)}
                    slotProps={{
                      input: { "aria-label": "Hiển thị tài khoản" },
                    }}
                  />
                  Hiển thị tài khoản
                </Box>
              ) : null}
              {/* Nhãn mặc định của kind="cancel" (Hủy / Cancel) theo ngôn ngữ đang chọn. */}
              <ActionButton
                kind="cancel"
                appearance="tonal"
                onClick={dialog.close}
                disabled={saving}
              />
              {/* Lưu nháp chỉ khi tạo mới: sửa phiếu đã có thì "Lưu thông tin" như cũ. */}
              {(!documentId || misaDraft) && !createdReceipt && onDraftSaved ? (
                <ActionButton
                  kind="save"
                  appearance="tonal"
                  className="hn-inbound-draft__secondary"
                  loading={saving && savingDraft}
                  disabled={saving}
                  title={
                    misaOn || misaDraft
                      ? t("inbound.misa.create.saveDraftHint")
                      : undefined
                  }
                  onClick={saveDraftOnly}
                >
                  {t("inbound.draft.saveDraft")}
                </ActionButton>
              ) : null}
              <ActionButton
                kind={documentId && !misaDraft ? "save" : "scan"}
                className="hn-inbound-draft__save"
                loading={saving && !savingDraft}
                title={
                  (misaOn && !documentId) || misaDraft
                    ? t("inbound.misa.create.saveAndScanHint")
                    : undefined
                }
                onClick={() => void handleSave()}
                disabled={saving}
              >
                {documentId && !misaDraft
                  ? t("inbound.draft.submitEdit")
                  : createdReceipt
                    ? pendingFiles.some((entry) => entry.status !== "uploaded")
                      ? t("inbound.draft.retryAttachments")
                      : t("inbound.draft.continueScanning")
                    : t("inbound.draft.submitCreate")}
              </ActionButton>
            </>
          ) : undefined
        }
        headerEnd={
          <button
            type="button"
            className={`hn-inbound-draft__expand${expanded ? " is-expanded" : ""}`}
            aria-expanded={expanded}
            title={expanded ? "Thu nhỏ" : "Mở rộng"}
            onClick={() => setExpanded((current) => !current)}
          >
            <span aria-hidden="true" className="hn-inbound-draft__expand-chev">
              <UiIcon name="angle-left" size="sm" />
            </span>
            <span className="hn-inbound-draft__expand-text">
              {expanded ? "Thu nhỏ" : "Mở rộng"}
            </span>
          </button>
        }
        title={
          <Stack
            className="hn-inbound-draft__header"
            direction="row"
            sx={{
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 1,
            }}
          >
            <span>
              {documentId
                ? t("inbound.draft.titleEdit")
                : t("inbound.draft.titleCreate")}
              {shownDocNo ? (
                <span className="hn-inbound-draft__doc-no">{shownDocNo}</span>
              ) : null}
            </span>
            <Stack
              direction="row"
              sx={{ alignItems: "center", gap: 1, ml: "auto" }}
            >
              {priceVisible && editLines ? (
                <Box sx={{ textAlign: "right", mr: 1, lineHeight: 1.2 }}>
                  <Box sx={{ typography: "caption", color: "text.secondary" }}>
                    Tổng tiền
                  </Box>
                  <Box
                    component="b"
                    sx={{ fontSize: 20, color: "var(--ops-heading)" }}
                  >
                    {new Intl.NumberFormat("vi-VN").format(
                      lines.reduce(
                        (sum, line) => sum + (lineAmount(line) ?? 0),
                        0,
                      ),
                    )}
                  </Box>
                </Box>
              ) : null}
              <ActionIconButton
                kind="close"
                className="hn-inbound-draft__dismiss"
                label={t("common.close")}
                onClick={dialog.close}
                disabled={saving}
              />
            </Stack>
          </Stack>
        }
      >
        {detailQuery.isError ? (
          <Box sx={{ mb: 2 }}>
            <UiAlert
              tone={
                normalizeError(detailQuery.error).status === 403
                  ? "warning"
                  : "error"
              }
            >
              {getApiErrorMessage(
                detailQuery.error,
                t("inbound.draft.loadError"),
              )}
            </UiAlert>
          </Box>
        ) : null}

        {documentId && !detail && detailQuery.isLoading ? (
          <Box role="status" aria-busy="true" sx={{ mb: 2 }}>
            {t("shared.states.loadingData")}
          </Box>
        ) : null}

        {documentId && status && !mutable ? (
          <Box sx={{ mb: 2 }}>
            <UiAlert tone="info">{t("inbound.draft.readonly")}</UiAlert>
          </Box>
        ) : null}

        {detail ? (
          <Box sx={{ mb: 2, typography: "body2" }}>
            <Box component="span" sx={{ color: "text.secondary", mr: 1 }}>
              {t("reverse.detail.fieldCreatedBy")}:
            </Box>
            {detail.document.createdBy === "-"
              ? "—"
              : detail.document.createdBy}
          </Box>
        ) : null}

        <Grid container spacing={2}>
          <Grid size={{ xs: 12, sm: 6 }}>
            <UiFormField
              label={t("inbound.draft.documentDate")}
              htmlFor="inbound-doc-date"
              required
              error={Boolean(fieldErrors.documentDate)}
              helperText={
                <span id="inbound-doc-date-help">
                  {fieldErrors.documentDate ||
                    t("inbound.draft.documentDateHelper")}
                </span>
              }
            >
              <Box
                className="hn-inbound-draft__date"
                role="group"
                aria-label={t("inbound.draft.documentDate")}
                aria-invalid={Boolean(fieldErrors.documentDate)}
                aria-describedby="inbound-doc-date-help"
              >
                <UiVuexyDateField
                  id="inbound-doc-date"
                  field="inbound-document-date"
                  aria-label={t("inbound.draft.documentDate")}
                  value={documentDateValue}
                  onChange={(next) =>
                    updateDocumentDate(next?.format("YYYY-MM-DD") ?? "")
                  }
                  minDate={documentDateBounds.minDate}
                  maxDate={documentDateBounds.maxDate}
                  disabled={!mutable || headerLocked}
                  showToday
                />
                {formValues.documentDate && mutable && !headerLocked ? (
                  <ActionIconButton
                    kind="close"
                    className="hn-inbound-draft__date-clear"
                    label={`${t("shared.form.autocompleteClear")}: ${t("inbound.draft.documentDate")}`}
                    onClick={() => updateDocumentDate("")}
                  />
                ) : null}
              </Box>
            </UiFormField>
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <UiFormField
              label="Ngày hạch toán"
              htmlFor="inbound-posting-date"
              required
              error={Boolean(fieldErrors.postingDate)}
              helperText={
                fieldErrors.postingDate ||
                "Gửi sang MISA làm ngày hạch toán. Mặc định = ngày giờ lập phiếu; kế toán sửa được tới khi MISA sinh chứng từ."
              }
            >
              <Box className="hn-inbound-draft__date">
                <UiVuexyDateField
                  id="inbound-posting-date"
                  field="inbound-posting-date"
                  aria-label="Ngày hạch toán"
                  value={
                    formValues.postingDate
                      ? dayjs(
                          `${formValues.postingDate}T${formValues.postingTime || "00:00:00"}`,
                        )
                      : null
                  }
                  format={
                    formValues.postingTime
                      ? "DD/MM/YYYY HH:mm:ss"
                      : "DD/MM/YYYY"
                  }
                  withTime
                  showToday
                  onChange={(next) => {
                    setField("postingTime", next?.format("HH:mm:ss") ?? "");
                    setField("postingDate", next?.format("YYYY-MM-DD") ?? "");
                  }}
                  minDate={documentDateBounds.minDate}
                  maxDate={documentDateBounds.maxDate}
                  disabled={!mutable || headerLocked}
                />
              </Box>
            </UiFormField>
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <UiTextField
              id="inbound-doc-no"
              label="Số chứng từ"
              fullWidth
              value={shownDocNo}
              placeholder="Tự sinh khi lưu"
              disabled={!docNoEditable || headerLocked}
              onChange={(event) => {
                setDocNoEdited(true);
                setField("docNo", event.target.value);
              }}
              onBlur={() => {
                // Xóa trống hoặc gõ lại đúng số dự kiến: quay về số hệ thống cấp.
                if (!customDocNo || customDocNo === nextNumberText)
                  setDocNoEdited(false);
              }}
              slotProps={{ htmlInput: { maxLength: 80 } }}
              error={Boolean(fieldErrors.docNo)}
              helperText={
                fieldErrors.docNo ||
                (documentId || createdReceipt
                  ? "Số đã cấp cho phiếu, không đổi được. Chứng từ MISA dùng đúng số này."
                  : !docNoEditable
                    ? "Phiếu nhận vào nhiều kho được tách mỗi kho một phiếu, hệ thống tự cấp số cho từng phiếu."
                    : docNoEdited
                      ? "Số tự nhập; trùng số đã có thì không lưu được. Xóa trống để hệ thống tự cấp."
                      : "Số dự kiến của kho, cấp chính thức khi lưu; có thể sửa thành số khác. Chứng từ MISA dùng đúng số này.")
              }
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            {/* Danh sách kho gõ-để-tìm: số kho tăng theo thời gian, cuộn tay
              hết menu là hỏng thao tác nhập nhanh. */}
            <UiAutocomplete
              label={
                documentId
                  ? t("inbound.draft.warehouse")
                  : "Kho nhận (tùy chọn)"
              }
              required={Boolean(documentId)}
              value={formValues.warehouseId || null}
              onChange={(next) => {
                const id = next == null ? "" : String(next);
                setFormValues((current) => ({
                  ...current,
                  warehouseId: id,
                }));
                if (id) {
                  setLines((current) =>
                    current.map((line) =>
                      line.isNote ? line : { ...line, warehouseId: id },
                    ),
                  );
                }
                if (fieldErrors.warehouseId) {
                  setFieldErrors((current) => ({
                    ...current,
                    warehouseId: "",
                  }));
                }
              }}
              disabled={!mutable || headerLocked || Boolean(documentId)}
              error={Boolean(fieldErrors.warehouseId)}
              helperText={
                fieldErrors.warehouseId ||
                (documentId
                  ? undefined
                  : formValues.warehouseId
                    ? "Mọi dòng hàng (cả dòng thêm sau) nhận vào kho này; cột Kho ở bảng bị khóa theo."
                    : "Không chọn: mỗi dòng hàng tự chọn kho ở cột Kho; nhiều kho thì khi lưu tách mỗi kho một phiếu.")
              }
              placeholder={
                documentId
                  ? t("inbound.draft.warehousePlaceholder")
                  : "Không chọn — kho theo từng dòng"
              }
              options={warehouseSelectOptions.map((option) => ({
                value: option.value,
                label: option.label,
              }))}
            />
          </Grid>
          <Grid
            size={12}
            sx={
              formValues.purchaseType === "OTHER"
                ? { display: "none" }
                : undefined
            }
          >
            <UiAutocomplete
              label={t("inbound.draft.supplier")}
              required
              value={formValues.supplierId || null}
              onChange={(next) => {
                const id = next == null ? "" : String(next);
                if (id && misaOn) {
                  void pickMisaVendor(id);
                  return;
                }
                applySupplier(
                  supplierOptions.find((item) => item.value === id) ?? null,
                );
              }}
              disabled={!mutable || headerLocked}
              error={Boolean(fieldErrors.supplierId)}
              helperText={
                fieldErrors.supplierId ||
                (misaOn ? t("inbound.misa.vendor.help") : undefined)
              }
              placeholder={t("inbound.draft.supplierPlaceholder")}
              loading={supplierLookup.loading}
              onInputChange={supplierLookup.onSearch}
              filterMode="server"
              options={supplierOptions}
              noOptionsText={
                supplierLookup.error
                  ? t("inbound.draft.supplierLoadError")
                  : t("inbound.draft.supplierEmpty")
              }
            />
            {supplierLookup.error ? (
              <UiAlert tone="warning">
                <Stack
                  direction="row"
                  sx={{ alignItems: "center", gap: 1, flexWrap: "wrap" }}
                >
                  <span>
                    {getApiErrorMessage(
                      supplierLookup.error,
                      t("inbound.draft.supplierLoadError"),
                    )}
                  </span>
                  <ActionButton
                    kind="refresh"
                    appearance="tonal"
                    onClick={supplierLookup.retry}
                  >
                    {t("inbound.draft.supplierRetry")}
                  </ActionButton>
                </Stack>
              </UiAlert>
            ) : null}
          </Grid>
          {formValues.purchaseType !== "OTHER" ? (
            <Grid size={12}>
              <UiTextField
                id="inbound-supplier-address"
                label="Địa chỉ"
                fullWidth
                value={formValues.supplierAddress}
                onChange={(event) =>
                  setField("supplierAddress", event.target.value)
                }
                disabled={!mutable || headerLocked}
                slotProps={{ htmlInput: { maxLength: 500 } }}
                error={Boolean(fieldErrors.supplierAddress)}
                helperText={
                  fieldErrors.supplierAddress ||
                  "Địa chỉ nhà cung cấp; gửi sang MISA ở trường địa chỉ đối tượng."
                }
              />
            </Grid>
          ) : null}
          <Grid size={{ xs: 12, sm: 6 }}>
            <UiTextField
              id="inbound-deliverer"
              label="Người giao hàng"
              fullWidth
              placeholder="VD: Nguyễn Văn A – xe 29C-123.45"
              value={formValues.delivererName}
              onChange={(event) =>
                setField("delivererName", event.target.value)
              }
              disabled={!mutable || headerLocked}
              slotProps={{ htmlInput: { maxLength: 200 } }}
              error={Boolean(fieldErrors.delivererName)}
              helperText={fieldErrors.delivererName}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <UiTextField
              id="inbound-memo"
              label="Diễn giải"
              fullWidth
              value={formValues.journalMemo}
              onChange={(event) => {
                setMemoEdited(true);
                setField("journalMemo", event.target.value);
              }}
              disabled={!mutable || headerLocked}
              slotProps={{ htmlInput: { maxLength: 500 } }}
              error={Boolean(fieldErrors.journalMemo)}
              helperText={
                fieldErrors.journalMemo ||
                "Tự gợi ý theo nhà cung cấp; gửi sang MISA làm diễn giải chứng từ."
              }
            />
          </Grid>
          <Grid size={12}>
            <Stack
              direction="row"
              sx={{ alignItems: "center", gap: 1.5, flexWrap: "wrap" }}
            >
              <Box component="span" sx={{ color: "text.secondary" }}>
                Kèm theo
              </Box>
              <UiTextField
                id="inbound-original-docs"
                aria-label="Số chứng từ gốc kèm theo"
                placeholder="Số lượng"
                value={formValues.originalDocCount}
                onChange={(event) =>
                  setField(
                    "originalDocCount",
                    event.target.value.replace(/[^\d]/g, ""),
                  )
                }
                disabled={!mutable || headerLocked}
                slotProps={{
                  htmlInput: { inputMode: "numeric", maxLength: 3 },
                }}
                sx={{ width: 120 }}
                error={Boolean(fieldErrors.originalDocCount)}
              />
              <span>chứng từ gốc</span>
              {fieldErrors.originalDocCount ? (
                <Box
                  component="span"
                  sx={{ color: "error.main", typography: "caption" }}
                >
                  {fieldErrors.originalDocCount}
                </Box>
              ) : null}
            </Stack>
          </Grid>
          <Grid size={12}>
            <UiTextField
              id="inbound-source"
              label={t("inbound.draft.sourceRef")}
              fullWidth
              placeholder={t("inbound.draft.sourceRefPlaceholder")}
              value={formValues.sourceName}
              onChange={(event) => {
                setFormValues((current) => ({
                  ...current,
                  sourceName: event.target.value,
                }));
                if (fieldErrors.sourceName) {
                  setFieldErrors((current) => ({
                    ...current,
                    sourceName: "",
                  }));
                }
              }}
              disabled={!mutable || headerLocked}
              slotProps={{ htmlInput: { maxLength: 200 } }}
              error={Boolean(fieldErrors.sourceName)}
              helperText={fieldErrors.sourceName}
            />
          </Grid>
          <Grid size={12}>
            <Box
              component="h3"
              sx={{ m: 0, mt: 1, typography: "subtitle1", fontWeight: 700 }}
            >
              Hàng tiền
            </Box>
            {editLines ? (
              <>
                {fieldErrors.lines ? (
                  <Box sx={{ mt: 1 }}>
                    <UiAlert tone="error">{fieldErrors.lines}</UiAlert>
                  </Box>
                ) : null}
                <InboundLinesEditor
                  lines={lines}
                  onChange={(next) => {
                    setLines(next);
                    if (fieldErrors.lines && next.length) {
                      setFieldErrors((current) => ({ ...current, lines: "" }));
                    }
                    if (Object.keys(lineErrors).length) {
                      setLineErrors((current) => {
                        const keys = new Set(next.map((line) => line.key));
                        const kept: Record<string, string> = {};
                        for (const [key, message] of Object.entries(current)) {
                          const line = next.find((item) => item.key === key);
                          if (
                            keys.has(key) &&
                            line &&
                            (line.isNote
                              ? !line.noteText?.trim()
                              : !line.productId)
                          )
                            kept[key] = message;
                        }
                        return kept;
                      });
                    }
                  }}
                  defaultWarehouseId={
                    lineWarehouse || warehouseOptions[0]?.value || ""
                  }
                  lockedWarehouseId={lineWarehouse}
                  warehouses={warehouseOptions.map((option) => ({
                    value: option.value,
                    code: option.label.split(" · ")[0] || option.label,
                  }))}
                  showAccounts={showAccounts}
                  priceVisible={priceVisible}
                  disabled={!mutable || headerLocked}
                  errors={lineErrors}
                  barSlot={barSlot}
                />
              </>
            ) : (
              <Box sx={{ mt: 1 }}>
                <UiAlert tone="info">
                  Phiếu này lập theo cách cũ: dòng hàng hình thành từ lượt quét,
                  không sửa ở đây.
                </UiAlert>
              </Box>
            )}
          </Grid>
          <Grid size={12}>
            <UiTextField
              id="inbound-note"
              label="Ghi chú nội bộ"
              fullWidth
              multiline
              minRows={3}
              value={formValues.note}
              onChange={(event) => {
                setFormValues((current) => ({
                  ...current,
                  note: event.target.value,
                }));
                if (fieldErrors.note) {
                  setFieldErrors((current) => ({ ...current, note: "" }));
                }
              }}
              disabled={!mutable || headerLocked}
              // Lỗi server (vd quá độ dài) chiếm chỗ helperText đếm ký tự —
              // báo sai ở đâu quan trọng hơn số ký tự còn lại.
              error={Boolean(fieldErrors.note)}
              helperText={
                fieldErrors.note ||
                `${formValues.note.length}/1000 · Chỉ lưu trên WMS, không gửi sang MISA (MISA dùng ô Diễn giải).`
              }
              slotProps={{ htmlInput: { maxLength: 1000 } }}
            />
          </Grid>
        </Grid>

        {!documentId ? (
          <>
            {createdReceipt ? (
              <Box sx={{ mt: 2 }}>
                <UiAlert
                  tone={
                    pendingFiles.some((entry) => entry.status === "failed")
                      ? "warning"
                      : "info"
                  }
                >
                  {t("inbound.draft.attachmentsReceiptCreated", {
                    code: createdReceipt.code || createdReceipt.id,
                  })}
                </UiAlert>
              </Box>
            ) : null}
            <PendingDocumentAttachments
              files={pendingFiles}
              busy={saving}
              locked={Boolean(createdReceipt)}
              onSelect={selectFiles}
              onRemove={(id) => {
                if (!submittingRef.current)
                  setPendingFiles((current) =>
                    current.filter((entry) => entry.id !== id),
                  );
              }}
            />
          </>
        ) : null}

        {documentId ? (
          <Grid size={12} sx={{ mt: 2 }}>
            <DocumentAttachmentsPanel
              documentType="INBOUND"
              documentId={documentId}
              disabled={!mutable || headerLocked}
            />
          </Grid>
        ) : null}
        {/* Phần tử cuối thân form: thanh kéo ngang của bảng luôn nằm ngay trên hàng nút. */}
        <div ref={setBarSlot} className="hn-inbound-lines__hbar-slot" />
      </UiDrawer>
      {misaFailure ? (
        <InboundMisaFailDialog
          failure={misaFailure}
          mode={!documentId ? "create" : misaDraft ? "draft" : "edit"}
          canPrice={priceVisible}
          busy={saving}
          onBack={() => setMisaFailure(null)}
          onRetry={() => void handleSave()}
          onSaveDraft={!documentId && onDraftSaved ? saveDraftOnly : undefined}
        />
      ) : null}
      {misaCreated ? (
        <InboundMisaCreatedDialog
          code={misaCreated.code}
          lineCount={misaCreated.lineCount}
          quantity={misaCreated.quantity}
          onStart={() => onSaved(misaCreated.id)}
        />
      ) : null}
    </>
  );
}
