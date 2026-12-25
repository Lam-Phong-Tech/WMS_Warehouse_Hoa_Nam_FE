/** Thêm nhanh nhóm khách hàng và điều khoản thanh toán ngay trong form Khách hàng. */
import { useState, type FormEvent, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { ActionButton } from "@/shared/components/actions";
import { resolveFormErrors } from "@/shared/api/api-error";
import { UiDialog, UiNumberField, UiTextField } from "@/shared/ui";
import { CREDIT_DAYS_RULE } from "./customer-form";
import { UiAutocomplete } from "@/shared/ui/forms";
import { useCustomerCopy } from "@/modules/master-data/pages/customer-copy";
import {
  createPartnerGroup,
  createPaymentTerm,
  type PartnerGroup,
  type PaymentTerm,
} from "@/modules/master-data/services/customer.service";

const shrink = { inputLabel: { shrink: true } };

function QuickDialog({
  id,
  title,
  pending,
  message,
  onClose,
  onSubmit,
  children,
}: {
  id: string;
  title: string;
  pending: boolean;
  message: string | null;
  onClose: () => void;
  onSubmit: () => void;
  children: ReactNode;
}) {
  const { copy } = useCustomerCopy();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!pending) onSubmit();
  };
  const close = () => {
    if (!pending) onClose();
  };
  return (
    <UiDialog
      open
      contentReady
      maxWidth="sm"
      className="hn-kh-quick"
      title={title}
      onClose={close}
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
            className="hn-kh-primary"
            type="submit"
            form={id}
            loading={pending}
          >
            {copy.save}
          </ActionButton>
        </>
      }
    >
      <form id={id} className="hn-kh-grid" onSubmit={submit} noValidate>
        {message ? (
          <div className="hn-kh-notice is-error" role="alert">
            {message}
          </div>
        ) : null}
        {children}
      </form>
    </UiDialog>
  );
}

/** Mã và tên của mục thêm nhanh, cùng phần kiểm tra và gắn lỗi máy chủ vào ô. */
function useQuickAdd<T>(
  fields: readonly string[],
  codeField: string,
  nameField: string,
  create: (code: string, name: string) => Promise<T>,
  onAdded: (row: T) => void,
) {
  const { copy } = useCustomerCopy();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const mutation = useMutation({
    retry: false,
    mutationFn: () => create(code.trim(), name.trim()),
    onSuccess: onAdded,
    onError: (error) => {
      const resolved = resolveFormErrors(error, fields);
      setErrors(resolved.fieldErrors);
      setMessage(resolved.message);
    },
  });
  const submit = () => {
    const next: Record<string, string> = {};
    if (!code.trim()) next[codeField] = copy.needCode;
    else if (code.includes(";")) next[codeField] = copy.noSemicolon;
    if (!name.trim()) next[nameField] = copy.needName;
    else if (name.includes(";")) next[nameField] = copy.noSemicolon;
    setErrors(next);
    setMessage(null);
    if (!Object.keys(next).length) mutation.mutate();
  };
  const clear = (field: string) =>
    setErrors((current) => ({ ...current, [field]: "" }));
  return {
    pending: mutation.isPending,
    message,
    submit,
    errors,
    codeProps: {
      value: code,
      onChange: (event: { target: { value: string } }) => {
        setCode(event.target.value);
        clear(codeField);
      },
      error: Boolean(errors[codeField]),
      helperText: errors[codeField],
      disabled: mutation.isPending,
    },
    nameProps: {
      value: name,
      onChange: (event: { target: { value: string } }) => {
        setName(event.target.value);
        clear(nameField);
      },
      error: Boolean(errors[nameField]),
      helperText: errors[nameField],
      disabled: mutation.isPending,
    },
  };
}

export function PartnerGroupQuickAdd({
  groups,
  onClose,
  onAdded,
}: {
  groups: PartnerGroup[];
  onClose: () => void;
  onAdded: (group: PartnerGroup) => void;
}) {
  const { copy } = useCustomerCopy();
  const [parent, setParent] = useState("");
  const [description, setDescription] = useState("");
  const quick = useQuickAdd(
    ["group_code", "group_name", "parent_id", "description"],
    "group_code",
    "group_name",
    (group_code, group_name) =>
      createPartnerGroup({
        group_code,
        group_name,
        parent_id: parent || null,
        description: description.trim() || null,
      }),
    (group) => {
      toast.success(copy.groupAdded, {
        description: `${group.group_code} · ${group.group_name}`,
      });
      onAdded(group);
    },
  );
  return (
    <QuickDialog
      id="hn-kh-group-form"
      title={copy.groupTitle}
      pending={quick.pending}
      message={quick.message}
      onClose={onClose}
      onSubmit={quick.submit}
    >
      <div data-s="4">
        <UiTextField
          autoFocus
          required
          fullWidth
          label={copy.termCode}
          {...quick.codeProps}
          slotProps={{ ...shrink, htmlInput: { maxLength: 50 } }}
        />
      </div>
      <div data-s="8">
        <UiTextField
          required
          fullWidth
          label={copy.termName}
          {...quick.nameProps}
          slotProps={{ ...shrink, htmlInput: { maxLength: 255 } }}
        />
      </div>
      <div>
        <UiAutocomplete
          shrinkLabel
          label={copy.parentGroup}
          columns={[copy.groupCode, copy.groupName]}
          value={parent || null}
          onChange={(value) => setParent(String(value ?? ""))}
          options={groups.map((group) => ({
            value: group.id,
            label: group.group_code,
            description: group.group_name,
          }))}
          disabled={quick.pending}
          error={Boolean(quick.errors.parent_id)}
          helperText={quick.errors.parent_id}
        />
      </div>
      <div>
        <UiTextField
          fullWidth
          multiline
          rows={3}
          label={copy.description}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          disabled={quick.pending}
          error={Boolean(quick.errors.description)}
          helperText={quick.errors.description}
          slotProps={{ ...shrink, htmlInput: { maxLength: 500 } }}
        />
      </div>
    </QuickDialog>
  );
}

export function PaymentTermQuickAdd({
  onClose,
  onAdded,
}: {
  onClose: () => void;
  onAdded: (term: PaymentTerm) => void;
}) {
  const { copy } = useCustomerCopy();
  const [days, setDays] = useState("");
  const quick = useQuickAdd(
    ["term_code", "term_name", "due_days"],
    "term_code",
    "term_name",
    (term_code, term_name) =>
      createPaymentTerm({ term_code, term_name, due_days: Number(days || 0) }),
    (term) => {
      toast.success(copy.termAdded, {
        description: `${term.term_code} · ${term.term_name}`,
      });
      onAdded(term);
    },
  );
  return (
    <QuickDialog
      id="hn-kh-term-form"
      title={copy.addTerm}
      pending={quick.pending}
      message={quick.message}
      onClose={onClose}
      onSubmit={quick.submit}
    >
      <div data-s="4">
        <UiTextField
          autoFocus
          required
          fullWidth
          label={copy.termCode}
          {...quick.codeProps}
          slotProps={{ ...shrink, htmlInput: { maxLength: 50 } }}
        />
      </div>
      <div data-s="8">
        <UiTextField
          required
          fullWidth
          label={copy.termName}
          {...quick.nameProps}
          slotProps={{ ...shrink, htmlInput: { maxLength: 255 } }}
        />
      </div>
      <div data-s="4">
        <UiNumberField
          fullWidth
          label={copy.creditDays}
          value={days}
          onChange={setDays}
          rule={CREDIT_DAYS_RULE}
          disabled={quick.pending}
          error={Boolean(quick.errors.due_days)}
          helperText={quick.errors.due_days}
          slotProps={shrink}
        />
      </div>
    </QuickDialog>
  );
}
