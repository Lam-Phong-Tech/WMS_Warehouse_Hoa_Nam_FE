/**
 * Hai hộp của danh sách khách, nhà cung cấp MISA chưa đồng bộ: thêm hàng loạt vào WMS (xác nhận rồi kết quả) và
 * liên kết với đối tác đã có trên WMS. Không ghi gì sang MISA.
 */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ActionButton } from "@/shared/components/actions";
import { ApiErrorAlert } from "@/shared/components/feedback/ApiErrorAlert";
import { getMutationErrorMessage } from "@/shared/api/api-error";
import { UiDialog, UiIcon } from "@/shared/ui";
import { useCustomerCopy } from "@/modules/master-data/pages/customer-copy";
import { useCustomerMisaCopy } from "@/modules/master-data/pages/customer-misa-copy";
import {
  useImportMisaPartners,
  useLinkCustomer,
} from "@/modules/master-data/hooks/use-customers";
import type {
  MisaImportItem,
  UnlinkedPartner,
  UnlinkedPick,
} from "@/modules/master-data/services/customer.service";
import { contactOf, sameCode } from "./customer-list-shared";
import { usePartnerParty } from "./partner-party";

export function CustomerMisaImportDialog({
  picks,
  online,
  onClose,
  onImported,
  onSeeCustomers,
}: {
  picks: UnlinkedPick[];
  online: boolean;
  onClose: () => void;
  /** Các mã đã có trả lời (thêm được hoặc không): bỏ khỏi phần đang chọn. */
  onImported: (codes: string[]) => void;
  onSeeCustomers: () => void;
}) {
  const { copy: base, locale } = useCustomerCopy();
  const copy = useCustomerMisaCopy();
  const run = useImportMisaPartners();
  // Giữ nguyên danh sách lúc mở: thêm xong thì phần chọn ở trang bị xóa.
  const [rows] = useState(picks);
  const [done, setDone] = useState(0);
  const [outcome, setOutcome] = useState<{
    results: MisaImportItem[];
    error: unknown;
  } | null>(null);
  const count = (value: number) => value.toLocaleString(locale);
  const fields = (invalid: string[]) =>
    invalid.map((field) => copy.fields[field] ?? field).join(", ");

  const submit = async () => {
    const result = await run.mutateAsync({
      codes: rows.map((row) => row.code),
      onProgress: setDone,
    });
    onImported(result.results.map((item) => item.code));
    if (
      result.error === null &&
      result.results.every((item) => !item.error && !item.invalid.length)
    ) {
      toast.success(copy.imported(count(result.results.length)), {
        description: copy.importedHelp,
      });
      onClose();
      return;
    }
    setOutcome(result);
  };

  if (outcome) {
    const failed = outcome.results.filter((item) => item.error);
    const incomplete = outcome.results.filter(
      (item) => !item.error && item.invalid.length,
    );
    const added = outcome.results.length - failed.length;
    return (
      <UiDialog
        key="result"
        open
        contentReady
        maxWidth="sm"
        title={copy.imported(count(added))}
        onClose={onClose}
        closeButton={{ label: base.close, onClick: onClose }}
        actions={
          <>
            <ActionButton
              kind="close"
              className="hn-kh-outline"
              onClick={onClose}
            >
              {base.close}
            </ActionButton>
            <ActionButton
              kind="view"
              icon={null}
              className="hn-kh-primary"
              onClick={onSeeCustomers}
            >
              {copy.seeCustomers}
            </ActionButton>
          </>
        }
      >
        <div className="hn-kh-import">
          {outcome.error !== null ? (
            <div className="hn-kh-notice is-error" role="alert">
              <strong>{copy.stopped}</strong>{" "}
              {getMutationErrorMessage(outcome.error)} {copy.stoppedHelp}
            </div>
          ) : null}
          {failed.length ? (
            <section>
              <h3 className="is-danger">
                {copy.notImported(count(failed.length))}
              </h3>
              <ul className="hn-kh-import-list">
                {failed.map((item) => (
                  <li key={item.code}>
                    <b>{item.code}</b>
                    {item.name ? ` · ${item.name}` : ""}
                    <span className="hn-kh-sub">{item.error}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {incomplete.length ? (
            <section>
              <h3>{copy.incomplete}</h3>
              <ul className="hn-kh-import-list">
                {incomplete.map((item) => (
                  <li key={item.code}>
                    <b>{item.code}</b>
                    {item.name ? ` · ${item.name}` : ""}
                    <span className="hn-kh-sub">
                      {copy.leftBlank} {fields(item.invalid)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </UiDialog>
    );
  }

  const invalid = rows.filter((row) => row.invalid.length);
  const untracked = rows.filter((row) => row.inactive).length;
  const close = () => {
    if (!run.isPending) onClose();
  };
  return (
    <UiDialog
      key="confirm"
      open
      contentReady
      maxWidth="sm"
      title={copy.importTitle(count(rows.length))}
      onClose={close}
      closeButton={{
        label: base.close,
        onClick: close,
        disabled: run.isPending,
      }}
      actions={
        <>
          <ActionButton
            kind="cancel"
            className="hn-kh-outline"
            disabled={run.isPending}
            onClick={close}
          >
            {base.cancel}
          </ActionButton>
          <ActionButton
            kind="create"
            className="hn-kh-primary"
            autoFocus
            loading={run.isPending}
            disabled={!online || run.isPending}
            onClick={() => {
              void submit();
            }}
          >
            {run.isPending
              ? copy.importing(count(done), count(rows.length))
              : copy.importAction(count(rows.length))}
          </ActionButton>
        </>
      }
    >
      <div className="hn-kh-import">
        {!online ? (
          <div className="hn-kh-notice" role="status">
            {base.offline}
          </div>
        ) : null}
        <p>{copy.importText}</p>
        {untracked ? <p>{copy.importUntracked(count(untracked))}</p> : null}
        {invalid.length ? (
          <div className="hn-kh-import-warning">
            <strong>
              <UiIcon name="triangle-warning" size="sm" />
              {copy.importInvalid(count(invalid.length))}
            </strong>
            <span>{copy.importInvalidHelp}</span>
            <ul>
              {invalid.map((row) => (
                <li key={row.code}>
                  <b>{row.code}</b> · {row.name}: {fields(row.invalid)}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </UiDialog>
  );
}

export function CustomerMisaLinkDialog({
  partner,
  customerId,
  online,
  onClose,
}: {
  partner: UnlinkedPartner;
  customerId: string;
  online: boolean;
  onClose: () => void;
}) {
  const { copy: base } = useCustomerCopy();
  const copy = useCustomerMisaCopy();
  const { api, role } = usePartnerParty();
  const link = useLinkCustomer();
  // Không cache: version cũ làm lần lưu bị 412.
  const query = useQuery({
    queryKey: ["customer-form", role, "link", customerId] as const,
    queryFn: () => api.get(customerId),
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const customer = query.data;
  const taken = new Set(partner.sources.map((source) => source.connection));
  const replaced = (customer?.misa ?? []).filter(
    (item) => taken.has(item.connection) && item.state === "LINKED",
  );
  const close = () => {
    if (!link.isPending) onClose();
  };
  const submit = () => {
    if (!customer) return;
    link.mutate(
      {
        customer,
        links: [
          ...customer.misa.filter((item) => !taken.has(item.connection)),
          ...partner.sources,
        ].map(({ connection, amis_id }) => ({ connection, amis_id })),
      },
      {
        onSuccess: () => {
          toast.success(copy.linked, {
            description: [customer.code, customer.name]
              .filter(Boolean)
              .join(" · "),
          });
          onClose();
        },
      },
    );
  };
  const contact = (row: UnlinkedPartner | NonNullable<typeof customer>) => {
    const { main, sub } = contactOf(row);
    return [main, sub].filter(Boolean).join(" · ");
  };
  const rows: Array<[string, string | null | undefined, string | null]> =
    customer
      ? [
          [base.colCode, customer.code, partner.code],
          [base.name, customer.name, partner.name],
          [base.tax, customer.tax_code, partner.tax_code],
          [base.address, customer.address, partner.address],
          [base.colContact, contact(customer), contact(partner)],
          [
            copy.group,
            customer.group?.group_name,
            partner.group?.group_name ?? null,
          ],
        ]
      : [];
  // Trùng mã thì không cần dòng mã; nhà cung cấp cũ có thể chỉ trùng tên.
  if (customer && sameCode(customer.code, partner.code)) rows.shift();
  return (
    <UiDialog
      open
      contentReady
      maxWidth="sm"
      title={copy.linkTitle(partner.code)}
      onClose={close}
      closeButton={{
        label: base.close,
        onClick: close,
        disabled: link.isPending,
      }}
      actions={
        <>
          <ActionButton
            kind="cancel"
            className="hn-kh-outline"
            disabled={link.isPending}
            onClick={close}
          >
            {base.cancel}
          </ActionButton>
          <ActionButton
            kind="confirm"
            icon={<UiIcon name="link" size="sm" />}
            className="hn-kh-primary"
            loading={link.isPending}
            disabled={!customer || !online || link.isPending}
            onClick={submit}
          >
            {copy.link}
          </ActionButton>
        </>
      }
    >
      <div className="hn-kh-import">
        {link.isError ? (
          <div className="hn-kh-notice is-error" role="alert">
            {getMutationErrorMessage(link.error)}
          </div>
        ) : null}
        <p>{copy.linkText}</p>
        {query.isError ? (
          <ApiErrorAlert
            error={query.error}
            title={copy.linkLoadError}
            onRetry={() => {
              void query.refetch();
            }}
          />
        ) : customer ? (
          <>
            {replaced.length ? (
              <div className="hn-kh-import-warning">
                <span>
                  {copy.linkReplace(
                    replaced.map((item) => item.connection).join(", "),
                  )}
                </span>
              </div>
            ) : null}
            <table className="hn-kh-compare">
              <thead>
                <tr>
                  <th>{copy.field}</th>
                  <th>{copy.onWmsColumn}</th>
                  <th>{copy.onMisaColumn}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(([label, wms, misa]) => (
                  <tr key={label}>
                    <th scope="row">{label}</th>
                    <td>{wms || "—"}</td>
                    <td>{misa || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : (
          <p role="status">{copy.linkLoading}</p>
        )}
      </div>
    </UiDialog>
  );
}
