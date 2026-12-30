import "./warranty-dialog.css";
import "./warranty-intake.css";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import dayjs from "dayjs";
import { toast } from "sonner";
import {
  InfoIcon,
  Menu,
  MenuItem,
  Tooltip,
  UiAddressField,
  UiDialog,
  UiFormAutocomplete,
  UiFormField,
  UiIcon,
  UiIconButton,
  UiSelect,
  UiTextField,
  UiVuexyDateField,
} from "@/shared/ui";
import { useActiveWarehouses } from "@/shared/data/reference-queries";
import {
  extractFieldErrorsRaw,
  getApiErrorMessage,
  normalizeError,
} from "@/shared/api/api-error";
import { ActionButton, ActionIconButton } from "@/shared/components/actions";
import { ScanInput } from "@/shared/components/forms/ScanInput";
import { createRowKey } from "@/shared/components/motion/row-key";
import { useCanAny } from "@/shared/components/permission";
import {
  ITEM_STATUS_LABELS,
  businessLabel,
} from "@/shared/constants/business-labels";
import { validatePhone } from "@/shared/constants/validation.constants";
import { useCopy } from "@/shared/i18n/useCopy";
import { useT } from "@/shared/i18n/useT";
import { useDialogExit } from "@/shared/utils/useDialogExit";
import { checkDate, pastDateBounds } from "@/shared/validation/date-rules";
import {
  FILE_RULES,
  acceptAttribute,
  checkFile,
} from "@/shared/validation/file-rules";
import { useMvpDefects } from "@/modules/master-data/hooks/use-mvp-master";
import {
  useCreateWarrantyCase,
  useUploadWarrantyAttachment,
} from "@/modules/warranty/hooks/use-warranty";
import { useIntakeNumbers } from "@/modules/warranty/hooks/use-intake-numbers";
import {
  INTAKE_MAX_ROWS,
  INTAKE_NUMBER_MAX_LENGTH,
  checkIntakeCodes,
  getIntakeNumbers,
  type IntakeCheck,
  type IntakeCustomer,
} from "@/modules/warranty/services/warranty-intake.service";
import type {
  CreateWarrantyCaseRequest,
  WarrantyCase,
  WarrantyIdentificationType,
} from "@/modules/warranty/types";
import { IntakeCustomerField } from "./IntakeCustomerField";
import { IntakeDefectDialog } from "./IntakeDefectDialog";
import { IntakeMachineInfo, type MachineInfoTarget } from "./IntakeMachineInfo";
import { IntakeMachineTable } from "./IntakeMachineTable";
import { IntakeMediaTiles } from "./IntakeMediaTiles";
import {
  ITEM_CODE_MAX_LENGTH,
  intakeRowErrors,
  normalizeIntakeCode,
  type IntakeRow,
} from "./warranty-intake-rows";

const INTAKE_ERROR_TOAST_ID = "warranty-intake-error";
const TEXT_ROWS = 4;

type FieldKey =
  | "caseNo"
  | "warehouse"
  | "itemCode"
  | "missingCodeReason"
  | "manualProductDescription"
  | "customerName"
  | "customerPhone"
  | "purchaseDate"
  | "reportedDefect";

/** Số điện thoại trong danh mục khách về dạng 10 số của form; số bàn hoặc số lạ thì bỏ trống. */
function mobileOf(phone: string | null): string {
  const digits = (phone ?? "").replace(/\D/g, "").replace(/^84(?=\d{9}$)/, "0");
  return validatePhone(digits).isValid ? digits : "";
}

interface WarrantyIntakeModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (created: WarrantyCase) => void;
  /** Đã tạo xong nhiều hồ sơ từ danh sách máy. */
  onBatchCreated: () => void;
}

/**
 * WAR-02 · Tiếp nhận bảo hành (BP-WMS-08 IDENTIFIED / BP-WMS-09 TEMP_ONLY), toàn màn hình.
 * Một máy, hoặc danh sách máy nhập từ Excel dùng chung thông tin khách gửi.
 * Stock-neutral: tạo hồ sơ không sinh phiếu kho; mã tạm do BE sinh.
 */
export function WarrantyIntakeModal({
  open,
  onClose,
  onCreated,
  onBatchCreated,
}: WarrantyIntakeModalProps) {
  const dialog = useDialogExit(onClose);
  const t = useT();
  const copy = useCopy();
  const [identificationType, setIdentificationType] =
    useState<WarrantyIdentificationType>("IDENTIFIED");
  const [itemCode, setItemCode] = useState("");
  const [missingCodeReason, setMissingCodeReason] = useState("");
  const [manualProductDescription, setManualProductDescription] = useState("");
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerAddress, setCustomerAddress] = useState("");
  const [purchaseDate, setPurchaseDate] = useState("");
  const [reportedDefect, setReportedDefect] = useState("");
  const [accessoriesReceived, setAccessoriesReceived] = useState("");
  const [receivedCondition, setReceivedCondition] = useState("");
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [videoFiles, setVideoFiles] = useState<File[]>([]);

  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<FieldKey, string>>
  >({});
  const clearFieldError = (key: FieldKey) =>
    setFieldErrors((current) =>
      current[key] ? { ...current, [key]: undefined } : current,
    );
  /** Lỗi hiện ở thông báo góc màn hình; lỗi của ô nào thì hiện thêm dưới ô đó. */
  const failWith = (
    message: string,
    errors: Partial<Record<FieldKey, string>> = {},
  ) => {
    setFieldErrors(errors);
    toast.error(message, { id: INTAKE_ERROR_TOAST_ID });
    window.requestAnimationFrame(() =>
      formRef.current
        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.focus(),
    );
  };
  const formRef = useRef<HTMLDivElement>(null);

  // Ngày mua ≤ hôm nay (BE: before_or_equal:today); tính mỗi lần render để
  // không "đóng băng" hôm nay khi trang mở qua nửa đêm.
  const purchaseDateBounds = pastDateBounds();
  const parsedPurchaseDate = dayjs(purchaseDate);
  const purchaseDateValue =
    parsedPurchaseDate.isValid() &&
    parsedPurchaseDate.format("YYYY-MM-DD") === purchaseDate
      ? parsedPurchaseDate
      : null;
  const phoneLiveCheck = customerPhone ? validatePhone(customerPhone) : null;
  const phoneLiveError =
    phoneLiveCheck && !phoneLiveCheck.isValid
      ? (phoneLiveCheck.errorMessage ?? t("warranty.intake.errPhoneFormat"))
      : undefined;

  const createMutation = useCreateWarrantyCase();
  const uploadMutation = useUploadWarrantyAttachment();
  /** Đang lưu danh sách máy: đã xong bao nhiêu trên tổng số. */
  const [progress, setProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const busy =
    createMutation.isPending || uploadMutation.isPending || progress !== null;

  const defectsQuery = useMvpDefects(
    { status: "ACTIVE", per_page: 100 },
    { all: true },
  );
  const defectOptions = (defectsQuery.data?.data ?? []).map((defect) => ({
    value: defect.defect_id,
    label: `${defect.defect_code} · ${defect.defect_name}`,
  }));
  // UiFormAutocomplete chạy trên react-hook-form nên có một form nhỏ riêng cho ô này.
  const defectForm = useForm<{ defect_ids: string[] }>({
    defaultValues: { defect_ids: [] },
  });
  const canManageDefects = useCanAny(["defect.manage"]);
  const [defectDialogOpen, setDefectDialogOpen] = useState(false);

  // Kho tiếp nhận luôn do người dùng chọn rõ, cho cả hai loại tiếp nhận.
  const warehousesQuery = useActiveWarehouses({ enabled: open });
  const [selectedWarehouseId, setSelectedWarehouseId] = useState("");
  const warehouseOptions = (warehousesQuery.data ?? []).map((row) => ({
    value: String(row.id),
    label: [row.code ?? row.warehouse_code, row.name ?? row.warehouse_name]
      .filter(Boolean)
      .join(" · "),
  }));
  const warehouse = !warehousesQuery.isError
    ? warehousesQuery.data?.find(
        (row) => String(row.id) === selectedWarehouseId,
      )
    : undefined;

  const checkVersion = useRef(0);
  /** Kết quả kiểm tra của mã đang nằm trong ô quét. */
  const [checked, setChecked] = useState<IntakeCheck | null>(null);
  const [checking, setChecking] = useState(false);
  const [info, setInfo] = useState<MachineInfoTarget | null>(null);

  /** null = đang nhập một máy. */
  const [rows, setRows] = useState<IntakeRow[] | null>(null);
  const [fileName, setFileName] = useState("");
  const [showMissing, setShowMissing] = useState(false);
  const [excelMenu, setExcelMenu] = useState<HTMLElement | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const listMode = rows !== null && identificationType === "IDENTIFIED";
  const rowErrors = useMemo(
    () => intakeRowErrors(rows ?? [], copy),
    [rows, copy],
  );
  const validRows = (rows ?? []).filter((row) => !rowErrors.get(row.key));
  const invalidCount = (rows?.length ?? 0) - validRows.length;

  const numbers = useIntakeNumbers(
    listMode ? Math.max(validRows.length, 1) : 1,
    copy,
  );
  /** Mã đã chia cho từng máy, giữ nguyên trong lúc đang lưu danh sách. */
  const [savingCodes, setSavingCodes] = useState<Map<string, string> | null>(
    null,
  );
  const rowCodes =
    savingCodes ??
    new Map(
      validRows.flatMap((row, index) => {
        const code = numbers.codes[index];
        return code ? [[row.key, code] as const] : [];
      }),
    );
  const caseNoError = fieldErrors.caseNo ?? numbers.error;
  const listCodes = validRows.flatMap((row) => rowCodes.get(row.key) ?? []);
  const titleCode =
    listMode && !caseNoError && listCodes.length > 1
      ? copy(
          `${listCodes[0]} đến ${listCodes.at(-1)}`,
          `${listCodes[0]} to ${listCodes.at(-1)}`,
        )
      : (listMode && !caseNoError && listCodes[0]) || numbers.current;

  useEffect(
    () => () => {
      toast.dismiss(INTAKE_ERROR_TOAST_ID);
    },
    [],
  );

  const checkMessage = (status: IntakeCheck["status"]) =>
    status === "NOT_FOUND"
      ? t("warranty.intake.errItemNotFound")
      : status === "NOT_ELIGIBLE"
        ? t("warranty.intake.errItemNotEligible")
        : t("warranty.intake.errActiveCase");

  /** Backend quyết định mã là máy nào; không nhận ra thì giữ nguyên mã, không tự chuyển sang Mất mã. */
  const scan = async (rawCode: string) => {
    const code = normalizeIntakeCode(rawCode);
    if (!code) return;
    const version = ++checkVersion.current;
    if (listMode) {
      if (rows.some((row) => row.code === code)) {
        failWith(
          copy(
            "Máy này đã có trong danh sách.",
            "This machine is already in the list.",
          ),
        );
        return;
      }
      if (rows.length >= INTAKE_MAX_ROWS) {
        failWith(
          copy(
            `Mỗi lần chỉ nhận tối đa ${INTAKE_MAX_ROWS} máy.`,
            `At most ${INTAKE_MAX_ROWS} machines at a time.`,
          ),
        );
        return;
      }
    }
    setChecked(null);
    clearFieldError("itemCode");
    setChecking(true);
    try {
      const [result] = await checkIntakeCodes([code]);
      if (version !== checkVersion.current || !result) return;
      if (result.status !== "OK") {
        const message = checkMessage(result.status);
        failWith(listMode ? `${code}: ${message}` : message, {
          itemCode: message,
        });
      } else if (!listMode) {
        setItemCode(result.item?.item_code || code);
        setChecked(result);
      } else if (
        rows.some((row) => row.check?.item?.item_id === result.item?.item_id)
      ) {
        failWith(
          copy(
            "Máy này đã có trong danh sách.",
            "This machine is already in the list.",
          ),
        );
      } else {
        setRows((current) => [
          {
            key: createRowKey("intake"),
            code: result.item?.item_code || code,
            reported: "",
            scanned: true,
            check: result,
          },
          ...(current ?? []),
        ]);
      }
    } catch (error) {
      if (version !== checkVersion.current) return;
      failWith(getApiErrorMessage(error, t("warranty.intake.qrUnresolved")));
    } finally {
      if (version === checkVersion.current) setChecking(false);
    }
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    const accepted = checkFile(file, FILE_RULES.excelImport);
    if (!accepted.ok) {
      failWith(accepted.message);
      return;
    }
    const version = ++checkVersion.current;
    setChecking(true);
    try {
      const { parseIntakeExcel } = await import("./warranty-intake-excel");
      const parsed = parseIntakeExcel(await file.arrayBuffer(), copy);
      const codes = [
        ...new Set(
          parsed
            .filter((row) => !row.rounded)
            .map((row) => row.code)
            .filter((code) => code && code.length <= ITEM_CODE_MAX_LENGTH),
        ),
      ];
      const results = codes.length ? await checkIntakeCodes(codes) : [];
      if (version !== checkVersion.current) return;
      const byCode = new Map(results.map((result) => [result.code, result]));
      // Đổi file thì thay các dòng của file cũ, máy đã quét thêm vẫn giữ.
      setRows((current) => [
        ...(current ?? []).filter((row) => row.scanned),
        ...parsed.map((row) => ({
          ...row,
          key: createRowKey("intake"),
          check: byCode.get(row.code) ?? null,
        })),
      ]);
      setFileName(file.name);
      setItemCode("");
      setChecked(null);
      setFieldErrors({});
      setShowMissing(false);
    } catch (error) {
      if (version !== checkVersion.current) return;
      // Lỗi của chính file đã có câu cho người dùng (ScanExcelError).
      const { ScanExcelError } =
        await import("@/modules/inbound/components/inbound-scan-excel");
      failWith(
        error instanceof ScanExcelError
          ? error.message
          : getApiErrorMessage(
              error,
              copy(
                "Không đọc được file Excel. Kiểm tra lại file rồi thử lại.",
                "The Excel file could not be read. Check the file and try again.",
              ),
            ),
      );
    } finally {
      if (version === checkVersion.current) setChecking(false);
    }
  };
  const downloadTemplate = () => {
    setExcelMenu(null);
    void import("./warranty-intake-excel").then((excel) =>
      excel.downloadIntakeTemplate(),
    );
  };
  const dropFile = () => {
    checkVersion.current++;
    setChecking(false);
    setRows(null);
    setFileName("");
    setItemCode("");
    setFieldErrors({});
    setShowMissing(false);
  };

  const pickCustomer = (customer: IntakeCustomer) => {
    const phone = mobileOf(customer.phone);
    // Khách mới không có số hoặc địa chỉ: chỉ giữ lại chữ người dùng tự gõ, không giữ của khách trước.
    const keep = customerId === null;
    setCustomerId(customer.id);
    setCustomerName(customer.name.slice(0, 200));
    setCustomerPhone((current) => phone || (keep ? current : ""));
    setCustomerAddress(
      (current) => customer.address_value || (keep ? current : ""),
    );
    clearFieldError("customerName");
    clearFieldError("customerPhone");
  };

  // Hồ sơ phải tồn tại trước mới đính kèm được tệp. Tệp lỗi không hủy hồ sơ:
  // có thể bổ sung ở màn chi tiết (WAR-03).
  const uploadFiles = async (created: WarrantyCase) => {
    for (const [files, done, partial] of [
      [
        imageFiles,
        "warranty.intake.imagesAttached",
        "warranty.intake.imagesPartial",
      ],
      [
        videoFiles,
        "warranty.intake.videosAttached",
        "warranty.intake.videosPartial",
      ],
    ] as const) {
      if (!files.length) continue;
      const results = await Promise.allSettled(
        files.map((file) =>
          uploadMutation.mutateAsync({
            caseId: created.id,
            file,
            attachmentType: "INTAKE",
          }),
        ),
      );
      const failed = results.filter((row) => row.status === "rejected").length;
      if (failed)
        toast.error(
          t(partial, { code: created.case_code, failed, total: files.length }),
        );
      else toast.success(t(done, { count: files.length }));
    }
  };

  const validate = (): Partial<Record<FieldKey, string>> => {
    const errors: Partial<Record<FieldKey, string>> = {};
    if (numbers.error) errors.caseNo = numbers.error;
    if (!warehouse?.id) errors.warehouse = t("warranty.intake.errWarehouse");
    if (identificationType === "TEMP_ONLY") {
      if (!missingCodeReason.trim())
        errors.missingCodeReason = t("warranty.intake.errReason");
      if (!manualProductDescription.trim())
        errors.manualProductDescription = t("warranty.intake.errDescription");
    } else if (!listMode) {
      const code = itemCode.trim();
      if (!code) errors.itemCode = t("warranty.intake.errItemCode");
      else if (code.length > ITEM_CODE_MAX_LENGTH)
        errors.itemCode = t("shared.validation.textMaxLength", {
          max: ITEM_CODE_MAX_LENGTH,
        });
    }
    if (!listMode && !reportedDefect.trim())
      errors.reportedDefect = t("warranty.intake.errDefectReported");
    if (!customerName.trim())
      errors.customerName = t("warranty.intake.errCustomerName");
    if (!customerPhone.trim())
      errors.customerPhone = t("warranty.intake.errPhone");
    else if (phoneLiveError) errors.customerPhone = phoneLiveError;
    if (purchaseDate) {
      const date = checkDate(purchaseDate, purchaseDateBounds);
      if (!date.ok) errors.purchaseDate = date.message;
    }
    return errors;
  };

  const request = (code: string, reported: string, caseNo: string) =>
    ({
      warehouse_id: String(warehouse?.id),
      warranty_case_code: caseNo || undefined,
      identification_type: identificationType,
      item_code: code || undefined,
      missing_code_reason: missingCodeReason.trim() || undefined,
      manual_product_description: manualProductDescription.trim() || undefined,
      customer_id: customerId ?? undefined,
      customer_name: customerName.trim(),
      customer_phone: customerPhone.trim(),
      customer_address: customerAddress.trim() || undefined,
      purchase_date: purchaseDate || undefined,
      // Máy chủ từ chối mảng rỗng: chưa chọn thì không gửi.
      defect_ids: defectForm.getValues("defect_ids").length
        ? defectForm.getValues("defect_ids")
        : undefined,
      defect_description: reported,
      reported_defect: reported,
      accessories_received: accessoriesReceived.trim() || undefined,
      received_condition: receivedCondition.trim() || undefined,
    }) satisfies CreateWarrantyCaseRequest;

  /** Câu lỗi của máy chủ và ô liên quan; không kèm request_id vì người dùng đọc không hiểu. */
  const serverError = (
    error: unknown,
    caseNo: string,
  ): { message: string; field?: FieldKey } => {
    const { code } = normalizeError(error);
    const known: Record<string, [FieldKey, string]> = {
      WAREHOUSE_CONTEXT_REQUIRED: [
        "warehouse",
        t("warranty.intake.errWarehouse"),
      ],
      WAREHOUSE_CONTEXT_MISMATCH: [
        "warehouse",
        t("warranty.intake.errWarehouseMismatch"),
      ],
      WARRANTY_ITEM_NOT_FOUND: [
        "itemCode",
        t("warranty.intake.errItemNotFound"),
      ],
      WARRANTY_ITEM_NOT_ELIGIBLE: [
        "itemCode",
        t("warranty.intake.errItemNotEligible"),
      ],
      ACTIVE_WARRANTY_EXISTS: ["itemCode", t("warranty.intake.errActiveCase")],
      WARRANTY_CASE_CODE_EXISTS: ["caseNo", numbers.usedMessage(caseNo)],
    };
    const match = known[code ?? ""];
    if (match) return { field: match[0], message: match[1] };
    const message = getApiErrorMessage(error, t("warranty.error.createCase"));
    const details = Object.values(extractFieldErrorsRaw(error) ?? {})
      .flat()
      .filter((detail) => !message.includes(detail));
    return {
      message: details.length ? `${message} (${details.join("; ")})` : message,
    };
  };

  const saveOne = async () => {
    try {
      const created = await createMutation.mutateAsync(
        request(itemCode.trim(), reportedDefect.trim(), numbers.custom),
      );
      toast.success(
        created.identification_type === "TEMP_ONLY" &&
          created.temporary_item_code
          ? t("warranty.intake.createdTemporary", {
              code: created.case_code,
              temporary: created.temporary_item_code,
            })
          : t("warranty.intake.created", { code: created.case_code }),
      );
      await uploadFiles(created);
      onCreated(created);
    } catch (error: unknown) {
      const { message, field } = serverError(error, numbers.custom);
      failWith(message, field ? { [field]: message } : {});
    }
  };

  /** Mỗi máy một hồ sơ, lưu lần lượt; máy nào lưu xong thì rời danh sách. */
  const saveList = async () => {
    const total = validRows.length;
    const created: string[] = [];
    let saved = 0;
    let lastError = "";
    let codes = numbers.codes;
    setProgress({ done: 0, total });
    if (numbers.custom) {
      // Mã tự nhập phải gửi theo từng máy, nên lấy lại danh sách mã chưa dùng ngay trước khi lưu.
      try {
        const latest = await getIntakeNumbers(total, numbers.custom);
        const problem = latest.from_used
          ? numbers.usedMessage(numbers.custom)
          : latest.codes.length < total
            ? copy(
                "Không đủ mã phiếu từ mã đầu tiên này. Nhập mã nhỏ hơn.",
                "Not enough case numbers from this first number. Enter a smaller one.",
              )
            : "";
        if (problem) {
          setProgress(null);
          failWith(problem, { caseNo: problem });
          return;
        }
        codes = latest.codes;
      } catch (error: unknown) {
        setProgress(null);
        failWith(serverError(error, numbers.custom).message);
        return;
      }
    }
    const codeOf = new Map(
      validRows.map((row, index) => [row.key, codes[index] ?? ""]),
    );
    setSavingCodes(codeOf);
    const unsaved: string[] = [];
    for (const row of validRows) {
      // Mã tự động thì để máy chủ cấp lúc lưu.
      const caseNo = numbers.custom ? (codeOf.get(row.key) ?? "") : "";
      try {
        const result = await createMutation.mutateAsync(
          request(row.code, row.reported.trim(), caseNo),
        );
        created.push(result.case_code);
        saved += 1;
        setRows((current) => current?.filter((r) => r.key !== row.key) ?? null);
        setProgress({ done: saved, total });
      } catch (error: unknown) {
        const { message, field } = serverError(error, caseNo);
        lastError = message;
        unsaved.push(caseNo);
        const { status } = normalizeError(error);
        // Mất mạng, hết phiên, quá tải hoặc sai kho thì các máy sau cũng lỗi như vậy:
        // dừng lại, giữ nguyên danh sách để bấm lưu tiếp.
        if (
          field === "warehouse" ||
          !status ||
          status === 401 ||
          status === 403 ||
          status === 429 ||
          status >= 500
        )
          break;
        setRows(
          (current) =>
            current?.map((r) =>
              r.key === row.key ? { ...r, saveError: message } : r,
            ) ?? null,
        );
      }
    }
    setProgress(null);
    setSavingCodes(null);
    if (saved < total) {
      // Máy còn lại dùng tiếp mã chưa dùng của nó, không quay về mã đầu đã cấp.
      if (saved && unsaved[0]) numbers.setTyped(unsaved[0]);
      numbers.refresh();
      failWith(
        saved
          ? copy(
              `Đã tạo ${saved} hồ sơ, còn ${total - saved} máy chưa lưu được. ${lastError}`,
              `${saved} cases were created, ${total - saved} machines were not saved. ${lastError}`,
            )
          : lastError,
      );
      return;
    }
    toast.success(
      copy(
        `Đã tạo ${saved} hồ sơ, ${created[0]}${saved > 1 ? ` đến ${created.at(-1)}` : ""}.${invalidCount ? ` Bỏ qua ${invalidCount} dòng lỗi.` : ""}`,
        `${saved} cases were created, ${created[0]}${saved > 1 ? ` to ${created.at(-1)}` : ""}.${invalidCount ? ` ${invalidCount} rows with errors were skipped.` : ""}`,
      ),
    );
    onBatchCreated();
  };

  const submit = async () => {
    const errors = validate();
    if (listMode && !validRows.length) {
      failWith(
        copy(
          "Danh sách chưa có máy nào hợp lệ để lưu.",
          "The list has no valid machine to save.",
        ),
        errors,
      );
      return;
    }
    const [first] = Object.values(errors);
    if (first) {
      failWith(first, errors);
      return;
    }
    if (listMode && validRows.some((row) => !row.reported.trim())) {
      setShowMissing(true);
      failWith(
        copy(
          "Nhập “Khách phản ánh” cho các máy còn thiếu.",
          "Fill in the reported issue for every machine.",
        ),
      );
      return;
    }
    toast.dismiss(INTAKE_ERROR_TOAST_ID);
    setFieldErrors({});
    await (listMode ? saveList() : saveOne());
  };

  const changeIdentificationType = (value: WarrantyIdentificationType) => {
    if (value === identificationType) return;
    setIdentificationType(value);
    toast.dismiss(INTAKE_ERROR_TOAST_ID);
    setFieldErrors({});
    setChecking(false);
    checkVersion.current++;
  };
  const close = () => {
    if (!busy) dialog.close();
  };

  const heading = (icon: string, text: string, note?: string) => (
    <h3 className="hn-wi-heading">
      <UiIcon name={icon} />
      {text}
      {note ? <small>{note}</small> : null}
    </h3>
  );

  const caseNoField = (
    <UiTextField
      fullWidth
      className="hn-wi-no"
      label={
        listMode
          ? copy("Mã phiếu đầu tiên", "First case number")
          : copy("Mã phiếu bảo hành", "Warranty case number")
      }
      placeholder={numbers.autoCode}
      value={numbers.value}
      disabled={busy}
      onChange={(event) => {
        const input = event.target;
        const caret = input.selectionStart;
        // Ghi lại ngay trên ô để con trỏ không nhảy về cuối khi sửa giữa mã.
        input.value = input.value.toUpperCase().replace(/\s/g, "");
        input.setSelectionRange(caret, caret);
        numbers.setTyped(input.value);
        clearFieldError("caseNo");
      }}
      onBlur={numbers.settle}
      error={Boolean(caseNoError)}
      helperText={
        <>
          {caseNoError ||
            (numbers.custom
              ? copy("Mã tự nhập.", "Entered by you.")
              : numbers.autoCode
                ? copy("Mã tự động, sửa được.", "Automatic, can be edited.")
                : copy(
                    "Để trống, mã được cấp khi lưu.",
                    "Leave empty to get a number when saving.",
                  ))}
          {numbers.custom ? (
            <>
              {" "}
              <button
                type="button"
                className="hn-wi-link"
                disabled={busy}
                onClick={() => {
                  numbers.setTyped(null);
                  clearFieldError("caseNo");
                }}
              >
                {copy("Dùng mã tự động", "Use the automatic number")}
              </button>
            </>
          ) : null}
        </>
      }
      slotProps={{
        htmlInput: {
          maxLength: INTAKE_NUMBER_MAX_LENGTH,
          autoComplete: "off",
          spellCheck: false,
        },
      }}
    />
  );

  const typeField = (
    <div>
      <span className="hn-wi-label" id="hn-wi-type">
        {copy("Loại tiếp nhận", "Intake type")} <i>*</i>
      </span>
      <div
        className="hn-wi-type"
        role="radiogroup"
        aria-labelledby="hn-wi-type"
      >
        {(
          [
            ["IDENTIFIED", t("warranty.intake.hasCode")],
            ["TEMP_ONLY", t("warranty.intake.lostCode")],
          ] as const
        ).map(([value, label]) => (
          <label key={value}>
            <input
              type="radio"
              name="warranty-intake-identification-type"
              value={value}
              checked={identificationType === value}
              disabled={busy}
              onChange={() => changeIdentificationType(value)}
            />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </div>
  );

  const warehouseNote: ReactNode = warehousesQuery.isPending ? (
    t("warranty.intake.warehousesLoading")
  ) : warehousesQuery.isError ? (
    <>
      {t("warranty.intake.warehousesLoadError")}{" "}
      <button
        type="button"
        className="hn-wi-link"
        disabled={warehousesQuery.isFetching}
        onClick={() => void warehousesQuery.refetch()}
      >
        {t("common.retry")}
      </button>
    </>
  ) : warehouseOptions.length === 0 ? (
    t("warranty.intake.noWarehouse")
  ) : null;

  const scanField = (
    <div className="hn-wi-gap">
      <span className="hn-wi-label">
        {copy("Mã máy / serial", "Machine code / serial")} <i>*</i>
        <Tooltip
          title={t("warranty.intake.itemCodeNotice")}
          arrow
          describeChild
          slotProps={{
            tooltip: { sx: { maxWidth: 440, fontSize: 13, lineHeight: 1.6 } },
          }}
        >
          <UiIconButton
            type="button"
            size="small"
            aria-label={t("warranty.intake.itemCodeNoticeLabel")}
          >
            <InfoIcon style={{ fontSize: 14 }} />
          </UiIconButton>
        </Tooltip>
      </span>
      <div className="hn-wi-scan">
        <ScanInput
          value={itemCode}
          disabled={busy}
          // Một máy: ô giữ mã cho tới khi lưu. Danh sách: xóa để quét máy tiếp theo.
          clearOnScan={listMode}
          autoFocus
          placeholder={
            listMode
              ? copy("Quét thêm máy vào danh sách", "Scan to add a machine")
              : copy("Quét hoặc nhập mã máy", "Scan or type the machine code")
          }
          onChange={(value) => {
            checkVersion.current++;
            setChecking(false);
            setItemCode(value);
            setChecked(null);
            clearFieldError("itemCode");
          }}
          onScan={(code) => void scan(code)}
          error={listMode ? null : (fieldErrors.itemCode ?? null)}
        />
        <button
          type="button"
          className="hn-wi-excel"
          aria-haspopup="menu"
          disabled={busy || checking}
          onClick={(event) => setExcelMenu(event.currentTarget)}
        >
          <UiIcon name="file-excel" />
          {copy("Nhập từ Excel", "Import from Excel")}
        </button>
        <Menu
          open={Boolean(excelMenu)}
          anchorEl={excelMenu}
          onClose={() => setExcelMenu(null)}
          slotProps={{ paper: { className: "hn-wi-menu" } }}
        >
          <MenuItem
            onClick={() => {
              setExcelMenu(null);
              fileRef.current?.click();
            }}
          >
            <UiIcon name="file-excel" />
            {copy("Chọn file Excel", "Choose an Excel file")}
          </MenuItem>
          <MenuItem onClick={downloadTemplate}>
            <UiIcon name="download" />
            {copy("Tải file mẫu", "Download the template")}
          </MenuItem>
        </Menu>
        <input
          ref={fileRef}
          type="file"
          hidden
          data-testid="warranty-intake-file"
          accept={acceptAttribute(FILE_RULES.excelImport)}
          onChange={(event) => {
            void importFile(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </div>
      {checking ? (
        <p className="hn-wi-hint" role="status">
          {copy("Đang kiểm tra mã máy…", "Checking the machine code…")}
        </p>
      ) : null}
      {fieldErrors.itemCode && !listMode && itemCode ? (
        <p className="hn-wi-hint">{t("warranty.intake.lostCodeHint")}</p>
      ) : null}
      {checked?.item && !listMode ? (
        <button
          type="button"
          className="hn-wi-machine"
          title={copy(
            "Xem phiếu bán hàng và ngày xuất kho",
            "Show the sales voucher and issue date",
          )}
          onClick={(event) =>
            setInfo({ anchor: event.currentTarget, check: checked })
          }
        >
          <span className="hn-wi-machine__image">
            {checked.item.image_url ? (
              <img src={checked.item.image_url} alt="" />
            ) : (
              <UiIcon name="cube" />
            )}
          </span>
          <span className="hn-wi-machine__text">
            <b>
              {[checked.item.sku_code, checked.item.sku_name]
                .filter(Boolean)
                .join(" · ")}
            </b>
            <span>Serial {checked.item.item_code ?? checked.code}</span>
          </span>
          <span className="hn-wi-machine__status">
            <UiIcon name="check" size="sm" />
            {businessLabel(ITEM_STATUS_LABELS, checked.item.item_status)}
          </span>
          <UiIcon name="angle-small-down" />
        </button>
      ) : null}
    </div>
  );

  const list = rows ? (
    <>
      <div className="hn-wi-file">
        <b>{fileName}</b>
        <span>
          {copy(
            `${validRows.length} máy hợp lệ${invalidCount ? `, ${invalidCount} dòng lỗi` : ""}`,
            `${validRows.length} valid machines${invalidCount ? `, ${invalidCount} rows with errors` : ""}`,
          )}
        </span>
        <button type="button" className="hn-wi-link" onClick={downloadTemplate}>
          {copy("Tải file mẫu", "Download the template")}
        </button>
        <button
          type="button"
          className="hn-wi-link"
          disabled={busy}
          onClick={dropFile}
        >
          {copy("Bỏ file", "Remove the file")}
        </button>
      </div>
      <IntakeMachineTable
        rows={rows}
        codes={rowCodes}
        errors={rowErrors}
        showMissing={showMissing}
        disabled={busy}
        onReported={(key, reported) =>
          setRows(
            (current) =>
              current?.map((row) =>
                row.key === key
                  ? { ...row, reported, saveError: undefined }
                  : row,
              ) ?? null,
          )
        }
        onRemove={(key) =>
          setRows(
            (current) => current?.filter((row) => row.key !== key) ?? null,
          )
        }
        onInfo={setInfo}
      />
      <p className="hn-wi-hint">
        {copy(
          "Mỗi máy tạo một hồ sơ, mã phiếu tăng dần từ mã đầu tiên. Mã đã dùng thì tự bỏ qua.",
          "Each machine gets its own case, numbered up from the first number. Used numbers are skipped.",
        )}
      </p>
    </>
  ) : null;

  const lostCodeFields = (
    <>
      <div className="hn-wi-grid hn-wi-gap">
        <UiTextField
          required
          fullWidth
          multiline
          rows={TEXT_ROWS}
          label={t("warranty.intake.lostReason")}
          placeholder={copy(
            "VD: Tem QR bị rách, số máy mờ",
            "E.g. torn QR label, faded serial",
          )}
          value={missingCodeReason}
          onChange={(event) => {
            setMissingCodeReason(event.target.value);
            clearFieldError("missingCodeReason");
          }}
          error={Boolean(fieldErrors.missingCodeReason)}
          helperText={fieldErrors.missingCodeReason}
          slotProps={{ htmlInput: { maxLength: 500 } }}
        />
        <UiTextField
          required
          fullWidth
          multiline
          rows={TEXT_ROWS}
          label={t("warranty.intake.identityDescription")}
          placeholder={copy(
            "VD: Máy bơm màu xanh, 750W, đời cũ",
            "E.g. blue pump, 750W, old model",
          )}
          value={manualProductDescription}
          onChange={(event) => {
            setManualProductDescription(event.target.value);
            clearFieldError("manualProductDescription");
          }}
          error={Boolean(fieldErrors.manualProductDescription)}
          helperText={fieldErrors.manualProductDescription}
          slotProps={{ htmlInput: { maxLength: 2000 } }}
        />
      </div>
      <p className="hn-wi-hint">
        {copy(
          "Hồ sơ được lưu là “Tiếp nhận tạm”, hệ thống cấp mã tạm cho máy.",
          "The case is saved as a temporary intake and the machine gets a temporary code.",
        )}
      </p>
    </>
  );

  const customerSection = (
    <section>
      {heading("user", copy("Khách gửi", "Sender"))}
      <div className="hn-wi-grid">
        <IntakeCustomerField
          name={customerName}
          customerId={customerId}
          disabled={busy}
          error={fieldErrors.customerName}
          onNameChange={(name) => {
            setCustomerName(name);
            // Sửa tên thì không còn là khách đã chọn trong danh mục.
            setCustomerId(null);
            clearFieldError("customerName");
          }}
          onPick={pickCustomer}
        />
        <UiTextField
          required
          fullWidth
          label={t("warranty.intake.phone")}
          value={customerPhone}
          onChange={(event) => {
            setCustomerPhone(
              event.target.value.replace(/\D/g, "").slice(0, 10),
            );
            clearFieldError("customerPhone");
          }}
          error={Boolean(fieldErrors.customerPhone ?? phoneLiveError)}
          helperText={fieldErrors.customerPhone ?? phoneLiveError}
          slotProps={{ htmlInput: { maxLength: 10, inputMode: "numeric" } }}
        />
        <div className="is-full">
          <UiAddressField
            bare
            data-testid="warranty-intake-address"
            label={t("warranty.intake.address")}
            detailLabel={copy("Số nhà, đường", "House number, street")}
            value={customerAddress}
            onChange={setCustomerAddress}
          />
        </div>
      </div>
    </section>
  );

  const accessoriesField = (
    <UiTextField
      fullWidth
      label={t("warranty.intake.accessories")}
      placeholder={t("warranty.intake.accessoriesPlaceholder")}
      value={accessoriesReceived}
      onChange={(event) => setAccessoriesReceived(event.target.value)}
      slotProps={{ htmlInput: { maxLength: 1000 } }}
    />
  );

  const conditionField = (
    <UiTextField
      fullWidth
      multiline
      rows={TEXT_ROWS}
      label={t("warranty.intake.conditionOnIntake")}
      placeholder={t("warranty.intake.conditionPlaceholder")}
      value={receivedCondition}
      onChange={(event) => setReceivedCondition(event.target.value)}
      slotProps={{ htmlInput: { maxLength: 500 } }}
    />
  );

  const defectSection = (
    <section>
      {heading(
        "tools",
        copy("Lỗi và tình trạng", "Defect and condition"),
        listMode
          ? copy(
              "áp dụng cho mọi máy trong danh sách",
              "applies to every machine in the list",
            )
          : undefined,
      )}
      <div className="hn-wi-grid">
        <UiFormAutocomplete
          control={defectForm.control}
          name="defect_ids"
          multiple
          options={defectOptions}
          label={t("warranty.intake.defectCatalog")}
          placeholder={t("warranty.intake.defectCatalogPlaceholder")}
          {...(canManageDefects
            ? {
                onAddNew: () => setDefectDialogOpen(true),
                addNewLabel: t("warranty.intake.addDefect"),
              }
            : {})}
        />
        <UiFormField
          label={t("warranty.intake.purchaseDate")}
          htmlFor="war-purchase-date"
          error={Boolean(fieldErrors.purchaseDate)}
          helperText={fieldErrors.purchaseDate}
        >
          <div
            className="hn-wi-date"
            role="group"
            aria-label={t("warranty.intake.purchaseDate")}
            aria-invalid={Boolean(fieldErrors.purchaseDate)}
          >
            <UiVuexyDateField
              id="war-purchase-date"
              field="warranty-purchase-date"
              aria-label={t("warranty.intake.purchaseDate")}
              value={purchaseDateValue}
              onChange={(next) => {
                setPurchaseDate(next?.format("YYYY-MM-DD") ?? "");
                clearFieldError("purchaseDate");
              }}
              minDate={purchaseDateBounds.minDate}
              maxDate={purchaseDateBounds.maxDate}
            />
            {purchaseDate ? (
              <ActionIconButton
                kind="close"
                className="hn-wi-date__clear"
                label={`${t("shared.form.autocompleteClear")}: ${t("warranty.intake.purchaseDate")}`}
                onClick={() => {
                  setPurchaseDate("");
                  clearFieldError("purchaseDate");
                }}
              />
            ) : null}
          </div>
        </UiFormField>
        {listMode ? (
          <>
            <div className="is-full">{accessoriesField}</div>
            <div className="is-full">{conditionField}</div>
          </>
        ) : (
          <>
            <UiTextField
              required
              fullWidth
              multiline
              rows={TEXT_ROWS}
              label={t("warranty.intake.defectReported")}
              value={reportedDefect}
              onChange={(event) => {
                setReportedDefect(event.target.value);
                clearFieldError("reportedDefect");
              }}
              error={Boolean(fieldErrors.reportedDefect)}
              helperText={fieldErrors.reportedDefect}
              slotProps={{ htmlInput: { maxLength: 2000 } }}
            />
            {conditionField}
          </>
        )}
      </div>
      {listMode ? (
        <p className="hn-wi-hint">
          {copy(
            "Ảnh và video đính vào từng hồ sơ sau khi lưu.",
            "Attach photos and videos to each case after saving.",
          )}
        </p>
      ) : null}
    </section>
  );

  return (
    <UiDialog
      className="hn-war-dialog hn-war-intake"
      {...dialog.dialogProps}
      onClose={(...args) => {
        if (!busy) dialog.dialogProps.onClose(...args);
      }}
      open={open && dialog.open}
      maxWidth={false}
      fullScreen
      contentReady
      title={
        <>
          {t("warranty.intake.title")}{" "}
          {titleCode ? (
            <span className="hn-wi-title-no">{titleCode}</span>
          ) : null}
        </>
      }
      closeButton={{
        label: t("common.close"),
        onClick: close,
        disabled: busy,
      }}
      actions={
        <>
          <span className="hn-wi-required">
            <i>*</i> {copy("Bắt buộc nhập", "Required")}
          </span>
          <ActionButton kind="cancel" onClick={close} disabled={busy}>
            {t("warranty.intake.cancel")}
          </ActionButton>
          <ActionButton
            kind="save"
            disabled={busy || checking}
            onClick={() => void submit()}
          >
            {progress
              ? copy(
                  `Đang lưu ${progress.done}/${progress.total}`,
                  `Saving ${progress.done}/${progress.total}`,
                )
              : busy
                ? t("warranty.intake.saving")
                : listMode
                  ? copy(
                      `Lưu ${validRows.length} hồ sơ`,
                      `Save ${validRows.length} cases`,
                    )
                  : t("warranty.intake.save")}
          </ActionButton>
        </>
      }
    >
      <div
        ref={formRef}
        className={`hn-wi-columns${listMode ? " is-list" : ""}`}
      >
        <div>
          <section>
            {heading("cube", copy("Thiết bị", "Machine"))}
            <div className="hn-wi-grid is-three">
              {caseNoField}
              <UiSelect
                required
                fullWidth
                label={t("warranty.intake.warehouse")}
                placeholder={t("warranty.intake.warehousePlaceholder")}
                value={selectedWarehouseId}
                options={warehouseOptions}
                onChange={(value) => {
                  toast.dismiss(INTAKE_ERROR_TOAST_ID);
                  setSelectedWarehouseId(value);
                  clearFieldError("warehouse");
                }}
                disabled={
                  busy || warehousesQuery.isPending || warehousesQuery.isError
                }
                error={Boolean(fieldErrors.warehouse)}
                helperText={fieldErrors.warehouse ?? warehouseNote}
              />
              {typeField}
            </div>
            {identificationType === "TEMP_ONLY" ? lostCodeFields : scanField}
            {listMode ? list : null}
          </section>
          {listMode ? null : defectSection}
        </div>
        <div>
          {customerSection}
          {listMode ? (
            defectSection
          ) : (
            <section>
              {heading(
                "camera",
                copy("Phụ kiện, ảnh và video", "Accessories, photos and video"),
              )}
              {accessoriesField}
              <IntakeMediaTiles
                imageFiles={imageFiles}
                setImageFiles={setImageFiles}
                videoFiles={videoFiles}
                setVideoFiles={setVideoFiles}
                busy={busy}
              />
              <p className="hn-wi-hint">
                {copy(
                  "Ảnh JPG, PNG, WEBP dưới 10MB. Video MP4, MOV, WEBM dưới 300MB.",
                  "JPG, PNG or WEBP photos under 10MB. MP4, MOV or WEBM video under 300MB.",
                )}
              </p>
            </section>
          )}
        </div>
      </div>
      <IntakeMachineInfo target={info} onClose={() => setInfo(null)} />
      <IntakeDefectDialog
        open={defectDialogOpen}
        onClose={() => setDefectDialogOpen(false)}
        onCreated={(defectId) =>
          defectForm.setValue("defect_ids", [
            ...defectForm.getValues("defect_ids"),
            defectId,
          ])
        }
      />
    </UiDialog>
  );
}
