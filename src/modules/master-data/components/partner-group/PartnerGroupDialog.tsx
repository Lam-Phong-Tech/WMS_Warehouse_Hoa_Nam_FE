/** Thêm, sửa nhóm khách hàng, nhà cung cấp. Dùng ở trang GRP-01 và nút "+" của form Khách hàng. */
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ActionButton } from "@/shared/components/actions";
import { resolveFormErrors } from "@/shared/api/api-error";
import { invalidateMasterDerived } from "@/shared/cache/invalidation";
import { useDialogExit } from "@/shared/utils/useDialogExit";
import { UiDialog, UiSelect, UiTextField, useUiConfirm } from "@/shared/ui";
import { UiAutocomplete } from "@/shared/ui/forms";
import { usePartnerGroupCopy } from "@/modules/master-data/pages/partner-group-copy";
import {
  createPartnerGroup,
  updatePartnerGroup,
  type PartnerGroupRecord,
} from "@/modules/master-data/services/partner-group.service";
import { groupBranch, groupTree, type TreeGroup } from "./partner-group-tree";
import "@/modules/master-data/components/customer/customer-form.css";

const FIELDS = [
  "group_code",
  "group_name",
  "parent_id",
  "description",
  "status",
] as const;
const SHRINK = { inputLabel: { shrink: true } };

export function PartnerGroupDialog({
  group = null,
  groups,
  allowMore = false,
  onClose,
  onSaved,
}: {
  /** null: thêm nhóm mới. */
  group?: PartnerGroupRecord | null;
  groups: ReadonlyArray<TreeGroup & { status?: string }>;
  /** Hiện nút "Lưu và thêm"; `onSaved` nhận `more = true` và form vẫn mở. */
  allowMore?: boolean;
  onClose: () => void;
  onSaved: (group: PartnerGroupRecord, more: boolean) => void;
}) {
  const { copy } = usePartnerGroupCopy();
  const client = useQueryClient();
  const formId = useId();
  const codeRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const dialog = useDialogExit(onClose);
  const { confirm, confirmDialog } = useUiConfirm();
  const [form, setForm] = useState({
    group_code: group?.group_code ?? "",
    group_name: group?.group_name ?? "",
    parent_id: group?.parent_id ?? "",
    description: group?.description ?? "",
    status: group?.status ?? ("ACTIVE" as PartnerGroupRecord["status"]),
  });
  const [initial, setInitial] = useState(form);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  // Ô nhập bị khóa trong lúc lưu nên chỉ đưa con trỏ về sau khi form mở khóa.
  const [focus, setFocus] = useState<{ field: "code" | "name" } | null>(null);
  useEffect(() => {
    if (focus) (focus.field === "code" ? codeRef : nameRef).current?.focus();
  }, [focus]);

  const save = useMutation({
    retry: false,
    mutationFn: () => {
      const payload = {
        group_name: form.group_name.trim(),
        parent_id: form.parent_id || null,
        description: form.description.trim() || null,
      };
      return group
        ? updatePartnerGroup(group, { ...payload, status: form.status })
        : createPartnerGroup({
            ...payload,
            group_code: form.group_code.trim(),
          });
    },
    onError: () => {
      /* Form giữ lỗi: dưới ô hoặc ở đầu form, không hiện thêm toast. */
    },
  });
  const pending = save.isPending;
  const locked = pending || blocked;

  const set = (patch: Partial<typeof form>) => {
    setForm((current) => ({ ...current, ...patch }));
    setErrors((current) => ({
      ...current,
      ...Object.fromEntries(Object.keys(patch).map((key) => [key, ""])),
    }));
  };
  const showErrors = (next: Record<string, string>) => {
    setErrors(next);
    if (next.group_code) setFocus({ field: "code" });
    else if (next.group_name) setFocus({ field: "name" });
  };

  const banned = group ? groupBranch(groups, group.id) : new Set<string>();
  const parents = groupTree(groups).filter(
    ({ group: item }) =>
      !banned.has(item.id) &&
      (item.status !== "INACTIVE" || item.id === group?.parent_id),
  );

  const submit = async (more: boolean) => {
    if (locked) return;
    const next: Record<string, string> = {};
    const code = form.group_code.trim();
    if (!group) {
      const used = groups.find(
        (item) => item.group_code.toLowerCase() === code.toLowerCase(),
      );
      if (!code) next.group_code = copy.needCode;
      else if (code.includes(";")) next.group_code = copy.noSemicolon;
      else if (used)
        next.group_code = copy.duplicate(used.group_code, used.group_name);
    }
    if (!form.group_name.trim()) next.group_name = copy.needName;
    else if (form.group_name.includes(";")) next.group_name = copy.noSemicolon;
    setMessage(null);
    showErrors(next);
    if (Object.keys(next).length) return;
    let saved: PartnerGroupRecord;
    try {
      saved = await save.mutateAsync();
    } catch (error) {
      const status = (error as { response?: { status?: number } } | null)
        ?.response?.status;
      void invalidateMasterDerived(client);
      if (status === 412) {
        setBlocked(true);
        setMessage(copy.stale);
        return;
      }
      const resolved = resolveFormErrors(error, FIELDS);
      setMessage(resolved.message);
      showErrors(resolved.fieldErrors);
      return;
    }
    toast.success(group ? copy.updated : copy.created, {
      description: `${saved.group_code} · ${saved.group_name}`,
    });
    onSaved(saved, more);
    void invalidateMasterDerived(client);
    if (!more) {
      dialog.close();
      return;
    }
    // Thêm tiếp: giữ nhóm cha vì thường nhập liền nhiều nhóm con.
    const blank = { ...form, group_code: "", group_name: "", description: "" };
    setForm(blank);
    setInitial(blank);
    setFocus({ field: "code" });
  };

  const requestClose = async () => {
    if (pending) return;
    if (JSON.stringify(form) !== JSON.stringify(initial)) {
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

  return (
    <UiDialog
      {...dialog.dialogProps}
      onClose={close}
      contentReady
      maxWidth="sm"
      className="hn-kh-quick"
      title={group ? copy.editTitle : copy.createTitle}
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
            className={allowMore ? "hn-kh-outline" : "hn-kh-primary"}
            appearance={allowMore ? "flat" : undefined}
            icon={allowMore ? null : undefined}
            type="submit"
            form={formId}
            loading={pending}
            disabled={blocked}
          >
            {group ? copy.saveChanges : copy.save}
          </ActionButton>
          {allowMore ? (
            <ActionButton
              kind="save"
              className="hn-kh-primary"
              disabled={locked}
              onClick={() => {
                void submit(true);
              }}
            >
              {copy.saveAndNew}
            </ActionButton>
          ) : null}
        </>
      }
    >
      <form
        id={formId}
        className="hn-kh-grid"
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
        <div data-s="4">
          <UiTextField
            autoFocus={!group}
            required
            fullWidth
            inputRef={codeRef}
            label={copy.code}
            value={form.group_code}
            onChange={(event) => set({ group_code: event.target.value })}
            disabled={locked}
            error={Boolean(errors.group_code)}
            helperText={
              errors.group_code || (group ? copy.codeLocked : undefined)
            }
            slotProps={{
              ...SHRINK,
              htmlInput: { maxLength: 50, readOnly: Boolean(group) },
            }}
          />
        </div>
        <div data-s="8">
          <UiTextField
            autoFocus={Boolean(group)}
            required
            fullWidth
            inputRef={nameRef}
            label={copy.name}
            value={form.group_name}
            onChange={(event) => set({ group_name: event.target.value })}
            disabled={locked}
            error={Boolean(errors.group_name)}
            helperText={errors.group_name}
            slotProps={{ ...SHRINK, htmlInput: { maxLength: 255 } }}
          />
        </div>
        <div>
          <UiAutocomplete
            shrinkLabel
            label={copy.parent}
            columns={[copy.groupCode, copy.groupName]}
            value={form.parent_id || null}
            onChange={(value) => set({ parent_id: String(value ?? "") })}
            options={parents.map(({ group: item, depth }) => ({
              value: item.id,
              label: item.group_code,
              description: item.group_name,
              depth,
            }))}
            disabled={locked}
            error={Boolean(errors.parent_id)}
            helperText={errors.parent_id}
          />
        </div>
        <div>
          <UiTextField
            fullWidth
            multiline
            rows={3}
            label={copy.description}
            value={form.description}
            onChange={(event) => set({ description: event.target.value })}
            disabled={locked}
            error={Boolean(errors.description)}
            helperText={errors.description}
            slotProps={{ ...SHRINK, htmlInput: { maxLength: 500 } }}
          />
        </div>
        {group ? (
          <div>
            <UiSelect
              fullWidth
              label={copy.status}
              value={form.status}
              onChange={(value) =>
                set({ status: value as PartnerGroupRecord["status"] })
              }
              options={[
                { value: "ACTIVE", label: copy.active },
                { value: "INACTIVE", label: copy.inactive },
              ]}
              disabled={locked}
              error={Boolean(errors.status)}
              helperText={errors.status}
            />
          </div>
        ) : null}
      </form>
      {confirmDialog}
    </UiDialog>
  );
}
