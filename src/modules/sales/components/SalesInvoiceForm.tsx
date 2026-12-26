import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import dayjs from "dayjs";
import { toast } from "sonner";
import {
  Box,
  Grid,
  Menu,
  MenuItem,
  Stack,
  Switch,
  UiAlert,
  UiAutocomplete,
  UiDialog,
  UiDrawer,
  UiFormField,
  UiIcon,
  UiSelect,
  UiStatusBadge,
  UiTabs,
  UiTextField,
  UiVuexyDateField,
} from "@/shared/ui";
import { ActionButton, ActionIconButton } from "@/shared/components/actions";
import { DocumentAttachmentsPanel } from "@/shared/components/DocumentAttachmentsPanel";
import {
  PendingDocumentAttachments,
  type PendingDocumentAttachment,
} from "@/shared/components/PendingDocumentAttachments";
import {
  extractFieldErrorsRaw,
  getMutationErrorMessage,
  normalizeError,
} from "@/shared/api/api-error";
import { uploadDocumentAttachment } from "@/shared/api/documentAttachmentService";
import { useActiveWarehouses } from "@/shared/data/reference-queries";
import { useDialogExit } from "@/shared/utils/useDialogExit";
import {
  businessNow,
  businessToday,
  parseDateTime,
} from "@/shared/utils/date-time";
import { checkFile, FILE_RULES } from "@/shared/validation/file-rules";
import { useT } from "@/shared/i18n/useT";
import { InboundPriceInput } from "@/modules/inbound/components/InboundPriceInput";
import {
  formatVnd as vnd,
  usePromotionCopy,
} from "@/modules/master-data/components/promotion-copy";
import {
  calculateSalesInvoice,
  getNextSalesNumbers,
  getSalesMisaAccounts,
  SALES_FORM_FIELDS,
  saveSalesInvoice,
  searchInvoiceCustomers,
  type DiscountKind,
  type GiftOption,
  type SalesFormField,
  type SalesInvoice,
  type SalesInvoiceCalculation,
  type SalesInvoiceLine,
  type SentSalesInvoice,
} from "@/modules/sales/services/sales-invoice.service";
import {
  buildSalesInput,
  emptySalesForm,
  formFromInvoice,
  isAutoGift,
  isBlankSalesLine,
  linesFromInvoice,
  newSalesLine,
  splitSalesLines,
  splitSalesServerErrors,
  validateSalesLines,
  type GiftChoices,
  type SalesFormState,
  type SalesLineDraft,
  type SalesLineErrors,
} from "./sales-draft";
import { SalesLinesEditor } from "./SalesLinesEditor";
import { SalesPromotionBox } from "./SalesPromotionBox";
import { SalesProgress } from "./SalesProgress";
import { useSalesBadge, useSalesLabels } from "./sales-invoice-status";
import { useCustomerDebt } from "./useCustomerDebt";
import {
  useSalesActionLabels,
  useSalesActions,
  type SalesServerAction,
} from "./useSalesActions";
import "@/modules/inbound/components/inbound-draft.css";
import "./sales-invoice.css";

type DocTab = "debit" | "issue" | "invoice" | "flow";

export interface SalesInvoiceFormProps {
  /** null = lập chứng từ mới. */
  invoice: SalesInvoice | null;
  /** "warehouse": người kho xem chứng từ gốc từ phiếu xuất, chỉ xem và không có giá. */
  mode: "edit" | "view" | "warehouse";
  onClose: () => void;
  /** Chứng từ vừa lưu, gửi, hủy…: trang cha tải lại danh sách. */
  onChanged?: () => void;
  onPrint?: (ids: string[]) => void;
}

/**
 * Chứng từ bán hàng (gộp toa hàng): một form cho lập mới, sửa, xem chi tiết và xem từ phiếu
 * xuất. Dựng theo mockup luong-ban-hang-xuat-kho.html. Mọi số tiền do máy chủ tính
 * (POST /sales-invoices/calculate).
 */
export function SalesInvoiceForm({
  invoice,
  mode,
  onClose,
  onChanged,
  onPrint,
}: SalesInvoiceFormProps) {
  const t = useT();
  const copy = usePromotionCopy();
  const labels = useSalesLabels();
  const actionLabels = useSalesActionLabels();
  const badgeOf = useSalesBadge();
  const queryClient = useQueryClient();
  const dialog = useDialogExit(onClose);
  const priceHidden = mode === "warehouse";
  const [editing, setEditing] = useState(mode === "edit");
  const readOnly = !editing;
  const actions = useSalesActions(() => {
    onChanged?.();
    dialog.close();
  });

  const [initial] = useState(() => {
    const now = businessNow();
    const form = invoice
      ? formFromInvoice(invoice)
      : emptySalesForm(
          businessToday().format("YYYY-MM-DD"),
          now.format("HH:mm:ss"),
          { memo: "Bán hàng", reason: "Xuất kho bán hàng" },
        );
    const lines = invoice ? linesFromInvoice(invoice) : [newSalesLine()];
    return { form, lines, gifts: invoice?.gift_skips ?? [] };
  });
  const [form, setForm] = useState<SalesFormState>(initial.form);
  const [lines, setLines] = useState<SalesLineDraft[]>(initial.lines);
  const [giftSkips, setGiftSkips] = useState<number[]>(initial.gifts);
  const [giftChoices, setGiftChoices] = useState<GiftChoices>(() =>
    Object.fromEntries(
      (invoice?.lines ?? [])
        .filter(isAutoGift)
        .map((line) => [Number(line.reward_id), line.sku_id]),
    ),
  );
  const [giftOptions, setGiftOptions] = useState<Record<number, GiftOption[]>>(
    {},
  );
  /** Nháp đã nằm trên máy chủ: lần lưu sau sửa đúng nháp đó, không lập chứng từ mới. */
  const [saved, setSaved] = useState(
    invoice ? { id: invoice.id, version: invoice.version } : null,
  );
  const [tab, setTab] = useState<DocTab>("debit");
  const [goodsTab, setGoodsTab] = useState<"money" | "cost">("money");
  const [showAccounts, setShowAccounts] = useState(true);
  const [expanded, setExpanded] = useState(true);
  const [customerKeyword, setCustomerKeyword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [lineErrors, setLineErrors] = useState<Record<string, SalesLineErrors>>(
    {},
  );
  const [files, setFiles] = useState<PendingDocumentAttachment[]>([]);
  const [saving, setSaving] = useState<"draft" | "send" | null>(null);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [result, setResult] = useState<{
    documents: NonNullable<SentSalesInvoice["documents"]>;
    failedFiles: string[];
  } | null>(null);
  const [barSlot, setBarSlot] = useState<HTMLElement | null>(null);
  const sendKey = useRef({ body: "", key: "" });
  const alertsRef = useRef<HTMLDivElement>(null);
  /** Thông báo lỗi đang hiện ở góc phải; bấm lưu lần nữa thì thay, không chồng lên nhau. */
  const errorToast = useRef<string | number | null>(null);
  const hideErrorToast = () => {
    if (errorToast.current !== null) toast.dismiss(errorToast.current);
    errorToast.current = null;
  };
  /** Tăng mỗi lần báo lỗi, để cuộn tới ô sai đầu tiên sau khi lỗi đã vẽ ra. */
  const [errorShown, setErrorShown] = useState(0);
  useEffect(() => {
    if (!errorShown) return;
    const body = alertsRef.current?.parentElement;
    const target = body?.querySelector(
      '[aria-invalid="true"], .hn-inbound-lines__err, .Mui-error',
    );
    target?.scrollIntoView?.({ block: "center" });
  }, [errorShown]);
  const busy = saving !== null || actions.busy;

  const patch = (next: Partial<SalesFormState>) => {
    setForm((current) => ({ ...current, ...next }));
    setFieldErrors((current) =>
      Object.fromEntries(
        Object.entries(current).filter(([key]) => !(FIELD_OF[key]! in next)),
      ),
    );
  };
  const setExtra = (next: Partial<Record<SalesFormField, string>>) => {
    setForm((current) => ({
      ...current,
      extra: { ...current.extra, ...next },
    }));
    setFieldErrors((current) =>
      Object.fromEntries(
        Object.entries(current).filter(([key]) => !(key in next)),
      ),
    );
  };
  const changeLines = (next: SalesLineDraft[]) => {
    setLines(next);
    if (Object.keys(lineErrors).length) setLineErrors({});
  };

  /* ---- Kho, số chứng từ, tài khoản ---- */
  const warehouseQuery = useActiveWarehouses({ enabled: editing });
  const warehouses = useMemo(
    () =>
      (warehouseQuery.data ?? []).map((row) => ({
        value: String(row.id),
        code: String(row.code),
        name: String(row.name),
      })),
    [warehouseQuery.data],
  );
  const firstWarehouse =
    invoice?.warehouse.id ?? (warehouses.length ? warehouses[0].value : "");
  const rows = useMemo(
    () =>
      firstWarehouse && lines.some((line) => !line.isNote && !line.warehouseId)
        ? lines.map((line) =>
            line.isNote || line.warehouseId
              ? line
              : { ...line, warehouseId: firstWarehouse },
          )
        : lines,
    [lines, firstWarehouse],
  );
  const { goods, notes } = useMemo(() => splitSalesLines(rows), [rows]);
  const warehouseId = goods[0]?.warehouseId || firstWarehouse;
  const usedWarehouses = [...new Set(goods.map((line) => line.warehouseId))];
  const numbers = useQuery({
    meta: { loading: "background" },
    queryKey: ["sales-invoices", "next-number", warehouseId],
    queryFn: () => getNextSalesNumbers(warehouseId),
    enabled: editing && !saved && Boolean(warehouseId),
    staleTime: 0,
    retry: false,
  });
  const accounts = useQuery({
    meta: { loading: "background" },
    queryKey: ["sales-misa-accounts", warehouseId],
    queryFn: () => getSalesMisaAccounts(warehouseId),
    enabled: !priceHidden && Boolean(warehouseId),
    staleTime: 5 * 60_000,
    retry: false,
  });
  const misaOn = accounts.data?.misa_enabled ?? true;
  const invoiceNo = form.invoiceNo || (saved ? "" : numbers.data?.invoice_no);
  const issueNo = form.issueNo || numbers.data?.issue_no || "";

  /* ---- Khách hàng ---- */
  const customer = form.customer;
  const listed = customer !== null && customer.source !== "WALK_IN";
  const customers = useQuery({
    meta: { loading: "background" },
    queryKey: ["sales-invoice-customers", warehouseId, customerKeyword.trim()],
    queryFn: () => searchInvoiceCustomers(warehouseId, customerKeyword.trim()),
    enabled: editing && Boolean(warehouseId),
    staleTime: 30_000,
    retry: false,
  });
  const customerRows = useMemo(
    () => customers.data?.items ?? [],
    [customers.data],
  );
  // Giữ nguyên mảng giữa các lần vẽ: mảng mới làm ô nhập trả về tên đã chọn, xóa chữ đang gõ.
  const customerOptions = useMemo(() => {
    const picked = customer && customer.source !== "WALK_IN" ? [customer] : [];
    return [
      ...customerRows,
      ...picked.filter(
        (one) =>
          !customerRows.some((row) => customerKey(row) === customerKey(one)),
      ),
    ].map((row) => ({ value: customerKey(row), label: customerText(row) }));
  }, [customer, customerRows]);
  const debt = useCustomerDebt({
    invoice,
    form,
    warehouseId,
    exceptId: saved?.id ?? null,
    editing,
  });
  const previousDebt = debt.form.previousDebt;
  /** Đổi khách: công nợ của khách trước không được theo sang; số gõ khi chưa chọn khách thì giữ. */
  const pickCustomer = (next: SalesFormState["customer"]) => {
    if (customer) {
      setExtra({ previous_debt_at: "" });
      patch({ customer: next, previousDebt: "" });
      debt.setAuto(true);
    } else patch({ customer: next });
  };
  const patchWalkIn = (next: {
    name?: string;
    address?: string;
    tax_code?: string;
  }) => {
    const current = customer ?? {
      source: "WALK_IN" as const,
      ref: null,
      code: null,
      name: "",
    };
    patch({ customer: { ...current, ...next } });
  };

  /* ---- Tính tiền ---- */
  const countable = goods.filter(
    (line) => line.productId && line.warehouseId && Number(line.qty) > 0,
  );
  const request = editing
    ? {
        keys: countable.map((line) => line.key),
        input: buildSalesInput(debt.form, countable, notes, {
          choices: giftChoices,
          skips: giftSkips,
        }),
      }
    : null;
  const requestText = request?.keys.length ? JSON.stringify(request) : "";
  const [settled, setSettled] = useState(requestText);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(requestText), 400);
    return () => window.clearTimeout(timer);
  }, [requestText]);
  const active = requestText !== "";
  const calcQuery = useQuery({
    meta: { loading: "background" },
    queryKey: ["sales-invoice-calc", settled],
    queryFn: async () => {
      const body = JSON.parse(settled) as NonNullable<typeof request>;
      return { keys: body.keys, calc: await calculateSalesInvoice(body.input) };
    },
    enabled: active && settled !== "",
    placeholderData: (previous) => previous,
    retry: false,
  });
  const stored: SalesInvoiceCalculation | null = useMemo(
    () =>
      invoice
        ? {
            lines: invoice.lines,
            totals: invoice.totals,
            promotions: {
              applied: invoice.promotions,
              alternatives: [],
              not_met: [],
            },
            other_gifts: invoice.other_gifts,
            pending_gift_choices: [],
            skipped_gifts: [],
            warnings: [],
          }
        : null,
    [invoice],
  );
  const calc = readOnly
    ? stored
    : active
      ? (calcQuery.data?.calc ?? null)
      : null;
  const calculated = useMemo(() => {
    const own = (calc?.lines ?? []).filter((line) => !isAutoGift(line));
    const keys = readOnly
      ? goods.map((line) => line.key)
      : (calcQuery.data?.keys ?? []);
    return new Map(
      keys.flatMap((key, index): Array<[string, SalesInvoiceLine]> =>
        own[index] ? [[key, own[index]]] : [],
      ),
    );
  }, [calc, readOnly, goods, calcQuery.data]);
  const gifts = (calc?.lines ?? []).filter(isAutoGift);
  const pendingGifts = calc?.pending_gift_choices ?? [];
  // Chọn quà rồi thì máy chủ không trả lại danh sách mã được chọn: giữ lại để còn đổi được.
  const [seenPending, setSeenPending] = useState(pendingGifts);
  if (calc && pendingGifts.length && seenPending !== pendingGifts) {
    setSeenPending(pendingGifts);
    setGiftOptions((current) => ({
      ...current,
      ...Object.fromEntries(
        pendingGifts.map((gift) => [gift.reward_id, gift.options]),
      ),
    }));
  }
  const totals = calc?.totals;
  const calcError =
    active && calcQuery.isError ? getMutationErrorMessage(calcQuery.error) : "";

  /* ---- Lưu ---- */
  const snapshot = (
    state: SalesFormState,
    list: SalesLineDraft[],
    skips: number[],
  ) =>
    JSON.stringify([
      state,
      list
        .filter((line) => line.isNote || !isBlankSalesLine(line))
        .map((line) => ({ ...line, key: "" })),
      skips,
    ]);
  const dirty =
    editing &&
    (files.length > 0 ||
      debt.touched ||
      snapshot(form, lines, giftSkips) !==
        snapshot(initial.form, initial.lines, initial.gifts));
  const close = async () => {
    if (saving) return;
    if (
      dirty &&
      !(await actions.confirm({
        title: copy("Đóng mà không lưu?", "Close without saving?"),
        content: copy(
          "Những thay đổi vừa nhập sẽ mất.",
          "Your changes will be lost.",
        ),
        confirmText: copy("Đóng, không lưu", "Close without saving"),
        cancelText: copy("Ở lại", "Stay"),
        tone: "danger",
      }))
    )
      return;
    dialog.close();
  };

  const showErrors = (
    fields: Record<string, string>,
    byLine: Record<string, SalesLineErrors>,
    message: string,
  ) => {
    setFieldErrors(fields);
    setLineErrors(byLine);
    hideErrorToast();
    errorToast.current = toast.error(message);
    // Mở đúng tab đang chứa ô sai đầu tiên.
    const first = Object.keys(fields)[0];
    if (first) setTab(tabOfField(first));
    setErrorShown((current) => current + 1);
  };

  const upload = async (ids: string[]) => {
    const failed: string[] = [];
    for (const entry of files) {
      for (const id of ids) {
        try {
          await uploadDocumentAttachment({
            documentType: "SALES",
            documentId: id,
            file: entry.file,
          });
        } catch {
          failed.push(entry.file.name);
          break;
        }
      }
    }
    return failed;
  };

  const save = async (action: "draft" | "send", print = false) => {
    if (busy) return;
    const fields: Record<string, string> = {};
    if (!form.docDate)
      fields.invoice_date = copy(
        "Chọn ngày chứng từ.",
        "Choose the voucher date.",
      );
    if (action === "send" && !form.customer?.name.trim())
      fields.customer = copy("Chọn khách hàng.", "Choose a customer.");
    const wrong = validateSalesLines(rows, copy);
    if (action === "send")
      for (const gift of pendingGifts)
        wrong[`gift-${gift.reward_id}`] = {
          sku: copy(
            "Chọn quà tặng, hoặc bấm thùng rác để bỏ quà.",
            "Choose the gift, or drop it with the bin.",
          ),
        };
    const empty = goods.length === 0;
    if (Object.keys(fields).length || Object.keys(wrong).length || empty) {
      showErrors(
        fields,
        wrong,
        empty
          ? copy(
              "Chứng từ phải có ít nhất một dòng hàng.",
              "The voucher needs at least one item line.",
            )
          : copy(
              "Kiểm tra lại các ô được báo đỏ.",
              "Check the highlighted fields.",
            ),
      );
      return;
    }
    if (
      action === "send" &&
      usedWarehouses.length > 1 &&
      !(await actions.confirm({
        title: copy(
          `Tách thành ${usedWarehouses.length} chứng từ?`,
          `Split into ${usedWarehouses.length} vouchers?`,
        ),
        content: copy(
          `Hàng xuất từ ${usedWarehouses.map(warehouseCode).join(", ")}. Mỗi kho có một chứng từ và một phiếu xuất riêng, dòng ghi chú đi theo dòng hàng đứng ngay trước nó.`,
          `Goods ship from ${usedWarehouses.map(warehouseCode).join(", ")}. Each warehouse gets its own voucher and issue slip; notes follow the item line right before them.`,
        ),
        confirmText: copy("Tách và gửi", "Split and send"),
      }))
    )
      return;
    if (
      action === "send" &&
      debt.auto &&
      debt.loading &&
      !(await actions.confirm({
        title: copy(
          "Chưa lấy xong công nợ mới",
          "Latest debt is still loading",
        ),
        content: copy(
          `Chứng từ sẽ ghi công nợ cũ ${vnd(Number(previousDebt || 0))}. Chờ MISA trả số mới thì số này có thể đổi.`,
          `The voucher will record a previous debt of ${vnd(Number(previousDebt || 0))}. It may change once MISA answers.`,
        ),
        confirmText: copy("Gửi với số này", "Send with this amount"),
        cancelText: copy("Chờ thêm", "Keep waiting"),
      }))
    )
      return;
    setSaving(action);
    hideErrorToast();
    setFieldErrors({});
    setLineErrors({});
    const input = buildSalesInput(
      debt.form,
      goods,
      notes,
      { choices: giftChoices, skips: giftSkips },
      action,
    );
    const body = JSON.stringify(input);
    if (sendKey.current.body !== body)
      sendKey.current = { body, key: `fe:sales-send:${crypto.randomUUID()}` };
    try {
      const document = await saveSalesInvoice(
        input,
        saved ?? undefined,
        action === "send" ? sendKey.current.key : undefined,
      );
      setSaved({ id: document.id, version: document.version });
      const documents = document.documents?.length
        ? document.documents
        : [document];
      const ids = documents.map((item) => item.id);
      const failedFiles = await upload(ids);
      setFiles([]);
      void queryClient.invalidateQueries({ queryKey: ["sales-invoices"] });
      onChanged?.();
      if (print) onPrint?.(ids);
      if (action === "draft") {
        toast.success(
          copy(
            `Đã lưu nháp ${document.invoice_no}.`,
            `Saved draft ${document.invoice_no}.`,
          ),
        );
        if (failedFiles.length)
          toast.error(
            copy(
              `Chưa tải lên được: ${failedFiles.join(", ")}. Mở lại chứng từ để đính kèm.`,
              `Not uploaded: ${failedFiles.join(", ")}. Open the voucher again to attach.`,
            ),
          );
        dialog.close();
        return;
      }
      setResult({ documents, failedFiles });
    } catch (failure) {
      const draft = savedDraft(failure);
      if (draft) {
        setSaved({ id: draft.id, version: draft.version });
        setForm((current) => ({ ...current, invoiceNo: draft.invoice_no }));
        void queryClient.invalidateQueries({ queryKey: ["sales-invoices"] });
        onChanged?.();
      }
      const raw = extractFieldErrorsRaw(failure);
      const split = splitSalesServerErrors(raw ?? {}, goods);
      const { code } = normalizeError(failure);
      const mapped =
        Object.keys(split.fields).length + Object.keys(split.lines).length > 0;
      const message = mapped
        ? split.rest.join(" ") ||
          copy(
            "Kiểm tra lại các ô được báo đỏ.",
            "Check the highlighted fields.",
          )
        : (serverMessage(failure) ?? getMutationErrorMessage(failure));
      showErrors(
        split.fields,
        split.lines,
        draft
          ? `${message} ${copy(
              `Đã lưu nháp ${draft.invoice_no}, kho chưa thấy phiếu xuất.`,
              `Saved as draft ${draft.invoice_no}; the warehouse sees nothing yet.`,
            )}`
          : code === "STALE_VERSION" || code === "PRECONDITION_FAILED"
            ? copy(
                "Chứng từ vừa được người khác sửa. Đóng và mở lại để lấy bản mới.",
                "Someone else just changed this voucher. Close and reopen it.",
              )
            : message,
      );
    } finally {
      setSaving(null);
    }
  };

  const warehouseCode = (id: string) =>
    warehouses.find((row) => row.value === id)?.code ?? id;

  /* ---- Các ô nhập ---- */
  const disabled = readOnly || busy;
  const cell = (size: Size, node: React.ReactNode, key?: string) => (
    <Grid key={key} size={{ xs: 12, sm: size }}>
      {node}
    </Grid>
  );
  const input = (
    label: string,
    value: string,
    onChange: (value: string) => void,
    size: Size = 6,
    options: {
      error?: string;
      max?: number;
      digits?: boolean;
      locked?: boolean;
      placeholder?: string;
      multiline?: boolean;
      type?: string;
      help?: string;
    } = {},
  ) =>
    cell(
      size,
      <UiTextField
        label={label}
        fullWidth
        value={value}
        type={options.type}
        disabled={disabled || options.locked}
        placeholder={options.placeholder}
        multiline={options.multiline}
        minRows={options.multiline ? 2 : undefined}
        error={Boolean(options.error)}
        helperText={options.error || options.help}
        onChange={(event) =>
          onChange(
            options.digits
              ? event.target.value.replace(/\D/g, "")
              : event.target.value,
          )
        }
        slotProps={{
          htmlInput: {
            maxLength: options.max ?? 255,
            ...(options.digits ? { inputMode: "numeric" as const } : {}),
          },
        }}
      />,
      label,
    );
  const extra = (
    field: SalesFormField,
    label: string,
    size: Size = 6,
    options: Parameters<typeof input>[4] = {},
  ) =>
    input(
      label,
      form.extra[field],
      (value) => setExtra({ [field]: value }),
      size,
      {
        max: SALES_FORM_FIELDS[field],
        ...options,
        error: fieldErrors[field],
      },
    );
  const date = (
    label: string,
    value: string,
    onChange: (value: string, time: string) => void,
    size: Size = 6,
    options: { required?: boolean; time?: string; error?: string } = {},
  ) =>
    cell(
      size,
      <UiFormField
        label={label}
        required={options.required}
        error={Boolean(options.error)}
        helperText={options.error}
      >
        <Box
          className="hn-inbound-draft__date"
          aria-invalid={Boolean(options.error)}
        >
          <UiVuexyDateField
            aria-label={label}
            field="inbound-sales-date"
            value={
              value ? dayjs(`${value}T${options.time || "00:00:00"}`) : null
            }
            format={options.time ? "DD/MM/YYYY HH:mm:ss" : "DD/MM/YYYY"}
            withTime={options.time !== undefined}
            showToday
            disabled={disabled}
            onChange={(next) =>
              onChange(
                next?.format("YYYY-MM-DD") ?? "",
                next?.format("HH:mm:ss") ?? "",
              )
            }
          />
          {value && !disabled && !options.required ? (
            <ActionIconButton
              kind="close"
              className="hn-inbound-draft__date-clear"
              label={copy(`Xóa ${label}`, `Clear ${label}`)}
              onClick={() => onChange("", "")}
            />
          ) : null}
        </Box>
      </UiFormField>,
      label,
    );

  const dueFrom = (docDate: string, days: string) =>
    docDate && days
      ? dayjs(docDate).add(Number(days), "day").format("YYYY-MM-DD")
      : "";
  const dates = (
    <>
      {date(
        copy("Ngày chứng từ", "Voucher date"),
        form.docDate,
        (docDate) => {
          patch({ docDate });
          if (form.extra.due_days)
            setExtra({ due_date: dueFrom(docDate, form.extra.due_days) });
        },
        6,
        { required: true, error: fieldErrors.invoice_date },
      )}
      {date(
        copy("Ngày hạch toán", "Posting date"),
        form.postingDate,
        (postingDate, postingTime) => patch({ postingDate, postingTime }),
        6,
        {
          required: true,
          time: form.postingTime,
          error: fieldErrors.posting_date,
        },
      )}
    </>
  );
  const customerCode = cell(
    6,
    priceHidden ? (
      <UiTextField
        label={copy("Mã khách hàng", "Customer code")}
        fullWidth
        disabled
        value={customer?.code ?? ""}
      />
    ) : (
      <UiAutocomplete
        label={copy("Mã khách hàng", "Customer code")}
        value={listed ? customerKey(customer) : null}
        disabled={disabled}
        loading={customers.isFetching}
        filterMode="server"
        placeholder={copy(
          "Gõ mã hoặc tên khách hàng",
          "Type a customer code or name",
        )}
        onInputChange={(text) =>
          setCustomerKeyword(
            listed && text === customerText(customer) ? "" : text,
          )
        }
        options={customerOptions}
        noOptionsText={copy("Không tìm thấy khách hàng", "No customer found")}
        onChange={(value) =>
          pickCustomer(
            customerRows.find((row) => customerKey(row) === value) ?? null,
          )
        }
        error={Boolean(fieldErrors.customer)}
        helperText={
          fieldErrors.customer ||
          (readOnly
            ? undefined
            : copy(
                "Khách lẻ: để trống mã, gõ tên ở ô bên cạnh.",
                "Walk-in customer: leave blank and type the name.",
              ))
        }
      />
    ),
    "customer-code",
  );
  const customerName = input(
    copy("Tên khách hàng", "Customer name"),
    customer?.name ?? "",
    (name) => patchWalkIn({ name }),
    6,
    { locked: listed },
  );
  const taxCode = (size: Size) =>
    input(
      copy("Mã số thuế/CCCD chủ hộ", "Tax code / owner ID"),
      customer?.tax_code ?? "",
      (tax_code) => patchWalkIn({ tax_code }),
      size,
      { locked: listed, max: 50 },
    );
  const address = (size: Size) =>
    input(
      copy("Địa chỉ", "Address"),
      customer?.address ?? "",
      (value) => patchWalkIn({ address: value }),
      size,
      { locked: listed, max: 500 },
    );
  const seller = extra(
    "employee_name",
    copy("Nhân viên bán hàng", "Salesperson"),
  );
  const terms = priceHidden ? null : (
    <Grid container size={12} spacing={2}>
      {extra("payment_term", copy("Điều khoản thanh toán", "Payment terms"), 4)}
      {input(
        copy("Số ngày được nợ", "Credit days"),
        form.extra.due_days,
        (days) =>
          setExtra({ due_days: days, due_date: dueFrom(form.docDate, days) }),
        4,
        { digits: true, max: 5, error: fieldErrors.due_days },
      )}
      {date(
        copy("Hạn thanh toán", "Due date"),
        form.extra.due_date,
        (due_date) => setExtra({ due_date }),
        4,
        { error: fieldErrors.due_date },
      )}
      {extra("reference", copy("Tham chiếu", "Reference"), 12)}
    </Grid>
  );

  const panes: Record<DocTab, React.ReactNode> = {
    debit: (
      <Grid container spacing={2}>
        {dates}
        {input(
          copy("Số chứng từ", "Voucher no."),
          invoiceNo ?? "",
          (value) => patch({ invoiceNo: value.toUpperCase() }),
          6,
          {
            max: 80,
            error: fieldErrors.invoice_no,
            locked: Boolean(saved) || usedWarehouses.length > 1,
            help:
              readOnly || saved
                ? undefined
                : copy(
                    "Số dự kiến của kho, cấp chính thức khi lưu.",
                    "Expected number; confirmed when saved.",
                  ),
          },
        )}
        {seller}
        {customerCode}
        {customerName}
        {priceHidden ? null : taxCode(6)}
        {extra(
          "contact_name",
          copy("Người liên hệ", "Contact"),
          priceHidden ? 12 : 6,
        )}
        {address(12)}
        {extra("journal_memo", copy("Diễn giải", "Description"), 12)}
        {terms}
      </Grid>
    ),
    issue: (
      <Grid container spacing={2}>
        {dates}
        {input(
          copy("Số phiếu xuất", "Issue slip no."),
          issueNo,
          (value) => patch({ issueNo: value.toUpperCase() }),
          6,
          {
            max: 30,
            error: fieldErrors.issue_no,
            locked: Boolean(invoice?.issue) || usedWarehouses.length > 1,
          },
        )}
        {seller}
        {customerCode}
        {customerName}
        {address(12)}
        {extra("recipient_name", copy("Người nhận", "Recipient"))}
        {extra("issue_reason", copy("Lý do xuất", "Issue reason"))}
        {extra(
          "issue_attachments",
          copy("Kèm theo (số chứng từ gốc)", "Attached original documents"),
          6,
          { digits: true },
        )}
        {terms}
      </Grid>
    ),
    invoice: (
      <Grid container spacing={2}>
        {extra("invoice_template", copy("Mẫu số HĐ", "Invoice template"), 3)}
        {extra("invoice_series", copy("Ký hiệu HĐ", "Invoice series"), 3)}
        {extra("invoice_number", copy("Số hóa đơn", "Invoice no."), 3)}
        {date(
          copy("Ngày HĐ", "Invoice date"),
          form.extra.invoice_date,
          (value) => setExtra({ invoice_date: value }),
          3,
        )}
        {customerCode}
        {customerName}
        {taxCode(3)}
        {extra(
          "invoice_budget_code",
          copy("Mã số ĐVQHNS", "Budget unit code"),
          3,
        )}
        {extra("invoice_id_card", copy("Số CCCD", "Citizen ID"), 3)}
        {extra("invoice_passport", copy("Số hộ chiếu", "Passport no."), 3)}
        {address(6)}
        {extra("invoice_phone", copy("Điện thoại", "Phone"), 3)}
        {extra("invoice_email", "Email", 3, { type: "email" })}
        {extra("invoice_buyer", copy("Người mua hàng", "Buyer"), 3)}
        {date(
          copy("Ngày sinh", "Date of birth"),
          form.extra.invoice_birthday,
          (value) => setExtra({ invoice_birthday: value }),
          3,
        )}
        {extra(
          "invoice_pay_method",
          copy("Hình thức thanh toán", "Payment method"),
          3,
        )}
        {extra(
          "invoice_bank_account",
          copy("Tài khoản ngân hàng", "Bank account"),
          3,
        )}
        {extra("invoice_city", copy("Tỉnh/Thành phố", "Province/City"))}
        {extra("invoice_ward", copy("Xã/Phường", "Ward/Commune"))}
        {terms}
      </Grid>
    ),
    flow: invoice ? <SalesProgress invoice={invoice} /> : null,
  };
  const tabs = [
    { key: "debit", label: copy("Chứng từ ghi nợ", "Debit voucher") },
    ...(form.withOutward
      ? [{ key: "issue", label: copy("Phiếu xuất", "Issue slip") }]
      : []),
    ...(form.withInvoice && !priceHidden
      ? [{ key: "invoice", label: copy("Hóa đơn", "Invoice") }]
      : []),
    ...(readOnly && invoice && !priceHidden
      ? [
          {
            key: "flow",
            label: copy("Tiến trình và nhật ký", "Progress and log"),
          },
        ]
      : []),
  ];
  const shownTab = tabs.some((item) => item.key === tab) ? tab : "debit";

  /* ---- Khối tiền ---- */
  const small = (
    label: string,
    value: string,
    onChange: (value: string) => void,
    className = "",
    locked = false,
  ) =>
    readOnly ? (
      <span>{value ? Number(value).toLocaleString("vi-VN") : 0}</span>
    ) : (
      <InboundPriceInput
        aria-label={label}
        className={className}
        value={value}
        placeholder="0"
        disabled={disabled || locked}
        onChange={onChange}
      />
    );
  const money = (value: number | undefined, negative = false) => {
    const amount = Math.round(value ?? 0);
    return negative && amount ? `−${vnd(amount)}` : vnd(amount);
  };
  const debtAt = debt.form.extra.previous_debt_at;
  const debtNote = priceHidden
    ? ""
    : [
        debtAt
          ? `${copy("Theo MISA lúc", "From MISA at")} ${parseDateTime(debtAt).format("HH:mm, DD/MM/YYYY")}`
          : debt.linked && !debt.auto && !debt.data?.reason
            ? previousDebt
              ? copy("Số nhập tay", "Entered by hand")
              : copy("Chưa lấy từ MISA", "Not taken from MISA")
            : "",
        debtAt && debt.auto && debt.data?.pending_count
          ? `${copy("đã cộng chứng từ MISA chưa ghi sổ", "includes vouchers not yet posted in MISA")}: ${vnd(debt.data.pending_amount)} (${debt.data.pending_count})`
          : "",
        debtAt && Number(previousDebt) < 0
          ? copy("khách đang trả thừa", "customer has overpaid")
          : "",
        debt.loading
          ? copy("đang lấy số mới từ MISA…", "getting the latest from MISA…")
          : debt.failed || debt.data?.error
            ? copy(
                "chưa lấy được số mới từ MISA",
                "could not get the latest from MISA",
              )
            : debt.data?.reason === "NOT_LINKED"
              ? copy(
                  "khách chưa liên kết MISA, nhập tay",
                  "customer is not linked to MISA, enter by hand",
                )
              : debt.data?.reason === "NO_CONNECTION"
                ? copy(
                    "kho chưa nối MISA, nhập tay",
                    "warehouse is not connected to MISA, enter by hand",
                  )
                : "",
      ]
        .filter(Boolean)
        .join("; ")
        .replace(/^./, (first) => first.toUpperCase());
  const slip = form.discountKind === "SLIP";
  const discountTotal = totals
    ? totals.gross_amount - totals.goods_amount + totals.invoice_discount_amount
    : 0;
  const byRate =
    form.discountKind === "PERCENT" || form.discountKind === "ITEM_PERCENT";
  const sums = (
    <dl className="hn-sales__sums" aria-busy={calcQuery.isFetching}>
      <div>
        <dt>{copy("Tổng tiền hàng", "Goods total")}</dt>
        <dd>{money(totals?.gross_amount)}</dd>
      </div>
      {form.discountKind === "NONE" ? null : (
        <div>
          <dt>
            {slip
              ? copy("KM + CK bán hàng", "Promotion + sales discount")
              : copy("Tiền chiết khấu", "Discount")}
          </dt>
          <dd>{money(discountTotal, true)}</dd>
        </div>
      )}
      {totals?.promo_order_amount ? (
        <div>
          <dt>{copy("KM trên tổng đơn", "Order promotion")}</dt>
          <dd>{money(totals.promo_order_amount, true)}</dd>
        </div>
      ) : null}
      <div>
        <dt>{copy("Thuế GTGT", "VAT")}</dt>
        <dd>{money(totals?.vat_amount)}</dd>
      </div>
      {totals?.promo_pay_now_amount ? (
        <div>
          <dt>{copy("KM thanh toán ngay", "Pay-now promotion")}</dt>
          <dd>{money(totals.promo_pay_now_amount, true)}</dd>
        </div>
      ) : null}
      <div>
        <dt>
          {copy("CK thanh toán", "Payment discount")}
          {small(
            copy("% CK thanh toán", "Payment discount %"),
            form.ckTtRate,
            (ckTtRate) => patch({ ckTtRate }),
            "",
            !form.payNow,
          )}
          %
        </dt>
        <dd>{money(totals?.ck_tt_amount, true)}</dd>
      </div>
      {form.payNow || readOnly ? null : (
        <p>
          {copy(
            "Chỉ áp dụng khi chọn “Thu tiền ngay”.",
            "Only applies with “Collect now”.",
          )}
        </p>
      )}
      <div>
        <dt>
          {copy("Cước V/C", "Freight")}
          {small(
            copy("Số thùng tính cước", "Freight boxes"),
            form.freightBoxes,
            (freightBoxes) => patch({ freightBoxes }),
          )}
          {copy("thùng ×", "boxes ×")}
          {small(
            copy("Tiền cước mỗi thùng", "Freight per box"),
            form.freightPerBox,
            (freightPerBox) => patch({ freightPerBox }),
            "wide",
          )}
        </dt>
        <dd>{money(totals?.freight_amount, true)}</dd>
      </div>
      <div className="is-grand">
        <dt>{copy("Tổng tiền thanh toán", "Total payable")}</dt>
        <dd>{money(totals?.total_payment)}</dd>
      </div>
      <div>
        <dt>{copy("Công nợ cũ", "Previous debt")}</dt>
        <dd>
          {small(
            copy("Công nợ cũ", "Previous debt"),
            previousDebt,
            (next) => {
              debt.setAuto(false);
              setExtra({ previous_debt_at: "" });
              patch({ previousDebt: next });
            },
            "wide",
          )}
        </dd>
      </div>
      {debtNote ? (
        <p className="hn-sales__debt" aria-live="polite">
          <span>{debtNote}</span>
          {debt.linked && !readOnly && !debt.data?.reason ? (
            <ActionButton
              kind="refresh"
              appearance="flat"
              disabled={busy || debt.loading}
              onClick={debt.refresh}
            >
              {debt.auto
                ? copy("Lấy lại", "Refresh")
                : copy("Lấy số MISA", "Use MISA amount")}
            </ActionButton>
          ) : null}
        </p>
      ) : null}
      <div>
        <dt>
          <b>{copy("Khách còn phải trả", "Customer owes")}</b>
        </dt>
        <dd>
          <b>{money(totals ? totals.amount_due : Number(previousDebt || 0))}</b>
        </dd>
      </div>
    </dl>
  );

  const badge = invoice && !priceHidden ? badgeOf(invoice) : null;
  const serverActions = (invoice?.actions ?? []).filter(
    (action): action is SalesServerAction =>
      action !== "edit" && action !== "print",
  );
  const sendText = misaOn
    ? copy("Lưu và gửi MISA", "Save and send to MISA")
    : copy("Lưu và gửi kho", "Save and send to warehouse");

  const footer = readOnly ? (
    <>
      <span className="hn-sales__footer-note">
        {priceHidden
          ? copy(
              `Đang xem từ phiếu xuất ${invoice?.issue_no ?? ""}, chỉ xem và không hiện giá.`,
              `Viewing from issue slip ${invoice?.issue_no ?? ""}; read-only, prices hidden.`,
            )
          : null}
      </span>
      {serverActions.map((action) => (
        <ActionButton
          key={action}
          kind={ACTION_KIND[action]}
          appearance="tonal"
          disabled={busy}
          onClick={() => invoice && void actions.run(action, invoice)}
        >
          {actionLabels[action]}
        </ActionButton>
      ))}
      {invoice?.actions.includes("print") && onPrint ? (
        <ActionButton
          kind="print"
          appearance="tonal"
          onClick={() => onPrint([invoice.id])}
        >
          {actionLabels.print}
        </ActionButton>
      ) : null}
      {invoice?.actions.includes("edit") ? (
        <ActionButton
          kind="edit"
          className="hn-inbound-draft__save"
          onClick={() => {
            setEditing(true);
            setTab("debit");
          }}
        >
          {actionLabels.edit}
        </ActionButton>
      ) : null}
      {priceHidden ? (
        <ActionButton
          kind="back"
          className="hn-inbound-draft__save"
          onClick={dialog.close}
        >
          {copy("Quay lại phiếu xuất", "Back to issue slip")}
        </ActionButton>
      ) : null}
    </>
  ) : (
    <>
      <Box component="label" className="hn-inbound-draft__acc-switch">
        <Switch
          size="small"
          checked={showAccounts}
          onChange={(event) => setShowAccounts(event.target.checked)}
          slotProps={{
            input: {
              "aria-label": copy("Hiển thị tài khoản", "Show accounts"),
            },
          }}
        />
        {copy("Hiển thị tài khoản", "Show accounts")}
      </Box>
      <ActionButton
        kind="cancel"
        appearance="tonal"
        disabled={busy}
        onClick={() => void close()}
      />
      {!invoice || invoice.status === "DRAFT" ? (
        <ActionButton
          kind="save"
          appearance="tonal"
          className="hn-inbound-draft__secondary"
          loading={saving === "draft"}
          disabled={busy}
          onClick={() => void save("draft")}
        >
          {copy("Lưu nháp", "Save draft")}
        </ActionButton>
      ) : null}
      <span className="hn-sales__split">
        <ActionButton
          kind="save"
          className="hn-inbound-draft__save"
          loading={saving === "send"}
          disabled={busy}
          onClick={() => void save("send")}
        >
          {sendText}
        </ActionButton>
        <ActionButton
          kind="save"
          icon={<UiIcon name="angle-down" size="sm" />}
          iconOnly
          className="hn-inbound-draft__save"
          aria-label={copy("Chọn cách lưu", "More save options")}
          aria-haspopup="menu"
          disabled={busy}
          onClick={(event) => setMenu(event.currentTarget)}
        />
      </span>
      <Menu
        anchorEl={menu}
        open={Boolean(menu)}
        onClose={() => setMenu(null)}
        anchorOrigin={{ vertical: "top", horizontal: "right" }}
        transformOrigin={{ vertical: "bottom", horizontal: "right" }}
        slotProps={{ paper: { className: "hn-col-menu" } }}
      >
        <MenuItem
          className="hn-col-menu__item"
          onClick={() => {
            setMenu(null);
            void save("send", true);
          }}
        >
          {misaOn
            ? copy("Lưu, gửi MISA và in", "Save, send to MISA and print")
            : copy("Lưu, gửi kho và in", "Save, send to warehouse and print")}
        </MenuItem>
      </Menu>
    </>
  );

  return (
    <>
      <UiDrawer
        {...dialog.dialogProps}
        onClose={() => void close()}
        anchor="right"
        width={expanded ? 1600 : 1040}
        className={`hn-inbound-draft hn-sales${expanded ? " is-expanded" : ""}${readOnly ? " is-view" : ""}`}
        slotProps={{ paper: { role: "dialog", "aria-modal": true } }}
        actions={footer}
        headerEnd={
          <button
            type="button"
            className={`hn-inbound-draft__expand${expanded ? " is-expanded" : ""}`}
            aria-expanded={expanded}
            onClick={() => setExpanded((current) => !current)}
          >
            <span aria-hidden="true" className="hn-inbound-draft__expand-chev">
              <UiIcon name="angle-left" size="sm" />
            </span>
            <span className="hn-inbound-draft__expand-text">
              {expanded ? copy("Thu nhỏ", "Shrink") : copy("Mở rộng", "Expand")}
            </span>
          </button>
        }
        title={
          <Stack
            className="hn-inbound-draft__header"
            direction="row"
            sx={{ alignItems: "center", flexWrap: "wrap", gap: 1 }}
          >
            <span>
              {copy("Chứng từ bán hàng", "Sales voucher")}
              {invoiceNo ? (
                <span className="hn-inbound-draft__doc-no">{invoiceNo}</span>
              ) : null}
              <span className="hn-sales__type">
                {copy("1. Bán hàng hóa trong nước", "1. Domestic goods sale")}
              </span>
            </span>
            <Stack
              direction="row"
              sx={{ alignItems: "center", gap: 2, ml: "auto" }}
            >
              {badge ? (
                <UiStatusBadge tone={badge.tone} label={badge.label} />
              ) : null}
              {priceHidden ? null : (
                <Box sx={{ textAlign: "right", lineHeight: 1.2 }}>
                  <Box sx={{ typography: "caption", color: "text.secondary" }}>
                    {copy("Tổng tiền thanh toán", "Total payable")}
                  </Box>
                  <Box component="b" sx={{ fontSize: 20 }}>
                    {money(totals?.total_payment)}
                  </Box>
                </Box>
              )}
              <ActionIconButton
                kind="close"
                className="hn-inbound-draft__dismiss"
                label={t("common.close")}
                onClick={() => void close()}
                disabled={busy}
              />
            </Stack>
          </Stack>
        }
      >
        <div ref={alertsRef} className="hn-sales__alerts">
          {readOnly && invoice?.misa.error ? (
            <UiAlert
              tone="error"
              title={copy("MISA không nhận", "MISA rejected the request")}
            >
              {invoice.misa.error}
            </UiAlert>
          ) : null}
          {readOnly && invoice?.misa.status === "DIFF" ? (
            <UiAlert tone="warning">
              {copy(
                "Kho xuất khác số lượng MISA đã ghi. Kế toán sửa số lượng trên MISA rồi bấm “Đã xử lý lệch”.",
                "The issued quantity differs from MISA. Correct it in MISA, then click “Mismatch resolved”.",
              )}
            </UiAlert>
          ) : null}
          {readOnly && invoice?.status === "CANCELLED" ? (
            <UiAlert tone="info">
              {copy("Chứng từ đã hủy", "Voucher cancelled")}
              {invoice.cancel_reason ? `: ${invoice.cancel_reason}` : "."}
            </UiAlert>
          ) : null}
          {editing && usedWarehouses.length > 1 ? (
            <UiAlert tone="warning">
              {copy(
                `Hàng xuất từ ${usedWarehouses.length} kho: khi gửi sẽ tách mỗi kho một chứng từ.`,
                `Goods ship from ${usedWarehouses.length} warehouses: sending creates one voucher per warehouse.`,
              )}
            </UiAlert>
          ) : null}
        </div>
        <div className="hn-sales__options">
          {priceHidden ? null : (
            <>
              {([false, true] as const).map((value) => (
                <label key={String(value)}>
                  <input
                    type="radio"
                    name="sales-pay-now"
                    checked={form.payNow === value}
                    disabled={disabled}
                    onChange={() => patch({ payNow: value })}
                  />
                  {value
                    ? copy("Thu tiền ngay", "Collect now")
                    : copy("Chưa thu tiền", "Not collected yet")}
                </label>
              ))}
              {form.payNow ? (
                <div className="hn-sales__pay-method">
                  <UiSelect
                    fullWidth
                    aria-label={copy("Hình thức thu tiền", "Collection method")}
                    value={form.payMethod}
                    disabled={disabled}
                    onChange={(value) =>
                      patch({ payMethod: value as "CASH" | "BANK" })
                    }
                    options={[
                      { value: "CASH", label: copy("Tiền mặt", "Cash") },
                      {
                        value: "BANK",
                        label: copy("Chuyển khoản", "Bank transfer"),
                      },
                    ]}
                  />
                </div>
              ) : null}
            </>
          )}
          <label>
            <input
              type="checkbox"
              checked={form.withOutward}
              disabled={disabled}
              onChange={(event) => patch({ withOutward: event.target.checked })}
            />
            {copy("Kiêm phiếu xuất", "Also issue slip")}
          </label>
          {priceHidden ? null : (
            <label>
              <input
                type="checkbox"
                checked={form.withInvoice}
                disabled={disabled}
                onChange={(event) =>
                  patch({ withInvoice: event.target.checked })
                }
              />
              {copy("Lập kèm hóa đơn", "With invoice")}
            </label>
          )}
        </div>
        <UiTabs
          aria-label={copy("Phần của chứng từ", "Voucher sections")}
          items={tabs}
          value={shownTab}
          onChange={(key) => setTab(key as DocTab)}
        />
        <div className="hn-sales__pane">{panes[shownTab]}</div>
        {shownTab === "flow" ? null : (
          <>
            <div className="hn-sales__goods-bar">
              {priceHidden ? (
                <b>{copy("Hàng xuất", "Goods issued")}</b>
              ) : (
                <>
                  <UiTabs
                    aria-label={copy("Bảng hàng", "Item table")}
                    items={[
                      { key: "money", label: copy("Hàng tiền", "Amounts") },
                      { key: "cost", label: copy("Giá vốn", "Cost") },
                    ]}
                    value={goodsTab}
                    onChange={(key) => setGoodsTab(key as "money" | "cost")}
                  />
                  <div className="hn-sales__tools">
                    <div>
                      {copy("Loại tiền", "Currency")} <b>VND</b>
                    </div>
                    <div>
                      {copy("Chiết khấu", "Discount")}
                      <div className="hn-sales__discount">
                        <UiSelect
                          fullWidth
                          aria-label={copy("Chiết khấu", "Discount")}
                          value={form.discountKind}
                          disabled={disabled}
                          onChange={(value) =>
                            patch({
                              discountKind: value as DiscountKind,
                              discountValue: "",
                            })
                          }
                          options={Object.entries(labels.discount).map(
                            ([value, label]) => ({ value, label }),
                          )}
                        />
                      </div>
                    </div>
                    {byRate || form.discountKind === "AMOUNT" ? (
                      <div className="hn-sales__invoice-discount">
                        {byRate
                          ? copy("% chiết khấu hóa đơn", "Invoice discount %")
                          : copy("Số tiền chiết khấu", "Discount amount")}
                        {small(
                          copy("Chiết khấu hóa đơn", "Invoice discount"),
                          form.discountValue,
                          (discountValue) => patch({ discountValue }),
                          byRate ? "" : "wide",
                        )}
                      </div>
                    ) : null}
                  </div>
                </>
              )}
            </div>
            <SalesLinesEditor
              lines={rows}
              onChange={changeLines}
              calculated={calculated}
              gifts={gifts}
              pendingGifts={pendingGifts}
              giftOptions={giftOptions}
              onPickGift={(rewardId, skuId) => {
                setGiftChoices((current) => ({
                  ...current,
                  [rewardId]: skuId,
                }));
                setLineErrors({});
              }}
              onRemoveGift={(rewardId) => {
                setGiftSkips((current) => [...new Set([...current, rewardId])]);
                setGiftChoices((current) =>
                  Object.fromEntries(
                    Object.entries(current).filter(
                      ([key]) => Number(key) !== rewardId,
                    ),
                  ),
                );
              }}
              promotionCode={(id) =>
                calc?.promotions.applied.find((row) => row.promotion_id === id)
                  ?.code ?? ""
              }
              tab={priceHidden ? "money" : goodsTab}
              discountKind={form.discountKind}
              showAccounts={showAccounts && !priceHidden}
              readOnly={readOnly}
              priceHidden={priceHidden}
              showIssued={readOnly && Boolean(invoice?.issue)}
              accounts={accounts.data}
              customer={customer}
              warehouses={warehouses}
              defaultWarehouseId={firstWarehouse}
              errors={lineErrors}
              busy={busy}
              barSlot={barSlot}
            />
            {calcError ? <UiAlert tone="error">{calcError}</UiAlert> : null}
            {calc?.warnings.length ? (
              <UiAlert tone="warning">
                {[...new Set(calc.warnings.map((row) => row.message))].join(
                  " ",
                )}
              </UiAlert>
            ) : null}
            {calc && !priceHidden ? (
              <SalesPromotionBox
                calc={calc}
                readOnly={readOnly}
                onRestoreGift={(rewardId) =>
                  setGiftSkips((current) =>
                    current.filter((id) => id !== rewardId),
                  )
                }
              />
            ) : null}
            <div className="hn-sales__lower">
              <Grid container spacing={2}>
                {input(
                  copy(
                    "Số đơn hàng từ hệ thống khác",
                    "Order no. from another system",
                  ),
                  form.otherRefNo,
                  (otherRefNo) => patch({ otherRefNo }),
                  4,
                  { max: 80, error: fieldErrors.other_ref_no },
                )}
                {extra(
                  "ecommerce_platform",
                  copy("Sàn thương mại điện tử", "E-commerce platform"),
                  4,
                )}
                {date(
                  copy("Ngày giao hàng thành công", "Delivered on"),
                  form.extra.delivered_date,
                  (value) => setExtra({ delivered_date: value }),
                  4,
                )}
                {extra("shop_name", copy("Tên shop", "Shop name"), 12)}
                {extra("store_code", copy("Mã cửa hàng", "Store code"), 4)}
                {extra("store_name", copy("Tên cửa hàng", "Store name"), 8)}
                {extra(
                  "delivery_place",
                  copy("Địa điểm giao hàng", "Delivery place"),
                  12,
                )}
                {priceHidden ? null : (
                  <>
                    {extra(
                      "other_terms",
                      copy("Điều khoản khác", "Other terms"),
                      12,
                      { multiline: true },
                    )}
                    {extra(
                      "lookup_code",
                      copy("Mã tra cứu HĐĐT", "E-invoice lookup code"),
                      4,
                    )}
                    {extra(
                      "lookup_url",
                      copy("Đường dẫn tra cứu HĐĐT", "E-invoice lookup URL"),
                      8,
                      { type: "url" },
                    )}
                    <Grid size={12}>
                      {saved ? (
                        <DocumentAttachmentsPanel
                          documentType="SALES"
                          documentId={saved.id}
                          disabled={disabled}
                        />
                      ) : (
                        <PendingDocumentAttachments
                          files={files}
                          busy={busy}
                          locked={false}
                          hint={copy(
                            "Dung lượng tối đa 5MB mỗi tệp",
                            "Up to 5MB per file",
                          )}
                          onRemove={(id) =>
                            setFiles((current) =>
                              current.filter((entry) => entry.id !== id),
                            )
                          }
                          onSelect={(picked) =>
                            setFiles((current) => [
                              ...current,
                              ...picked.flatMap((file) => {
                                const check = checkFile(
                                  file,
                                  FILE_RULES.documentAttachment,
                                );
                                if (check.ok)
                                  return [
                                    {
                                      id: crypto.randomUUID(),
                                      file,
                                      status: "selected" as const,
                                    },
                                  ];
                                toast.error(check.message);
                                return [];
                              }),
                            ])
                          }
                        />
                      )}
                    </Grid>
                  </>
                )}
              </Grid>
              {priceHidden ? null : sums}
            </div>
            <div ref={setBarSlot} className="hn-inbound-lines__hbar-slot" />
          </>
        )}
      </UiDrawer>
      {actions.dialogs}
      {result ? (
        <UiDialog
          open
          contentReady
          onClose={dialog.close}
          title={
            misaOn
              ? copy("MISA đã nhận đề nghị", "MISA accepted the request")
              : copy("Đã lập chứng từ", "Voucher created")
          }
          actions={
            <>
              {onPrint ? (
                <ActionButton
                  kind="print"
                  appearance="tonal"
                  onClick={() => onPrint(result.documents.map((row) => row.id))}
                >
                  {actionLabels.print}
                </ActionButton>
              ) : null}
              <ActionButton kind="confirm" onClick={dialog.close}>
                {copy("Xong", "Done")}
              </ActionButton>
            </>
          }
        >
          <Stack spacing={1.5}>
            {result.documents.map((row) => (
              <div key={row.id}>
                <b>{row.invoice_no}</b> · {row.warehouse.code} ·{" "}
                {vnd(row.totals.total_payment)} đ
                <Box sx={{ color: "text.secondary" }}>
                  {row.issue
                    ? copy(
                        `Kho đã có phiếu xuất ${row.issue.doc_no} để quét hàng.`,
                        `Issue slip ${row.issue.doc_no} is ready for the warehouse to scan.`,
                      )
                    : copy(
                        "Chứng từ không kèm phiếu xuất, kho không phải quét.",
                        "No issue slip; nothing for the warehouse to scan.",
                      )}
                </Box>
              </div>
            ))}
            {result.failedFiles.length ? (
              <UiAlert tone="warning">
                {copy(
                  `Chưa tải lên được: ${result.failedFiles.join(", ")}. Mở lại chứng từ để đính kèm.`,
                  `Not uploaded: ${result.failedFiles.join(", ")}. Open the voucher again to attach.`,
                )}
              </UiAlert>
            ) : null}
          </Stack>
        </UiDialog>
      ) : null}
    </>
  );
}

type Size = 3 | 4 | 6 | 8 | 12;

const customerKey = (row: { source: string; ref: string | null }) =>
  `${row.source}:${row.ref ?? ""}`;
const customerText = (row: { code: string | null; name: string }) =>
  row.code ? `${row.code} · ${row.name}` : row.name;

const ACTION_KIND = {
  delete: "delete",
  resend: "refresh",
  resolve_diff: "confirm",
  cancel: "delete",
} as const;

/** Tên trường máy chủ → ô của form, để xóa lỗi khi người dùng sửa ô đó. */
const FIELD_OF: Record<string, keyof SalesFormState> = {
  customer: "customer",
  invoice_no: "invoiceNo",
  issue_no: "issueNo",
  invoice_date: "docDate",
  posting_date: "postingDate",
  discount_value: "discountValue",
  ck_tt_rate: "ckTtRate",
  other_ref_no: "otherRefNo",
};

function tabOfField(field: string): DocTab {
  if (field === "issue_no" || field === "recipient_name") return "issue";
  if (field.startsWith("issue_")) return "issue";
  if (
    field.startsWith("invoice_") &&
    field !== "invoice_no" &&
    field !== "invoice_date"
  )
    return "invoice";
  return "debit";
}

interface FailureBody {
  message?: string;
  error?: {
    details?: { draft?: { id: string; invoice_no: string; version: number } };
  };
}
const failureBody = (error: unknown): FailureBody | undefined =>
  (error as { response?: { data?: FailureBody } }).response?.data;

/** Câu lỗi nghiệp vụ của máy chủ, không ghép thêm mã và chi tiết kỹ thuật đi kèm. */
const serverMessage = (error: unknown) =>
  failureBody(error)?.error?.details ? failureBody(error)?.message : undefined;

/** Gửi MISA không được nhưng nháp đã lưu: máy chủ trả kèm nháp đó trong `details.draft`. */
const savedDraft = (error: unknown) =>
  failureBody(error)?.error?.details?.draft ?? null;
