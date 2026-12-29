/**
 * Form Khách hàng (AGY-02) và Nhà cung cấp (NCC-02) theo mẫu đối tượng của MISA: Tổ chức / Cá
 * nhân, phần chung ở trên và các tab ở dưới. Chỗ khác nhau lấy từ partner-party.ts. Đổi loại hình chỉ xếp lại ô nên chữ đã nhập không mất.
 */
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { ActionButton } from "@/shared/components/actions";
import { ApiErrorAlert } from "@/shared/components/feedback/ApiErrorAlert";
import { useDialogExit } from "@/shared/utils/useDialogExit";
import {
  ApiEnvelopeError,
  getMutationErrorMessage,
  resolveFormErrors,
} from "@/shared/api/api-error";
import {
  stripDivisionPrefix,
  useVnProvinces,
  useVnWards,
} from "@/shared/lib/vn-address";
import type { NumberRule } from "@/shared/validation/number-rules";
import {
  InputAdornment,
  UiDialog,
  UiIcon,
  UiIconButton,
  UiNumberField,
  UiPriceField,
  UiTabs,
  UiTextField,
  useUiConfirm,
} from "@/shared/ui";
import { UiAutocomplete, type UiAutocompleteOption } from "@/shared/ui/forms";
import { useCustomerCopy } from "@/modules/master-data/pages/customer-copy";
import {
  useCustomerForm,
  useCustomerMisaStatus,
  useSaveCustomer,
} from "@/modules/master-data/hooks/use-customers";
import type {
  Customer,
  CustomerFormOptions,
  CustomerMisaConnection,
  CustomerStatus,
  MisaPartner,
  PartnerGroup,
  PaymentTerm,
  UnlinkedPartner,
} from "@/modules/master-data/services/customer.service";
import {
  CREDIT_DAYS_RULE,
  CUSTOMER_KINDS,
  applyPartner,
  blankForm,
  COUNTRIES,
  EMPTY_BANK,
  formFromCustomer,
  formFromPartner,
  formToPayload,
  MARKETS,
  SALUTATIONS,
  tabOfField,
  toDisplayDate,
  toIsoDate,
  typeDate,
  validateForm,
  VIETNAM,
  type BankRow,
  type ChoiceField,
  type CustomerForm,
  type TabKey,
  type TextField,
} from "./customer-form";
import { CustomerMisaPicker, CustomerMisaStrip } from "./CustomerMisa";
import { PartnerGroupDialog } from "@/modules/master-data/components/partner-group/PartnerGroupDialog";
import { PaymentTermQuickAdd } from "./CustomerQuickAdd";
import { usePartnerParty } from "./partner-party";
import "./customer-form.css";

const CREDIT_LIMIT_RULE = {
  min: 0,
  max: 999_999_999_999_999,
  decimals: 2,
} satisfies NumberRule;
const SHRINK = { inputLabel: { shrink: true } };
const inputId = (field: string) => `hn-kh-${field}`;

/** Thứ tự ô trên màn hình, để đưa con trỏ về ô lỗi đầu tiên. */
const FIELD_ORDER = [
  "id_number",
  "id_issued_on",
  "id_issued_place",
  "tax_code",
  "budget_code",
  "code",
  "salutation",
  "name",
  "address",
  "website",
  "group_id",
  "sales_user_id",
  "contact_name",
  "email",
  "phone",
  "landline",
  "legal_representative",
  "invoice_contact_name",
  "invoice_email",
  "invoice_phone",
  "passport_no",
  "payment_term_id",
  "credit_days",
  "credit_limit",
  "receivable_account",
  "payable_account",
  "country",
  "province_code",
  "ward_code",
  "note",
  "market",
  "region",
  "status",
] as const;

interface FormApi {
  form: CustomerForm;
  errors: Record<string, string>;
  disabled: boolean;
  set: (patch: Partial<CustomerForm>) => void;
}
const FormContext = createContext<FormApi | null>(null);
function useFormApi(): FormApi {
  const api = useContext(FormContext);
  if (!api) throw new Error("FormContext missing");
  return api;
}

/** Một ô trong lưới 12 cột; `m` là số cột trên điện thoại. */
function Cell({
  s = 12,
  m = 12,
  children,
}: {
  s?: number;
  m?: 6 | 12;
  children: ReactNode;
}) {
  return (
    <div data-s={s} data-m={m}>
      {children}
    </div>
  );
}

function TextCell({
  field,
  label,
  s,
  m,
  max = 255,
  required,
  placeholder,
  rows,
  inputMode,
  readOnly,
  hint,
  end,
}: {
  field: TextField;
  label: string;
  s?: number;
  m?: 6 | 12;
  max?: number;
  required?: boolean;
  placeholder?: string;
  rows?: number;
  inputMode?: "numeric" | "tel" | "email";
  readOnly?: boolean;
  hint?: string;
  end?: ReactNode;
}) {
  const { form, errors, disabled, set } = useFormApi();
  return (
    <Cell s={s} m={m}>
      <UiTextField
        id={inputId(field)}
        fullWidth
        required={required}
        label={label}
        placeholder={placeholder}
        value={form[field]}
        onChange={(event) => set({ [field]: event.target.value })}
        disabled={disabled}
        multiline={Boolean(rows)}
        rows={rows}
        error={Boolean(errors[field])}
        helperText={errors[field] || hint}
        slotProps={{
          ...SHRINK,
          htmlInput: { maxLength: max, inputMode, autoComplete: "off" },
          input: {
            readOnly,
            endAdornment: end ? (
              <InputAdornment position="end">{end}</InputAdornment>
            ) : undefined,
          },
        }}
      />
    </Cell>
  );
}

function ChoiceCell({
  field,
  label,
  options,
  columns,
  s,
  m,
  required,
  keep,
  onPick,
  onAdd,
  addLabel,
}: {
  field: ChoiceField | "status";
  label: string;
  options: UiAutocompleteOption[];
  columns?: readonly [string, string];
  s?: number;
  m?: 6 | 12;
  required?: boolean;
  /** Luôn phải có một giá trị: không cho bỏ chọn. */
  keep?: boolean;
  onPick?: (value: string) => Partial<CustomerForm>;
  onAdd?: () => void;
  addLabel?: string;
}) {
  const { form, errors, disabled, set } = useFormApi();
  const value = form[field];
  // Giá trị cũ không còn trong danh mục vẫn phải hiện, nếu không lưu lại sẽ mất.
  const known =
    !value || options.some((option) => option.value === value)
      ? options
      : [{ value, label: value }, ...options];
  const control = (
    <UiAutocomplete
      id={inputId(field)}
      shrinkLabel
      required={required}
      label={label}
      columns={columns}
      options={known}
      value={value || null}
      disableClearable={keep}
      disabled={disabled}
      error={Boolean(errors[field])}
      helperText={errors[field]}
      onChange={(next) => {
        const picked = String(next ?? "");
        set({ [field]: picked, ...onPick?.(picked) });
      }}
    />
  );
  return (
    <Cell s={s} m={m}>
      {onAdd ? (
        <div className="hn-kh-plus">
          {control}
          <UiIconButton
            aria-label={addLabel}
            title={addLabel}
            disabled={disabled}
            onClick={onAdd}
          >
            <UiIcon name="plus" size="sm" />
          </UiIconButton>
        </div>
      ) : (
        control
      )}
    </Cell>
  );
}

/** Ô ngày gõ được DD/MM/YYYY, hoặc bấm lịch để chọn. */
function DateCell({ label, s, m }: { label: string; s?: number; m?: 6 | 12 }) {
  const { copy } = useCustomerCopy();
  const { form, errors, disabled, set } = useFormApi();
  const native = useRef<HTMLInputElement>(null);
  return (
    <Cell s={s} m={m}>
      <div className="hn-kh-date">
        <UiTextField
          id={inputId("id_issued_on")}
          fullWidth
          label={label}
          placeholder="DD/MM/YYYY"
          value={form.id_issued_on}
          onChange={(event) => {
            const next = event.target.value;
            // Đang xóa thì để nguyên, nếu không dấu / vừa xóa lại hiện ra.
            set({
              id_issued_on:
                next.length < form.id_issued_on.length ? next : typeDate(next),
            });
          }}
          disabled={disabled}
          error={Boolean(errors.id_issued_on)}
          helperText={errors.id_issued_on}
          slotProps={{
            ...SHRINK,
            htmlInput: {
              maxLength: 10,
              inputMode: "numeric",
              autoComplete: "off",
            },
            input: {
              endAdornment: (
                <InputAdornment position="end">
                  <UiIconButton
                    aria-label={copy.pickDate}
                    title={copy.pickDate}
                    disabled={disabled}
                    onClick={() => native.current?.showPicker?.()}
                  >
                    <UiIcon name="calendar" size="sm" />
                  </UiIconButton>
                </InputAdornment>
              ),
            },
          }}
        />
        <input
          ref={native}
          type="date"
          tabIndex={-1}
          aria-hidden="true"
          max={new Date().toLocaleDateString("sv-SE")}
          value={toIsoDate(form.id_issued_on) ?? ""}
          onChange={(event) =>
            set({ id_issued_on: toDisplayDate(event.target.value) })
          }
        />
      </div>
    </Cell>
  );
}

const asOptions = (values: readonly string[]): UiAutocompleteOption[] =>
  values.map((value) => ({ value, label: value }));

export interface CustomerFormDialogProps {
  /** null = thêm mới. */
  customerId: string | null;
  /** Thêm mới từ một khách MISA chưa đồng bộ: điền sẵn và đã liên kết. */
  partner?: UnlinkedPartner;
  online: boolean;
  onClose: () => void;
  /** `more`: vừa bấm "Lưu và thêm", form vẫn mở. */
  onSaved: (customer: Customer, more: boolean) => void;
}

export function CustomerFormDialog({
  customerId,
  partner: seed,
  online,
  onClose,
  onSaved,
}: CustomerFormDialogProps) {
  const { copy } = useCustomerCopy();
  const party = usePartnerParty();
  const titleId = useId();
  const formId = useId();
  const dialog = useDialogExit(onClose);
  const { confirm, confirmDialog } = useUiConfirm();
  const query = useCustomerForm(customerId);
  const misaStatus = useCustomerMisaStatus();
  const save = useSaveCustomer();
  const [form, setForm] = useState<CustomerForm | null>(null);
  const [initial, setInitial] = useState("");
  const [round, setRound] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [tab, setTab] = useState<TabKey>("contact");
  const [helpOpen, setHelpOpen] = useState(false);
  const [picker, setPicker] = useState<CustomerMisaConnection | null>(null);
  const [quick, setQuick] = useState<"group" | "term" | null>(null);
  const [added, setAdded] = useState<{
    groups: PartnerGroup[];
    terms: PaymentTerm[];
  }>({ groups: [], terms: [] });
  const [finding, setFinding] = useState(false);
  /** Ô cần đưa con trỏ tới sau khi vẽ xong (có thể phải đổi tab trước). */
  const [focus, setFocus] = useState<{ id: string } | null>(null);

  const customer = query.data?.customer ?? null;
  const options = query.data?.options;
  const start = (next: CustomerForm) => {
    setForm(next);
    setInitial(JSON.stringify(formToPayload(next, customer)));
    setErrors({});
    setMessage(null);
    setTab("contact");
    setFocus({
      id: inputId(
        customer || seed
          ? "name"
          : next.kind === "ORGANIZATION"
            ? "tax_code"
            : "id_number",
      ),
    });
  };
  if (options && !form)
    start(
      customer
        ? formFromCustomer(customer, options)
        : seed
          ? formFromPartner(options, seed, party.role)
          : blankForm(options, undefined, party.role),
    );

  useEffect(() => {
    if (!focus) return;
    document.getElementById(focus.id)?.focus();
  }, [focus]);

  const provinces = useVnProvinces().data;
  const wards = useVnWards(
    form?.country === VIETNAM ? form.province_code : null,
  );

  const pending = save.isPending || restarting;
  const locked = pending || blocked;
  const editing = customerId !== null;
  /** Chỉ một nút lưu: sửa khách, hoặc thêm đúng khách MISA đã chọn. */
  const single = editing || seed !== undefined;
  const connections = misaStatus.data?.connections ?? [];
  const set = (patch: Partial<CustomerForm>) => {
    setForm((current) => (current ? { ...current, ...patch } : current));
    setErrors((current) => {
      const changed = Object.keys(patch).filter((key) => current[key]);
      if (!changed.length) return current;
      return Object.fromEntries(
        Object.entries(current).filter(([key]) => !changed.includes(key)),
      );
    });
  };

  const requestClose = async () => {
    if (pending) return;
    const dirty =
      form !== null &&
      JSON.stringify(formToPayload(form, customer)) !== initial;
    if (dirty) {
      const accepted = await confirm({
        title: copy.discardTitle,
        content: copy.discardText,
        confirmText: copy.discardConfirm,
        cancelText: copy.keepEditing,
        tone: "danger",
      });
      if (!accepted) return;
    }
    dialog.close();
  };
  const close = () => {
    void requestClose();
  };

  const showErrors = (next: Record<string, string>) => {
    setErrors(next);
    if (!form) return;
    const fields = FIELD_ORDER.filter((field) => next[field]);
    // Phần trên luôn thấy được nên sửa trước, rồi mới tới các tab.
    const first =
      fields.find((field) => !tabOfField(field, form.kind)) ?? fields[0];
    if (!first) return;
    const target = tabOfField(first, form.kind);
    if (target) setTab(target);
    setFocus({ id: inputId(first) });
  };

  const submit = async (more: boolean) => {
    if (!form || locked || !online) return;
    const invalid = validateForm(form, copy);
    setMessage(null);
    if (Object.keys(invalid).length) {
      showErrors(invalid);
      return;
    }
    if (customer?.status === "ACTIVE" && form.status === "INACTIVE") {
      const accepted = await confirm({
        title: copy.deactivateTitle,
        content: copy.deactivateText,
        confirmText: copy.deactivateConfirm,
        cancelText: copy.keepEditing,
      });
      if (!accepted) return;
    }
    setErrors({});
    let saved: Customer;
    try {
      saved = await save.mutateAsync({
        id: customerId,
        version: customer?.version,
        payload: formToPayload(form, customer),
      });
    } catch (error) {
      const status = (error as { response?: { status?: number } } | null)
        ?.response?.status;
      const resolved = resolveFormErrors(error, FIELD_ORDER);
      if (status === 412) {
        setBlocked(true);
        setMessage(copy.stale);
      } else if (
        !editing &&
        !Object.keys(resolved.fieldErrors).length &&
        !(error instanceof ApiEnvelopeError) &&
        (status === undefined || status >= 500)
      ) {
        // Không rõ máy chủ đã lưu chưa: chặn bấm lại để khỏi thêm trùng.
        setBlocked(true);
        setMessage(copy.ambiguous);
      } else {
        setMessage(resolved.message);
        showErrors(resolved.fieldErrors);
      }
      return;
    }
    toast.success(editing ? copy.updated : copy.created, {
      description: `${saved.code} · ${saved.name}`,
    });
    onSaved(saved, more);
    if (!more) {
      dialog.close();
      return;
    }
    setRestarting(true);
    // Lấy mã tiếp theo; không lấy được thì để trống mã cho người dùng tự nhập.
    const next = await query.refetch();
    setRestarting(false);
    const fresh: CustomerFormOptions | undefined =
      next.data?.options ?? options;
    if (!fresh) return;
    setRound((current) => current + 1);
    start(
      blankForm(
        next.isError ? { ...fresh, next_code: "" } : fresh,
        form.kind,
        party.role,
      ),
    );
  };

  const take = (connection: string, partner: MisaPartner) => {
    if (!form) return;
    const group = partner.group;
    if (group)
      setAdded((current) => ({
        ...current,
        groups: [...current.groups, group],
      }));
    set(
      applyPartner(form, connection, partner, {
        editing,
        codeLocked: customer?.code_locked ?? false,
      }),
    );
    setPicker(null);
    toast.success(copy.takenFromMisa, {
      description: `${partner.code} · ${partner.name}`,
    });
  };

  const findByTax = async () => {
    if (!form || finding) return;
    const tax = form.tax_code.trim();
    const fail = (text: string) => {
      setErrors((current) => ({ ...current, tax_code: text }));
      setFocus({ id: inputId("tax_code") });
    };
    if (!tax) {
      fail(copy.taxNeeded);
      return;
    }
    setFinding(true);
    try {
      for (const connection of connections) {
        const rows = await party.api.misaPartners({
          connection: connection.key,
          q: tax,
          limit: 100,
        });
        const same = rows.filter((row) => row.tax_code === tax);
        const free = same.find(
          (row) => !row.customer || row.customer.id === customerId,
        );
        if (free) {
          take(connection.key, free);
          return;
        }
        if (same[0]?.customer) {
          fail(copy.taxUsed(same[0].customer.code || same[0].customer.name));
          return;
        }
      }
      fail(copy.taxNotOnMisa);
    } catch (error) {
      fail(getMutationErrorMessage(error));
    } finally {
      setFinding(false);
    }
  };

  const organization = form?.kind === "ORGANIZATION";
  // Mã theo MISA thì khóa ô; nhà cung cấp gửi MISA theo id nên mã luôn sửa được.
  const codeFromMisa =
    party.codeFollowsMisa &&
    (form?.misa.some((link) => link.state === "LINKED") ?? false);
  const badTabs = new Set(
    form
      ? Object.keys(errors)
          .filter((field) => errors[field])
          .map((field) => tabOfField(field, form.kind))
      : [],
  );
  const showStatus = editing || Boolean(seed?.inactive);
  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: "contact", label: copy.tabContact },
    { key: "payment", label: copy.tabPayment },
    { key: "bank", label: copy.tabBank },
    { key: "address", label: copy.tabAddress },
    { key: "note", label: copy.tabNote },
    // Nhà cung cấp chỉ có ô trạng thái ở tab này, mà thêm mới thì chưa cần chọn.
    ...(party.hasMarket || showStatus
      ? [{ key: "extra" as const, label: copy.tabExtra }]
      : []),
  ];

  const unique = <T extends { id: string }>(rows: T[]) => [
    ...new Map(rows.map((row) => [row.id, row])).values(),
  ];
  const groups = unique([
    ...(options?.groups ?? []),
    ...(customer?.group ? [customer.group] : []),
    ...(seed?.group ? [seed.group] : []),
    ...added.groups,
  ]).sort((a, b) => a.group_code.localeCompare(b.group_code, "vi"));
  const terms = unique([
    ...(options?.payment_terms ?? []),
    ...(customer?.payment_term ? [customer.payment_term] : []),
    ...added.terms,
  ]);
  const sellers = unique([
    ...(options?.sales_users ?? []),
    ...(customer?.sales_user ? [customer.sales_user] : []),
  ]);
  const accounts = (rows: Array<{ number: string; name: string }> = []) =>
    rows.map((row) => ({
      value: row.number,
      label: row.number,
      description: row.name,
    }));
  const provinceNames = provinces.map((row) => stripDivisionPrefix(row.name));

  const body = () => {
    if (!form) return null;
    const code = (
      <TextCell
        field="code"
        label={copy.code}
        s={organization ? 4 : 7}
        m={6}
        max={party.codeMax}
        required
        readOnly={codeFromMisa || customer?.code_locked}
        hint={
          codeFromMisa
            ? copy.codeFromMisa
            : customer?.code_locked
              ? copy.codeLocked
              : undefined
        }
      />
    );
    const tax = (
      <TextCell
        field="tax_code"
        label={organization ? copy.taxOrId : copy.tax}
        s={5}
        m={12}
        max={14}
        end={
          connections.length ? (
            <UiIconButton
              aria-label={copy.findTax}
              title={copy.findTax}
              disabled={locked || finding || !online}
              onClick={() => {
                void findByTax();
              }}
            >
              <UiIcon name="search" size="sm" />
            </UiIconButton>
          ) : undefined
        }
      />
    );
    const name = (s: number) => (
      <TextCell field="name" label={copy.name} s={s} max={200} required />
    );
    const address = (
      <TextCell
        field="address"
        label={copy.address}
        placeholder={copy.addressExample}
        rows={3}
        max={500}
      />
    );
    const classification = (
      <>
        <ChoiceCell
          field="group_id"
          label={copy.group}
          columns={[copy.groupCode, copy.groupName]}
          options={groups.map((group) => ({
            value: group.id,
            label: group.group_code,
            description: group.group_name,
          }))}
          addLabel={copy.addGroup}
          onAdd={() => setQuick("group")}
        />
        <ChoiceCell
          field="sales_user_id"
          label={copy.salesUser}
          columns={[copy.username, copy.fullName]}
          options={sellers.map((seller) => ({
            value: seller.id,
            label: seller.username,
            description: seller.name,
          }))}
        />
        <Cell>
          <div className="hn-kh-inline">
            <label className="hn-kh-check">
              <input
                type="checkbox"
                checked={form.is_internal}
                disabled={locked}
                onChange={(event) => set({ is_internal: event.target.checked })}
              />
              {copy.internal}
            </label>
            <button
              type="button"
              className="hn-kh-help"
              aria-label={copy.internalHelp}
              aria-expanded={helpOpen}
              onClick={() => setHelpOpen((open) => !open)}
            >
              ?
            </button>
          </div>
          {helpOpen ? <p className="hn-kh-hint">{copy.internalText}</p> : null}
        </Cell>
      </>
    );
    const salutation = (
      <ChoiceCell
        field="salutation"
        label={copy.salutation}
        s={4}
        options={asOptions(SALUTATIONS)}
      />
    );
    const email = (
      <TextCell field="email" label={copy.email} inputMode="email" />
    );
    const legal = (
      <TextCell
        field="legal_representative"
        label={copy.legalRepresentative}
        max={200}
      />
    );
    const phone = (label: string) => (
      <TextCell field="phone" label={label} max={15} inputMode="tel" />
    );
    const landline = (label: string, s: number) => (
      <TextCell field="landline" label={label} s={s} max={15} inputMode="tel" />
    );
    const setBank = (index: number, patch: Partial<BankRow>) =>
      set({
        bank_accounts: form.bank_accounts.map((row, at) =>
          at === index ? { ...row, ...patch } : row,
        ),
      });
    const setDelivery = (index: number, value: string) =>
      set({
        delivery_addresses: form.delivery_addresses.map((row, at) =>
          at === index ? value : row,
        ),
      });
    const bankColumns: Array<[keyof BankRow, string]> = [
      ["account_no", copy.bankAccountNo],
      ["bank_name", copy.bankName],
      ["branch", copy.bankBranch],
      ["province", copy.bankProvince],
    ];
    const addRow = (
      onClick: () => void,
      onClear: () => void,
      count: number,
    ) => (
      <div className="hn-kh-rows">
        <ActionButton
          kind="create"
          className="hn-kh-outline"
          disabled={locked || count >= 50}
          onClick={onClick}
        >
          {copy.addRow}
        </ActionButton>
        {count ? (
          <ActionButton
            kind="delete"
            className="hn-kh-outline is-danger"
            icon={null}
            disabled={locked}
            onClick={onClear}
          >
            {copy.clearRows}
          </ActionButton>
        ) : null}
      </div>
    );
    const wardOptions = wards.data.map((ward) => ({
      value: ward.code,
      label: ward.name,
    }));
    const panels: Record<TabKey, () => ReactNode> = {
      contact: () =>
        organization ? (
          <div className="hn-kh-two">
            <div className="hn-kh-grid">
              <h3>{copy.contactPerson}</h3>
              <ChoiceCell
                field="salutation"
                label={copy.salutation}
                s={4}
                m={6}
                options={asOptions(SALUTATIONS)}
              />
              <TextCell
                field="contact_name"
                label={copy.fullName}
                s={8}
                max={200}
              />
              {email}
              {phone(copy.phone)}
              {legal}
            </div>
            <div className="hn-kh-grid">
              <h3>{copy.invoiceReceiver}</h3>
              <TextCell
                field="invoice_contact_name"
                label={copy.fullName}
                max={200}
              />
              <TextCell
                field="invoice_email"
                label={copy.email}
                placeholder={copy.manyEmails}
                max={500}
              />
              <TextCell
                field="invoice_phone"
                label={copy.phone}
                max={15}
                inputMode="tel"
              />
            </div>
          </div>
        ) : (
          <div className="hn-kh-two">
            <div className="hn-kh-grid">
              {email}
              {phone(copy.mobile)}
              {landline(copy.landline, 12)}
            </div>
            <div className="hn-kh-grid">
              <TextCell field="passport_no" label={copy.passport} max={20} />
              {legal}
            </div>
          </div>
        ),
      payment: () => (
        <div className="hn-kh-grid">
          <ChoiceCell
            field="payment_term_id"
            label={copy.paymentTerm}
            s={4}
            columns={[copy.termCode, copy.termName]}
            options={terms.map((term) => ({
              value: term.id,
              label: term.term_code,
              description: term.term_name,
            }))}
            onPick={(id) => {
              const term = terms.find((row) => row.id === id);
              return term ? { credit_days: String(term.due_days) } : {};
            }}
            addLabel={copy.addTerm}
            onAdd={() => setQuick("term")}
          />
          <Cell s={4} m={6}>
            <UiNumberField
              id={inputId("credit_days")}
              fullWidth
              label={copy.creditDays}
              value={form.credit_days}
              onChange={(value) => set({ credit_days: value })}
              rule={CREDIT_DAYS_RULE}
              disabled={locked}
              error={Boolean(errors.credit_days)}
              helperText={errors.credit_days}
              slotProps={SHRINK}
            />
          </Cell>
          <Cell s={4} m={6}>
            <UiPriceField
              id={inputId("credit_limit")}
              fullWidth
              label={copy.creditLimit}
              value={form.credit_limit}
              onChange={(value) => set({ credit_limit: value })}
              rule={CREDIT_LIMIT_RULE}
              disabled={locked}
              error={Boolean(errors.credit_limit)}
              helperText={errors.credit_limit}
              slotProps={SHRINK}
            />
          </Cell>
          {form.is_customer ? (
            <ChoiceCell
              field="receivable_account"
              label={copy.receivable}
              s={4}
              keep
              columns={[copy.accountNumber, copy.accountName]}
              options={accounts(options?.receivable_accounts)}
            />
          ) : null}
          {form.is_vendor ? (
            <ChoiceCell
              field="payable_account"
              label={copy.payable}
              s={4}
              keep
              columns={[copy.accountNumber, copy.accountName]}
              options={accounts(options?.payable_accounts)}
            />
          ) : null}
        </div>
      ),
      bank: () => (
        <>
          <div className="hn-kh-table">
            <table>
              <thead>
                <tr>
                  {bankColumns.map(([key, label]) => (
                    <th key={key}>{label}</th>
                  ))}
                  <th aria-label={copy.removeRow} />
                </tr>
              </thead>
              <tbody>
                {form.bank_accounts.map((row, index) => (
                  <tr key={index}>
                    {bankColumns.map(([key, label]) => (
                      <td key={key}>
                        <UiTextField
                          id={
                            key === "account_no"
                              ? `${inputId("bank")}-${index}`
                              : undefined
                          }
                          fullWidth
                          value={row[key]}
                          disabled={locked}
                          onChange={(event) =>
                            setBank(index, { [key]: event.target.value })
                          }
                          slotProps={{
                            htmlInput: {
                              "aria-label": `${label}, ${copy.row} ${index + 1}`,
                              maxLength: 200,
                              autoComplete: "off",
                              inputMode:
                                key === "account_no" ? "numeric" : undefined,
                            },
                          }}
                        />
                      </td>
                    ))}
                    <td>
                      <UiIconButton
                        className="hn-kh-remove"
                        aria-label={`${copy.removeRow} ${index + 1}`}
                        title={copy.removeRow}
                        disabled={locked}
                        onClick={() =>
                          set({
                            bank_accounts: form.bank_accounts.filter(
                              (_row, at) => at !== index,
                            ),
                          })
                        }
                      >
                        <UiIcon name="trash" size="sm" />
                      </UiIconButton>
                    </td>
                  </tr>
                ))}
                {!form.bank_accounts.length ? (
                  <tr>
                    <td colSpan={5} className="hn-kh-table-empty">
                      {copy.noBank}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
          {addRow(
            () => {
              set({
                bank_accounts: [...form.bank_accounts, { ...EMPTY_BANK }],
              });
              setFocus({
                id: `${inputId("bank")}-${form.bank_accounts.length}`,
              });
            },
            () => set({ bank_accounts: [] }),
            form.bank_accounts.length,
          )}
        </>
      ),
      address: () => (
        <div className="hn-kh-two">
          <div className="hn-kh-grid">
            <h3>{copy.geography}</h3>
            <ChoiceCell
              field="country"
              label={copy.country}
              keep
              options={asOptions(COUNTRIES)}
            />
            {form.country === VIETNAM ? (
              <>
                <Cell s={6}>
                  <UiAutocomplete
                    id={inputId("province_code")}
                    shrinkLabel
                    label={copy.province}
                    disabled={locked}
                    options={provinces.map((row) => ({
                      value: row.code,
                      label: row.name,
                    }))}
                    value={form.province_code}
                    onChange={(value) =>
                      set({
                        province_code: value === null ? null : Number(value),
                        province_name:
                          provinces.find((row) => row.code === value)?.name ??
                          "",
                        ward_code: null,
                        ward_name: "",
                      })
                    }
                  />
                </Cell>
                <Cell s={6}>
                  <UiAutocomplete
                    id={inputId("ward_code")}
                    shrinkLabel
                    label={copy.ward}
                    placeholder={
                      form.province_code === null
                        ? copy.pickProvinceFirst
                        : undefined
                    }
                    disabled={locked || form.province_code === null}
                    loading={wards.loading}
                    options={
                      form.ward_code !== null &&
                      !wardOptions.some((row) => row.value === form.ward_code)
                        ? [
                            { value: form.ward_code, label: form.ward_name },
                            ...wardOptions,
                          ]
                        : wardOptions
                    }
                    value={form.ward_code}
                    onChange={(value) =>
                      set({
                        ward_code: value === null ? null : Number(value),
                        ward_name:
                          wards.data.find((row) => row.code === value)?.name ??
                          "",
                      })
                    }
                  />
                </Cell>
              </>
            ) : null}
          </div>
          <div>
            <div className="hn-kh-inline">
              <h3>{copy.deliveryAddress}</h3>
              <label className="hn-kh-check">
                <input
                  type="checkbox"
                  checked={form.delivery_same_as_address}
                  disabled={locked}
                  onChange={(event) =>
                    set({ delivery_same_as_address: event.target.checked })
                  }
                />
                {copy.sameAddress}
              </label>
            </div>
            {form.delivery_same_as_address ? (
              <div className="hn-kh-delivery">
                <UiTextField
                  fullWidth
                  value={form.address}
                  placeholder={copy.noCustomerAddress}
                  slotProps={{
                    input: { readOnly: true },
                    htmlInput: {
                      "aria-label": `${copy.deliveryAddress}: ${copy.sameAddress}`,
                    },
                  }}
                />
              </div>
            ) : null}
            {form.delivery_addresses.map((row, index) => (
              <div className="hn-kh-delivery" key={index}>
                <UiTextField
                  id={`${inputId("delivery")}-${index}`}
                  fullWidth
                  value={row}
                  disabled={locked}
                  onChange={(event) => setDelivery(index, event.target.value)}
                  slotProps={{
                    htmlInput: {
                      "aria-label": `${copy.deliveryAddress} ${index + 1}`,
                      maxLength: 500,
                    },
                  }}
                />
                <UiIconButton
                  className="hn-kh-remove"
                  aria-label={`${copy.removeDelivery} ${index + 1}`}
                  title={copy.removeDelivery}
                  disabled={locked}
                  onClick={() =>
                    set({
                      delivery_addresses: form.delivery_addresses.filter(
                        (_row, at) => at !== index,
                      ),
                    })
                  }
                >
                  <UiIcon name="trash" size="sm" />
                </UiIconButton>
              </div>
            ))}
            {addRow(
              () => {
                set({ delivery_addresses: [...form.delivery_addresses, ""] });
                setFocus({
                  id: `${inputId("delivery")}-${form.delivery_addresses.length}`,
                });
              },
              () => set({ delivery_addresses: [] }),
              form.delivery_addresses.length,
            )}
          </div>
        </div>
      ),
      note: () => (
        <div className="hn-kh-grid">
          <TextCell
            field="note"
            label={copy.note}
            rows={4}
            max={party.noteMax}
          />
        </div>
      ),
      extra: () => (
        <div className="hn-kh-grid">
          {party.hasMarket ? (
            <>
              <ChoiceCell
                field="market"
                label={copy.market}
                s={4}
                m={6}
                options={asOptions(MARKETS)}
              />
              <ChoiceCell
                field="region"
                label={copy.region}
                s={4}
                m={6}
                options={asOptions(provinceNames)}
              />
            </>
          ) : null}
          {showStatus ? (
            <ChoiceCell
              field="status"
              label={copy.status}
              s={4}
              keep
              options={(["ACTIVE", "INACTIVE"] as CustomerStatus[]).map(
                (value) => ({
                  value,
                  label: value === "ACTIVE" ? copy.active : copy.inactive,
                }),
              )}
            />
          ) : null}
          {party.hasMarket ? (
            <Cell>
              <p className="hn-kh-hint">{copy.extraNote}</p>
            </Cell>
          ) : null}
        </div>
      ),
    };
    return (
      <FormContext.Provider value={{ form, errors, disabled: locked, set }}>
        {connections.length ? (
          <div className="hn-kh-strips">
            {connections.map((connection) => (
              <CustomerMisaStrip
                key={connection.key}
                connection={connection}
                link={form.misa.find(
                  (link) => link.connection === connection.key,
                )}
                code={form.code}
                customerId={customerId}
                onTake={(partner) => take(connection.key, partner)}
                onPick={() => setPicker(connection)}
                onUnlink={() =>
                  set({
                    misa: form.misa.filter(
                      (link) => link.connection !== connection.key,
                    ),
                  })
                }
              />
            ))}
          </div>
        ) : null}
        <form
          id={formId}
          key={round}
          className="hn-kh-body"
          noValidate
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            void submit(false);
          }}
        >
          {message ? (
            <div className="hn-kh-notice is-error" role="alert">
              {message}
            </div>
          ) : null}
          {!online ? (
            <div className="hn-kh-notice" role="status">
              {copy.offline}
            </div>
          ) : null}
          <div className="hn-kh-two">
            <div className="hn-kh-grid">
              {organization ? (
                <>
                  {tax}
                  <TextCell
                    field="budget_code"
                    label={copy.budgetCode}
                    s={3}
                    m={6}
                    max={20}
                  />
                  {code}
                  {name(12)}
                </>
              ) : (
                <>
                  <TextCell
                    field="id_number"
                    label={copy.idNumber}
                    s={5}
                    max={12}
                    inputMode="numeric"
                  />
                  <DateCell label={copy.idIssuedOn} s={4} m={6} />
                  <TextCell
                    field="id_issued_place"
                    label={copy.idIssuedPlace}
                    s={3}
                    m={6}
                    max={200}
                  />
                  {code}
                  {tax}
                  {salutation}
                  {name(8)}
                </>
              )}
              {address}
            </div>
            <div className="hn-kh-grid">
              {organization ? (
                <>
                  {landline(copy.telephone, 5)}
                  <TextCell field="website" label={copy.website} s={7} />
                </>
              ) : null}
              {classification}
            </div>
          </div>
          <div className="hn-kh-tabs">
            <UiTabs
              aria-label={copy.tabs}
              value={tab}
              onChange={(key) => setTab(key as TabKey)}
              items={tabs.map(({ key, label }) => ({
                key,
                label: badTabs.has(key) ? (
                  <span
                    className="hn-kh-tab-bad"
                    aria-label={`${label}, ${copy.tabHasError}`}
                  >
                    {label}
                  </span>
                ) : (
                  label
                ),
              }))}
            />
          </div>
          <section
            className="hn-kh-panel"
            aria-label={tabs.find(({ key }) => key === tab)?.label}
          >
            {panels[tab]()}
          </section>
        </form>
        {picker ? (
          <CustomerMisaPicker
            connection={picker}
            customerId={customerId}
            onClose={() => setPicker(null)}
            onPick={(partner) => take(picker.key, partner)}
          />
        ) : null}
        {quick === "group" ? (
          <PartnerGroupDialog
            groups={groups}
            onClose={() => setQuick(null)}
            onSaved={(group) => {
              setAdded((current) => ({
                ...current,
                groups: [...current.groups, group],
              }));
              set({ group_id: group.id });
            }}
          />
        ) : null}
        {quick === "term" ? (
          <PaymentTermQuickAdd
            onClose={() => setQuick(null)}
            onAdded={(term) => {
              setAdded((current) => ({
                ...current,
                terms: [...current.terms, term],
              }));
              set({
                payment_term_id: term.id,
                credit_days: String(term.due_days),
              });
              setQuick(null);
            }}
          />
        ) : null}
      </FormContext.Provider>
    );
  };

  const title = editing ? copy.edit : copy.create;
  return (
    <UiDialog
      {...dialog.dialogProps}
      onClose={close}
      contentReady
      maxWidth={false}
      className="hn-kh-dialog"
      data-mvp-screen={party.screens.form}
      aria-labelledby={titleId}
      title={
        <span className="hn-kh-head">
          <span id={titleId}>{title}</span>
          {form ? (
            <>
              <span
                className="hn-kh-kinds"
                role="radiogroup"
                aria-label={copy.kind}
              >
                {CUSTOMER_KINDS.map((kind) => (
                  <label className="hn-kh-check" key={kind}>
                    <input
                      type="radio"
                      name="hn-kh-kind"
                      checked={form.kind === kind}
                      disabled={locked}
                      onChange={() => set({ kind })}
                    />
                    {kind === "ORGANIZATION"
                      ? copy.organization
                      : copy.individual}
                  </label>
                ))}
              </span>
              <label className="hn-kh-check">
                <input
                  type="checkbox"
                  checked={form[party.otherFlag]}
                  disabled={locked}
                  onChange={(event) =>
                    set({ [party.otherFlag]: event.target.checked })
                  }
                />
                {copy.isOther}
              </label>
            </>
          ) : null}
        </span>
      }
      closeButton={{ label: copy.close, onClick: close, disabled: pending }}
      actions={
        <>
          <ActionButton
            kind="cancel"
            className="hn-kh-outline"
            onClick={close}
            disabled={pending}
          >
            {copy.cancel}
          </ActionButton>
          <ActionButton
            kind="save"
            className={single ? "hn-kh-primary" : "hn-kh-outline"}
            appearance={single ? undefined : "flat"}
            icon={single ? undefined : null}
            type="submit"
            form={formId}
            loading={pending}
            disabled={!form || blocked || !online}
          >
            {editing ? copy.saveChanges : copy.save}
          </ActionButton>
          {single ? null : (
            <ActionButton
              kind="save"
              className="hn-kh-primary"
              disabled={!form || locked || !online}
              onClick={() => {
                void submit(true);
              }}
            >
              {copy.saveAndNew}
            </ActionButton>
          )}
        </>
      }
    >
      {query.isError && !form ? (
        <div className="hn-kh-body">
          <ApiErrorAlert
            error={query.error}
            title={copy.loadFormError}
            onRetry={() => {
              void query.refetch();
            }}
          />
        </div>
      ) : form ? (
        body()
      ) : (
        <div className="hn-kh-loading" role="status">
          {copy.loadingForm}
        </div>
      )}
      {confirmDialog}
    </UiDialog>
  );
}
