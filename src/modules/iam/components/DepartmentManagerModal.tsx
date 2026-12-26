import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  useCreateIamDepartment,
  useIamDepartments,
  useUpdateIamDepartment,
} from "@/modules/iam/hooks/use-iam";
import type { IamDepartment } from "@/modules/iam/types/iam.types";
import { resolveFormErrors } from "@/shared/api/api-error";
import { ActionButton, ActionIconButton } from "@/shared/components/actions";
import { useT } from "@/shared/i18n/useT";
import { normalizeVietnamese } from "@/shared/lib/vn-address/vn-address.format";
import {
  MenuItem,
  UiAlert,
  UiDrawer,
  UiIcon,
  UiStatusBadge,
  UiTextField,
  useUiConfirm,
} from "@/shared/ui";
import "./iam-label-above.css";
import "./department-manager.css";

interface Props {
  open: boolean;
  onClose: () => void;
}

type DepartmentForm = {
  department_code: string;
  department_name: string;
  status: "ACTIVE" | "INACTIVE";
  description: string;
};

const EMPTY_FORM: DepartmentForm = {
  department_code: "",
  department_name: "",
  status: "ACTIVE",
  description: "",
};

/** Trần độ dài khớp BE AuthDepartmentController::store/update. */
const TEXT_LIMITS = {
  department_code: 80,
  department_name: 200,
  description: 500,
} as const;
type TextField = keyof typeof TEXT_LIMITS;
const TEXT_FIELDS = Object.keys(TEXT_LIMITS) as TextField[];

const NEW_ROW = "new";
const FORM_ID = "iam-department-form";
const fieldId = (field: keyof DepartmentForm) => `iam-${field}`;

function toForm(department: IamDepartment): DepartmentForm {
  return {
    department_code: department.department_code,
    department_name: department.department_name,
    status: department.status,
    description: department.description ?? "",
  };
}

/**
 * Mục 14: tạo/sửa phòng ban. Danh sách phòng ban trong ngăn bên phải; bấm vào
 * dòng nào thì form mở ngay tại dòng đó, mỗi lần chỉ mở một dòng.
 */
export function DepartmentManagerModal({ open, onClose }: Props) {
  const t = useT();
  const departmentsQuery = useIamDepartments({});
  const createMutation = useCreateIamDepartment();
  const updateMutation = useUpdateIamDepartment();
  const { confirm, confirmDialog } = useUiConfirm();
  const [keyword, setKeyword] = useState("");
  /** Dòng đang mở form: mã phòng ban, NEW_ROW, hoặc null khi đóng hết. */
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [initial, setInitial] = useState(EMPTY_FORM);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState<Partial<Record<TextField, string>>>({});
  const [message, setMessage] = useState("");
  const [focus, setFocus] = useState<{ id: string } | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const departments = departmentsQuery.data ?? [];
  const query = normalizeVietnamese(keyword);
  const visible = departments.filter(
    (department) =>
      // Dòng đang sửa luôn hiện, kẻo gõ tìm kiếm là mất form đang nhập.
      department.department_id === openRow ||
      normalizeVietnamese(
        `${department.department_code} ${department.department_name}`,
      ).includes(query),
  );
  const saving = createMutation.isPending || updateMutation.isPending;
  const dirty =
    openRow !== null && JSON.stringify(form) !== JSON.stringify(initial);

  useEffect(() => {
    // Ô nhập bị khóa trong lúc lưu nên phải chờ mở lại mới nhận được con trỏ.
    if (saving || !focus) return;
    formRef.current?.scrollIntoView?.({ block: "nearest" });
    document.getElementById(focus.id)?.focus({ preventScroll: true });
  }, [focus, saving]);

  const canLeave = async () =>
    !dirty ||
    (await confirm({
      title: t("iam.roleUi.discardTitle"),
      content: t("iam.userUi.discardBody"),
      confirmText: t("iam.roleUi.discard"),
      cancelText: t("iam.roleUi.keepEditing"),
      tone: "danger",
    }));

  const showRow = (row: string | null, next: DepartmentForm = EMPTY_FORM) => {
    setOpenRow(row);
    setInitial(next);
    setForm(next);
    setErrors({});
    setMessage("");
    setFocus(
      row === null
        ? null
        : {
            id: fieldId(
              row === NEW_ROW ? "department_code" : "department_name",
            ),
          },
    );
  };

  const openNew = async () => {
    if (saving || openRow === NEW_ROW || !(await canLeave())) return;
    showRow(NEW_ROW);
  };

  const toggle = async (department: IamDepartment) => {
    if (saving || !(await canLeave())) return;
    if (openRow === department.department_id) showRow(null);
    else showRow(department.department_id, toForm(department));
  };

  const close = async () => {
    if (!saving && (await canLeave())) onClose();
  };

  const change = (patch: Partial<DepartmentForm>) => {
    setForm((current) => ({ ...current, ...patch }));
    setErrors((current) => {
      const next = { ...current };
      Object.keys(patch).forEach((key) => delete next[key as TextField]);
      return next;
    });
  };

  const showErrors = (next: Partial<Record<TextField, string>>) => {
    setErrors(next);
    const first = TEXT_FIELDS.find((field) => next[field]);
    if (first) setFocus({ id: fieldId(first) });
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || openRow === null) return;
    const code = form.department_code.trim();
    const name = form.department_name.trim();
    setMessage("");
    const invalid: Partial<Record<TextField, string>> = {};
    if (!code) invalid.department_code = t("iam.department.errCodeRequired");
    if (!name) invalid.department_name = t("iam.department.errNameRequired");
    showErrors(invalid);
    if (Object.keys(invalid).length) return;

    const payload = {
      department_code: code,
      department_name: name,
      status: form.status,
      description: form.description.trim() || null,
    };
    try {
      if (openRow === NEW_ROW) await createMutation.mutateAsync(payload);
      else await updateMutation.mutateAsync({ departmentId: openRow, payload });
      showRow(null);
    } catch (error) {
      const resolved = resolveFormErrors(error, TEXT_FIELDS);
      showErrors(resolved.fieldErrors);
      setMessage(resolved.message ?? "");
    }
  };

  const textField = (
    field: TextField,
    label: string,
    placeholder: string,
    required = false,
  ) => (
    <UiTextField
      key={field}
      id={fieldId(field)}
      label={label}
      placeholder={placeholder}
      required={required}
      fullWidth
      autoComplete="off"
      disabled={saving}
      value={form[field]}
      onChange={(event) => change({ [field]: event.target.value })}
      error={Boolean(errors[field])}
      helperText={errors[field]}
      slotProps={{
        inputLabel: { shrink: true },
        htmlInput: { maxLength: TEXT_LIMITS[field] },
      }}
    />
  );

  const textFields = [
    textField(
      "department_code",
      t("iam.department.fieldCode"),
      t("iam.department.codePlaceholder"),
      true,
    ),
    textField(
      "department_name",
      t("iam.department.fieldName"),
      t("iam.department.namePlaceholder"),
      true,
    ),
    textField(
      "description",
      t("iam.department.fieldDescription"),
      t("iam.department.descriptionPlaceholder"),
    ),
  ];

  const editor = (
    <form
      ref={formRef}
      id={FORM_ID}
      className="hn-iam-department-form"
      onSubmit={submit}
      noValidate
    >
      {message ? <UiAlert tone="error">{message}</UiAlert> : null}
      <div className="hn-iam-department-fields">
        {textFields}
        <UiTextField
          id={fieldId("status")}
          select
          label={t("iam.department.fieldStatus")}
          fullWidth
          disabled={saving}
          value={form.status}
          onChange={(event) =>
            change({ status: event.target.value as DepartmentForm["status"] })
          }
          slotProps={{
            inputLabel: { shrink: true },
            select: {
              MenuProps: {
                slotProps: { paper: { className: "hn-iam-menu" } },
              },
            },
          }}
        >
          <MenuItem value="ACTIVE">{t("iam.department.statusActive")}</MenuItem>
          <MenuItem value="INACTIVE">
            {t("iam.department.statusInactive")}
          </MenuItem>
        </UiTextField>
      </div>
      <div className="hn-iam-department-actions">
        <ActionButton
          kind="cancel"
          disabled={saving}
          onClick={() => showRow(null)}
        >
          {t("iam.user.cancel")}
        </ActionButton>
        <ActionButton
          kind="save"
          className="hn-iam-primary"
          type="submit"
          disabled={saving}
        >
          {saving ? t("iam.user.saving") : t("iam.department.save")}
        </ActionButton>
      </div>
    </form>
  );

  return (
    <UiDrawer
      className="hn-iam-dialog hn-iam-label-above hn-iam-department"
      open={open}
      onClose={() => void close()}
      width={560}
      slotProps={{ paper: { role: "dialog", "aria-modal": true } }}
      title={
        <span className="hn-iam-drawer-title">
          {t("iam.department.title")}
          <ActionIconButton
            kind="close"
            label={t("common.close")}
            disabled={saving}
            onClick={() => void close()}
          />
        </span>
      }
    >
      <div className="hn-iam-department-toolbar">
        <UiTextField
          fullWidth
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          placeholder={t("iam.department.search")}
          slotProps={{
            htmlInput: { "aria-label": t("iam.department.search") },
            input: { startAdornment: <UiIcon name="search" size="sm" /> },
          }}
        />
        <ActionButton
          kind="create"
          className="hn-iam-primary"
          disabled={saving}
          onClick={() => void openNew()}
        >
          {t("iam.department.add")}
        </ActionButton>
      </div>

      {departmentsQuery.isError ? (
        <UiAlert
          tone="error"
          action={
            <ActionButton
              kind="refresh"
              onClick={() => void departmentsQuery.refetch()}
            >
              {t("iam.user.retry")}
            </ActionButton>
          }
        >
          {t("iam.department.loadError")}
        </UiAlert>
      ) : null}

      <ul className="hn-iam-department-list">
        {openRow === NEW_ROW ? (
          <li data-open="true">
            <h3>{t("iam.department.saveCreate")}</h3>
            {editor}
          </li>
        ) : null}
        {visible.map((department) => {
          const expanded = openRow === department.department_id;
          const active = department.status === "ACTIVE";
          return (
            <li key={department.department_id} data-open={expanded}>
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls={expanded ? FORM_ID : undefined}
                disabled={saving}
                onClick={() => void toggle(department)}
              >
                <span>
                  <strong>{department.department_name}</strong>
                  <small>{department.department_code}</small>
                </span>
                <UiStatusBadge
                  size="small"
                  tone={active ? "success" : "neutral"}
                  label={
                    active
                      ? t("iam.department.badgeActive")
                      : t("iam.department.badgeInactive")
                  }
                />
                <UiIcon name="angle-small-down" />
              </button>
              {expanded ? editor : null}
            </li>
          );
        })}
        {visible.length === 0 &&
        openRow !== NEW_ROW &&
        !departmentsQuery.isError ? (
          <li className="hn-iam-department-empty">
            {departmentsQuery.isPending
              ? t("iam.department.loading")
              : query
                ? t("iam.department.noMatch")
                : t("iam.department.empty")}
          </li>
        ) : null}
      </ul>
      {confirmDialog}
    </UiDrawer>
  );
}
