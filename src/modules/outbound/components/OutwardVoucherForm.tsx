import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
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
  UiIcon,
  UiSelect,
  UiStatusBadge,
  UiTextField,
} from "@/shared/ui";
import { ActionButton, ActionIconButton } from "@/shared/components/actions";
import {
  extractFieldErrorsRaw,
  getMutationErrorMessage,
  normalizeError,
} from "@/shared/api/api-error";
import { useActiveWarehouses } from "@/shared/data/reference-queries";
import { useDialogExit } from "@/shared/utils/useDialogExit";
import { businessNow, businessToday } from "@/shared/utils/date-time";
import { printElement } from "@/shared/utils/print-html";
import { useT } from "@/shared/i18n/useT";
import { usePromotionCopy } from "@/modules/master-data/components/promotion-copy";
import {
  InboundLinesExcelImport,
  type ExcelImportedLine,
} from "@/modules/inbound/components/InboundLinesExcelImport";
import { SalesLinesEditor } from "@/modules/sales/components/SalesLinesEditor";
import { VoucherDateField } from "@/modules/sales/components/VoucherDateField";
import {
  applySalesSku,
  isBlankSalesLine,
  newSalesLine,
  splitSalesLines,
  splitSalesServerErrors,
  validateSalesLines,
  type SalesLineDraft,
  type SalesLineErrors,
} from "@/modules/sales/components/sales-draft";
import {
  customerKey,
  customerText,
  savedDraft,
  serverMessage,
} from "@/modules/sales/components/sales-form-parts";
import { useSalesBadge } from "@/modules/sales/components/sales-invoice-status";
import type { SalesServerAction } from "@/modules/sales/components/useSalesActions";
import {
  fetchOutboundDetail,
  type OutboundDetail,
} from "@/modules/outbound/services/alignedOutboundService";
import {
  getOutwardOptions,
  getOutwardSource,
  OUTWARD_FORM_FIELDS,
  saveOutwardVoucher,
  searchOutwardCustomers,
  searchOutwardSources,
  type OutwardFormField,
  type OutwardType,
  type OutwardVoucher,
  type SentOutwardVoucher,
} from "@/modules/outbound/services/outward-voucher.service";
import {
  buildOutwardInput,
  emptyOutwardForm,
  formFromOutward,
  linesFromOutward,
  OUTWARD_REASON,
  viewLine,
  type OutwardFormState,
} from "./outward-draft";
import { OutboundIssuePrintDocument } from "./OutboundIssuePrintDocument";
import {
  useAllowedOutwardActions,
  useOutwardActionLabels,
  useOutwardActions,
} from "./useOutwardActions";
import "@/modules/inbound/components/inbound-draft.css";
import "@/modules/sales/components/sales-invoice.css";
import "@/modules/inbound/pages/inbound-scan-drawer.css";
import "./outbound-detail-drawer.css";

type Size = 3 | 4 | 6 | 8 | 12;

const ACTION_KIND = {
  delete: "delete",
  resend: "refresh",
  resolve_diff: "confirm",
  cancel: "delete",
} as const;

export interface OutwardVoucherFormProps {
  /** null = lập phiếu mới. */
  voucher: OutwardVoucher | null;
  /** "view": xem trước, bấm Sửa mới sửa (nếu còn sửa được). */
  mode: "edit" | "view";
  onClose: () => void;
  /** Phiếu vừa lưu, gửi, hủy…: trang cha tải lại danh sách. */
  onChanged: () => void;
}

/**
 * Phiếu xuất kho lập ngay ở trang Xuất kho, theo đúng "Phiếu xuất kho" của MISA: chọn loại, có
 * thể lấy hàng từ chứng từ bán hàng, lưu nháp hoặc lưu rồi gửi MISA. Không có giá.
 */
export function OutwardVoucherForm({
  voucher,
  mode,
  onClose,
  onChanged,
}: OutwardVoucherFormProps) {
  const t = useT();
  const copy = usePromotionCopy();
  const badgeOf = useSalesBadge();
  const actionLabels = useOutwardActionLabels();
  const allowedOf = useAllowedOutwardActions();
  const queryClient = useQueryClient();
  const dialog = useDialogExit(onClose);
  const [editing, setEditing] = useState(mode === "edit");
  const readOnly = !editing;
  const actions = useOutwardActions(() => {
    onChanged();
    dialog.close();
  });

  const [initial] = useState(() => ({
    form: voucher
      ? formFromOutward(voucher)
      : emptyOutwardForm(
          businessToday().format("YYYY-MM-DD"),
          businessNow().format("HH:mm:ss"),
        ),
    lines: voucher
      ? linesFromOutward(voucher.lines, voucher.line_notes)
      : [newSalesLine()],
  }));
  const [form, setForm] = useState<OutwardFormState>(initial.form);
  const [lines, setLines] = useState<SalesLineDraft[]>(initial.lines);
  /** Nháp đã nằm trên máy chủ: lần lưu sau sửa đúng nháp đó, không lập phiếu mới. */
  const [saved, setSaved] = useState(
    voucher ? { id: voucher.id, version: voucher.version } : null,
  );
  const [showAccounts, setShowAccounts] = useState(true);
  const [expanded, setExpanded] = useState(true);
  const [customerKeyword, setCustomerKeyword] = useState("");
  const [sourceKeyword, setSourceKeyword] = useState("");
  const [loadingSource, setLoadingSource] = useState(false);
  const [excelOpen, setExcelOpen] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [lineErrors, setLineErrors] = useState<Record<string, SalesLineErrors>>(
    {},
  );
  const [saving, setSaving] = useState<"draft" | "send" | null>(null);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [result, setResult] = useState<NonNullable<
    SentOutwardVoucher["documents"]
  > | null>(null);
  const [printing, setPrinting] = useState<OutboundDetail[] | null>(null);
  const printRef = useRef<HTMLDivElement>(null);
  const [barSlot, setBarSlot] = useState<HTMLElement | null>(null);
  const sendKey = useRef({ body: "", key: "" });
  const alertsRef = useRef<HTMLDivElement>(null);
  /** Lỗi hiện ở góc phải; bấm lưu lần nữa thì thay, không chồng lên nhau. */
  const errorToast = useRef<string | number | null>(null);
  const hideErrorToast = () => {
    if (errorToast.current !== null) toast.dismiss(errorToast.current);
    errorToast.current = null;
  };
  const [errorShown, setErrorShown] = useState(0);
  useEffect(() => {
    if (!errorShown) return;
    alertsRef.current?.parentElement
      ?.querySelector(
        '[aria-invalid="true"], .hn-inbound-lines__err, .Mui-error',
      )
      ?.scrollIntoView?.({ block: "center" });
  }, [errorShown]);
  const busy = saving !== null || actions.busy || loadingSource;
  const disabled = readOnly || busy;

  const clearErrors = (...names: string[]) =>
    setFieldErrors((current) =>
      Object.fromEntries(
        Object.entries(current).filter(([key]) => !names.includes(key)),
      ),
    );
  const patch = (next: Partial<OutwardFormState>, ...errors: string[]) => {
    setForm((current) => ({ ...current, ...next }));
    clearErrors(...errors);
  };
  const setExtra = (field: OutwardFormField, value: string) => {
    setForm((current) => ({
      ...current,
      extra: { ...current.extra, [field]: value },
    }));
    clearErrors(field);
  };
  const changeLines = (next: SalesLineDraft[]) => {
    setLines(next);
    if (Object.keys(lineErrors).length) setLineErrors({});
  };

  /* ---- Kho, số phiếu, tài khoản ---- */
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
    voucher?.warehouse.id ?? (warehouses.length ? warehouses[0].value : "");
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
  const warehouseCode = (id: string) =>
    warehouses.find((row) => row.value === id)?.code ?? id;
  const options = useQuery({
    meta: { loading: "background" },
    queryKey: ["outward-vouchers", "options", warehouseId],
    queryFn: () => getOutwardOptions(warehouseId),
    enabled: editing && Boolean(warehouseId),
    staleTime: 0,
    retry: false,
  });
  const misaOn = options.data?.misa_enabled ?? true;
  const issueNo = form.issueNo || (saved ? "" : (options.data?.issue_no ?? ""));

  /* ---- Khách hàng ---- */
  const customer = form.customer;
  const listed = customer !== null && customer.source !== "WALK_IN";
  const customers = useQuery({
    meta: { loading: "background" },
    queryKey: [
      "outward-vouchers",
      "customers",
      warehouseId,
      customerKeyword.trim(),
    ],
    queryFn: () => searchOutwardCustomers(warehouseId, customerKeyword.trim()),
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
  const patchCustomer = (next: {
    name?: string;
    address?: string;
    phone?: string;
  }) =>
    patch(
      {
        customer: {
          ...(customer ?? {
            source: "WALK_IN" as const,
            ref: null,
            code: null,
            name: "",
          }),
          ...next,
        },
      },
      "customer",
    );

  /* ---- Lấy dữ liệu từ chứng từ bán hàng ---- */
  const source = form.source;
  const sources = useQuery({
    meta: { loading: "background" },
    queryKey: ["outward-vouchers", "sources", sourceKeyword.trim()],
    queryFn: () => searchOutwardSources(sourceKeyword.trim()),
    enabled: editing && form.type === "SALE",
    staleTime: 10_000,
    retry: false,
  });
  const sourceOptions = useMemo(() => {
    const found = (sources.data?.items ?? []).map((row) => ({
      value: row.id,
      label: [
        row.invoice_no,
        row.customer_name,
        row.outward_no
          ? copy(
              `đã có phiếu xuất ${row.outward_no}`,
              `already issued by ${row.outward_no}`,
            )
          : row.warehouse_code,
      ].join(" · "),
      disabled: Boolean(row.outward_no),
    }));
    return source && !found.some((row) => row.value === source.id)
      ? [...found, { value: source.id, label: source.invoice_no }]
      : found;
  }, [sources.data, source, copy]);
  const pickSource = async (id: string | null) => {
    if (!id) return patch({ source: null }, "source_invoice_id");
    if (
      goods.length &&
      !(await actions.confirm({
        title: copy("Thay hàng trên phiếu?", "Replace the items?"),
        content: copy(
          "Khách hàng, người nhận và các dòng hàng đang có sẽ được thay bằng dữ liệu của chứng từ bán hàng.",
          "The customer, recipient and current lines will be replaced with the sales voucher's data.",
        ),
        confirmText: copy("Lấy dữ liệu", "Load data"),
      }))
    )
      return;
    setLoadingSource(true);
    try {
      const data = await getOutwardSource(id);
      setForm((current) => ({
        ...current,
        source: { id: data.id, invoice_no: data.invoice_no },
        customer: data.customer,
        extra: {
          ...current.extra,
          recipient_name: String(data.form.recipient_name ?? ""),
          employee_code: String(data.form.employee_code ?? ""),
          employee_name: String(data.form.employee_name ?? ""),
        },
      }));
      setLines(linesFromOutward(data.lines, data.line_notes));
      setFieldErrors({});
      setLineErrors({});
    } catch (failure) {
      const message = Object.values(extractFieldErrorsRaw(failure) ?? {})[0];
      toast.error(message || getMutationErrorMessage(failure));
    } finally {
      setLoadingSource(false);
    }
  };
  const pickType = (type: OutwardType) =>
    setForm((current) => ({
      ...current,
      type,
      source: type === "SALE" ? current.source : null,
      extra: {
        ...current.extra,
        // Người lập đã gõ lý do riêng thì giữ nguyên.
        ...(current.extra.issue_reason === OUTWARD_REASON[current.type]
          ? { issue_reason: OUTWARD_REASON[type] }
          : {}),
      },
    }));

  const importExcel = (
    found: ExcelImportedLine[],
    how: "append" | "replace",
  ) => {
    const added = found.map((row) => ({
      ...applySalesSku(newSalesLine(warehouseId), row.sku),
      qty: String(row.qty),
    }));
    changeLines([
      ...(how === "replace"
        ? []
        : rows.filter((line) => line.isNote || !isBlankSalesLine(line))),
      ...added,
    ]);
    setExcelOpen(false);
  };

  /* ---- Lưu ---- */
  const snapshot = (state: OutwardFormState, list: SalesLineDraft[]) =>
    JSON.stringify([
      state,
      list
        .filter((line) => line.isNote || !isBlankSalesLine(line))
        .map((line) => ({ ...line, key: "" })),
    ]);
  /** Bản đã nằm trên máy chủ: đóng form lúc này không mất gì. */
  const [baseline, setBaseline] = useState(() =>
    snapshot(initial.form, initial.lines),
  );
  const dirty = editing && snapshot(form, lines) !== baseline;
  const markSaved = (id: string, version: number, no: string) => {
    const next = { ...form, issueNo: no };
    setSaved({ id, version });
    setForm(next);
    setBaseline(snapshot(next, lines));
    void queryClient.invalidateQueries({ queryKey: ["outward-vouchers"] });
    onChanged();
  };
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
    setErrorShown((current) => current + 1);
  };

  /** In phiếu của kho vừa sinh ra; hai kho thì in liền hai phiếu. */
  const print = async (issueIds: string[]) => {
    try {
      const details = await Promise.all(issueIds.map(fetchOutboundDetail));
      flushSync(() => setPrinting(details));
      if (printRef.current)
        await printElement(printRef.current, {
          title: `Phieu_xuat_${details.map((row) => row.document.code).join("_")}`,
        });
    } catch {
      toast.error(t("inbound.print.error"));
    } finally {
      setPrinting(null);
    }
  };

  const save = async (action: "draft" | "send", thenPrint = false) => {
    if (busy) return;
    const redFields = copy(
      "Kiểm tra lại các ô được báo đỏ.",
      "Check the highlighted fields.",
    );
    const fields: Record<string, string> = {};
    if (!form.docDate)
      fields.doc_date = copy("Chọn ngày chứng từ.", "Choose the voucher date.");
    if (action === "send" && !customer?.name.trim()) {
      if (form.type === "SALE")
        fields.customer = copy("Chọn khách hàng.", "Choose a customer.");
      else if (!form.extra.recipient_name.trim())
        fields.recipient_name = copy(
          "Nhập người nhận hoặc chọn khách hàng.",
          "Enter the recipient or choose a customer.",
        );
    }
    const wrong = validateSalesLines(rows, copy);
    if (
      Object.keys(fields).length ||
      Object.keys(wrong).length ||
      !goods.length
    )
      return showErrors(
        fields,
        wrong,
        goods.length
          ? redFields
          : copy(
              "Phiếu phải có ít nhất một dòng hàng.",
              "The slip needs at least one item line.",
            ),
      );
    if (
      action === "send" &&
      usedWarehouses.length > 1 &&
      !(await actions.confirm({
        title: copy(
          `Tách thành ${usedWarehouses.length} phiếu xuất?`,
          `Split into ${usedWarehouses.length} issue slips?`,
        ),
        content: copy(
          `Hàng xuất từ ${usedWarehouses.map(warehouseCode).join(", ")}. Mỗi kho có một phiếu riêng, dòng ghi chú đi theo dòng hàng đứng ngay trước nó.`,
          `Goods ship from ${usedWarehouses.map(warehouseCode).join(", ")}. Each warehouse gets its own slip; notes follow the item line right before them.`,
        ),
        confirmText: copy("Tách và gửi", "Split and send"),
      }))
    )
      return;
    setSaving(action);
    hideErrorToast();
    setFieldErrors({});
    setLineErrors({});
    const input = buildOutwardInput(form, goods, notes, action);
    const body = JSON.stringify(input);
    if (sendKey.current.body !== body)
      sendKey.current = { body, key: `fe:outward-send:${crypto.randomUUID()}` };
    try {
      const document = await saveOutwardVoucher(
        input,
        saved ?? undefined,
        action === "send" ? sendKey.current.key : undefined,
      );
      markSaved(document.id, document.version, document.issue_no);
      if (action === "draft") {
        toast.success(
          copy(
            `Đã lưu nháp ${document.issue_no}.`,
            `Saved draft ${document.issue_no}.`,
          ),
        );
        dialog.close();
        return;
      }
      const documents = document.documents?.length
        ? document.documents
        : [document];
      setResult(documents);
      if (thenPrint) await print(issueIds(documents));
    } catch (failure) {
      const draft = savedDraft(failure);
      if (draft) markSaved(draft.id, draft.version, draft.invoice_no);
      const split = splitSalesServerErrors(
        extractFieldErrorsRaw(failure) ?? {},
        goods,
      );
      const { code } = normalizeError(failure);
      const mapped =
        Object.keys(split.fields).length + Object.keys(split.lines).length > 0;
      const message = mapped
        ? split.rest.join(" ") || redFields
        : (serverMessage(failure) ?? getMutationErrorMessage(failure));
      showErrors(
        split.fields,
        split.lines,
        draft
          ? `${message.replace(/[.\s]*$/, ".")} ${copy(
              `Đã lưu nháp ${draft.invoice_no}, kho chưa thấy phiếu.`,
              `Saved as draft ${draft.invoice_no}; the warehouse sees nothing yet.`,
            )}`
          : code === "STALE_VERSION" || code === "PRECONDITION_FAILED"
            ? copy(
                "Phiếu vừa được người khác sửa. Đóng và mở lại để lấy bản mới.",
                "Someone else just changed this slip. Close and reopen it.",
              )
            : message,
      );
    } finally {
      setSaving(null);
    }
  };

  /* ---- Các ô nhập ---- */
  const cell = (size: Size, node: React.ReactNode) => (
    <Grid size={{ xs: 12, sm: size }}>{node}</Grid>
  );
  const input = (
    label: string,
    value: string,
    onChange: (value: string) => void,
    size: Size = 6,
    more: {
      error?: string;
      help?: string;
      max?: number;
      digits?: boolean;
      locked?: boolean;
      required?: boolean;
    } = {},
  ) =>
    cell(
      size,
      <UiTextField
        label={label}
        fullWidth
        required={more.required}
        value={value}
        disabled={disabled || more.locked}
        error={Boolean(more.error)}
        helperText={more.error || more.help}
        onChange={(event) =>
          onChange(
            more.digits
              ? event.target.value.replace(/\D/g, "")
              : event.target.value,
          )
        }
        slotProps={{
          htmlInput: {
            maxLength: more.max ?? 255,
            ...(more.digits ? { inputMode: "numeric" as const } : {}),
          },
        }}
      />,
    );
  const extra = (
    field: OutwardFormField,
    label: string,
    more: { digits?: boolean; required?: boolean } = {},
  ) =>
    input(label, form.extra[field], (value) => setExtra(field, value), 6, {
      ...more,
      max: OUTWARD_FORM_FIELDS[field],
      error: fieldErrors[field],
    });

  const typeLabels: Record<OutwardType, string> = {
    SALE: copy("1. Bán hàng", "1. Sales"),
    OTHER: copy("Khác", "Other"),
  };
  const badge = voucher ? badgeOf(voucher) : null;
  const viewed = useMemo(
    () =>
      new Map(
        readOnly && voucher
          ? goods.flatMap((line, index) =>
              voucher.lines[index]
                ? [[line.key, viewLine(voucher.lines[index])] as const]
                : [],
            )
          : [],
      ),
    [readOnly, voucher, goods],
  );
  const allowed = allowedOf(voucher?.actions ?? []);
  const serverActions = allowed.filter(
    (action): action is SalesServerAction =>
      action !== "edit" && action !== "print",
  );
  const sendText = misaOn
    ? copy("Lưu và gửi MISA", "Save and send to MISA")
    : copy("Lưu và gửi kho", "Save and send to warehouse");

  const footer = readOnly ? (
    <>
      <span className="hn-sales__footer-note" />
      {serverActions.map((action) => (
        <ActionButton
          key={action}
          kind={ACTION_KIND[action]}
          appearance="tonal"
          disabled={busy}
          onClick={() => voucher && void actions.run(action, voucher)}
        >
          {actionLabels[action]}
        </ActionButton>
      ))}
      {allowed.includes("print") && voucher?.issue ? (
        <ActionButton
          kind="print"
          appearance="tonal"
          disabled={printing !== null}
          onClick={() => voucher.issue && void print([voucher.issue.id])}
        >
          {copy("In phiếu xuất", "Print issue slip")}
        </ActionButton>
      ) : null}
      {allowed.includes("edit") ? (
        <ActionButton
          kind="edit"
          className="hn-inbound-draft__save"
          onClick={() => setEditing(true)}
        >
          {copy("Sửa", "Edit")}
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
      {voucher && allowed.includes("delete") ? (
        <ActionButton
          kind="delete"
          appearance="tonal"
          disabled={busy}
          onClick={() =>
            void actions.run("delete", {
              ...voucher,
              version: saved?.version ?? voucher.version,
            })
          }
        >
          {actionLabels.delete}
        </ActionButton>
      ) : null}
      <ActionButton
        kind="cancel"
        appearance="tonal"
        disabled={busy}
        onClick={() => void close()}
      />
      {!voucher || voucher.status === "DRAFT" ? (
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
              {copy("Phiếu xuất kho", "Issue slip")}
              {issueNo ? (
                <span className="hn-inbound-draft__doc-no">{issueNo}</span>
              ) : null}
            </span>
            <Stack
              direction="row"
              sx={{ alignItems: "center", gap: 2, ml: "auto" }}
            >
              {badge ? (
                <UiStatusBadge tone={badge.tone} label={badge.label} />
              ) : null}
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
          {voucher?.misa.error ? (
            <UiAlert
              tone="error"
              title={copy("MISA không nhận", "MISA rejected the request")}
            >
              {voucher.misa.error}
            </UiAlert>
          ) : null}
          {readOnly && voucher?.misa.status === "DIFF" ? (
            <UiAlert tone="warning">
              {copy(
                "Kho xuất khác số lượng MISA đã ghi. Sửa số lượng trên MISA rồi bấm “Đã xử lý lệch”.",
                "The issued quantity differs from MISA. Correct it in MISA, then click “Mismatch resolved”.",
              )}
            </UiAlert>
          ) : null}
          {voucher?.status === "CANCELLED" ? (
            <UiAlert tone="info">
              {copy("Phiếu đã hủy", "Slip cancelled")}
              {voucher.cancel_reason ? `: ${voucher.cancel_reason}` : "."}
            </UiAlert>
          ) : null}
          {editing && usedWarehouses.length > 1 ? (
            <UiAlert tone="warning">
              {copy(
                `Hàng xuất từ ${usedWarehouses.length} kho: khi gửi sẽ tách mỗi kho một phiếu.`,
                `Goods ship from ${usedWarehouses.length} warehouses: sending creates one slip per warehouse.`,
              )}
            </UiAlert>
          ) : null}
        </div>
        <Grid container spacing={2}>
          {cell(
            6,
            <UiSelect
              fullWidth
              searchable={false}
              label={copy("Loại phiếu xuất", "Issue type")}
              value={form.type}
              disabled={disabled}
              onChange={(value) => pickType(value as OutwardType)}
              options={(["SALE", "OTHER"] as const).map((value) => ({
                value,
                label: typeLabels[value],
              }))}
            />,
          )}
          {form.type === "SALE"
            ? cell(
                6,
                <UiAutocomplete
                  label={copy("Số chứng từ bán hàng", "Sales voucher no.")}
                  value={source?.id ?? null}
                  disabled={disabled}
                  loading={sources.isFetching || loadingSource}
                  filterMode="server"
                  placeholder={copy(
                    "Nhập số chứng từ để lấy dữ liệu",
                    "Type a voucher no. to load its data",
                  )}
                  onInputChange={(text) =>
                    setSourceKeyword(
                      source && text.startsWith(source.invoice_no) ? "" : text,
                    )
                  }
                  options={sourceOptions}
                  noOptionsText={
                    sourceKeyword.trim()
                      ? copy("Không tìm thấy chứng từ", "No voucher found")
                      : copy(
                          "Chưa có chứng từ nào chờ lập phiếu xuất",
                          "No vouchers waiting for an issue slip",
                        )
                  }
                  onChange={(value) =>
                    void pickSource(value ? String(value) : null)
                  }
                  error={Boolean(fieldErrors.source_invoice_id)}
                  helperText={
                    fieldErrors.source_invoice_id ||
                    (readOnly
                      ? undefined
                      : copy(
                          "Chỉ lấy được chứng từ không kiêm phiếu xuất. Không có thì để trống.",
                          "Only vouchers saved without an issue slip. Leave blank if none.",
                        ))
                  }
                />,
              )
            : null}
          {/* Loại Khác không có ô chứng từ bán hàng: chừa chỗ để các hàng dưới vẫn thẳng cột. */}
          {form.type === "OTHER" ? cell(6, null) : null}
          {cell(
            6,
            <VoucherDateField
              label={copy("Ngày chứng từ", "Voucher date")}
              value={form.docDate}
              required
              disabled={disabled}
              error={fieldErrors.doc_date}
              onChange={(docDate) => patch({ docDate }, "doc_date")}
            />,
          )}
          {cell(
            6,
            <VoucherDateField
              label={copy("Ngày hạch toán", "Posting date")}
              value={form.postingDate}
              time={form.postingTime}
              required
              disabled={disabled}
              error={fieldErrors.posting_date}
              onChange={(postingDate, postingTime) =>
                patch({ postingDate, postingTime }, "posting_date")
              }
            />,
          )}
          {input(
            copy("Số phiếu xuất", "Issue slip no."),
            issueNo,
            (value) => patch({ issueNo: value.toUpperCase() }, "issue_no"),
            6,
            {
              max: 30,
              error: fieldErrors.issue_no,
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
          {extra("employee_name", copy("Nhân viên bán hàng", "Salesperson"))}
          {cell(
            6,
            <UiAutocomplete
              label={copy("Mã khách hàng", "Customer code")}
              required={form.type === "SALE"}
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
              noOptionsText={copy(
                "Không tìm thấy khách hàng",
                "No customer found",
              )}
              onChange={(value) =>
                patch(
                  {
                    customer:
                      customerRows.find((row) => customerKey(row) === value) ??
                      null,
                  },
                  "customer",
                  "recipient_name",
                )
              }
              error={Boolean(fieldErrors.customer)}
              helperText={fieldErrors.customer}
            />,
          )}
          {input(
            copy("Tên khách hàng", "Customer name"),
            customer?.name ?? "",
            (name) => patchCustomer({ name }),
            6,
            { locked: listed },
          )}
          {input(
            copy("Địa chỉ", "Address"),
            customer?.address ?? "",
            (address) => patchCustomer({ address }),
            6,
            { max: 500 },
          )}
          {input(
            copy("Điện thoại", "Phone"),
            customer?.phone ?? "",
            (phone) => patchCustomer({ phone }),
            6,
            { max: 50 },
          )}
          {extra("recipient_name", copy("Người nhận", "Recipient"))}
          {extra("issue_reason", copy("Lý do xuất", "Issue reason"))}
          {extra(
            "issue_attachments",
            copy("Kèm theo (số chứng từ gốc)", "Attached original documents"),
            { digits: true },
          )}
          {extra("reference", copy("Tham chiếu", "Reference"))}
        </Grid>
        <div className="hn-sales__goods-bar">
          <b>{copy("Hàng xuất", "Goods issued")}</b>
        </div>
        <SalesLinesEditor
          outward
          lines={rows}
          onChange={changeLines}
          calculated={viewed}
          gifts={[]}
          pendingGifts={[]}
          giftOptions={{}}
          onPickGift={() => undefined}
          onRemoveGift={() => undefined}
          promotionCode={() => ""}
          tab="cost"
          discountKind="NONE"
          showAccounts={showAccounts}
          readOnly={readOnly}
          priceHidden
          showIssued={readOnly && Boolean(voucher?.issue)}
          accounts={options.data}
          customer={customer}
          warehouses={warehouses}
          defaultWarehouseId={warehouseId}
          errors={lineErrors}
          busy={busy}
          barSlot={barSlot}
          extraActions={
            <ActionButton
              kind="import"
              appearance="tonal"
              disabled={busy || !warehouseId}
              onClick={() => setExcelOpen(true)}
            >
              {copy("Nhập dòng từ Excel", "Import lines from Excel")}
            </ActionButton>
          }
        />
        <div ref={setBarSlot} className="hn-inbound-lines__hbar-slot" />
      </UiDrawer>
      {actions.dialogs}
      {excelOpen ? (
        <InboundLinesExcelImport
          open
          warehouseId={warehouseId}
          priceVisible={false}
          canReplace
          onClose={() => setExcelOpen(false)}
          onImport={importExcel}
        />
      ) : null}
      {result ? (
        <UiDialog
          open
          contentReady
          onClose={dialog.close}
          title={
            misaOn
              ? copy("MISA đã nhận phiếu xuất", "MISA accepted the issue slip")
              : copy("Đã lập phiếu xuất", "Issue slip created")
          }
          actions={
            <>
              <ActionButton
                kind="print"
                appearance="tonal"
                disabled={printing !== null}
                onClick={() => void print(issueIds(result))}
              >
                {copy("In phiếu xuất", "Print issue slip")}
              </ActionButton>
              <ActionButton kind="confirm" onClick={dialog.close}>
                {copy("Xong", "Done")}
              </ActionButton>
            </>
          }
        >
          <Stack spacing={1.5}>
            {result.map((row) => (
              <div key={row.id}>
                <b>{row.issue_no}</b> · {row.warehouse.code}
                <Box sx={{ color: "text.secondary" }}>
                  {copy(
                    "Kho đã có phiếu này để quét hàng. Tồn kho trừ khi kho xác nhận xuất.",
                    "The warehouse can now scan this slip. Stock is deducted when the issue is confirmed.",
                  )}
                </Box>
              </div>
            ))}
          </Stack>
        </UiDialog>
      ) : null}
      {printing ? (
        <div className="hn-inbound-print-host" aria-hidden="true">
          <div ref={printRef}>
            {printing.map((detail) => (
              <OutboundIssuePrintDocument
                key={detail.document.id}
                detail={detail}
              />
            ))}
          </div>
        </div>
      ) : null}
    </>
  );
}

const issueIds = (rows: Array<Pick<OutwardVoucher, "issue">>) =>
  rows.flatMap((row) => (row.issue ? [row.issue.id] : []));
