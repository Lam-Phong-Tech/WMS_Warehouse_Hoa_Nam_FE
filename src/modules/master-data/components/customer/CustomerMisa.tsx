/**
 * Phần MISA AMIS của danh mục Khách hàng, Nhà cung cấp: nút đồng bộ, nhãn liên kết theo dòng, dải liên kết
 * trong form và hộp "Lấy từ MISA". Chỉ đọc từ MISA, không ghi gì sang MISA.
 */
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ActionButton } from "@/shared/components/actions";
import { getMutationErrorMessage } from "@/shared/api/api-error";
import { UiDialog, UiIcon, UiTextField } from "@/shared/ui";
import {
  useCustomerCopy,
  type CustomerCopy,
} from "@/modules/master-data/pages/customer-copy";
import {
  useCustomerMisaStatus,
  useMisaPartners,
  useSyncCustomers,
} from "@/modules/master-data/hooks/use-customers";
import type {
  CustomerMisaConnection,
  CustomerMisaLink,
  MisaPartner,
} from "@/modules/master-data/services/customer.service";
import { sameCode } from "./customer-list-shared";
import { usePartnerParty } from "./partner-party";

function useDebounced<T>(value: T, delay = 300): T {
  const [current, setCurrent] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setCurrent(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return current;
}

function lastSyncText(
  connections: CustomerMisaConnection[],
  copy: CustomerCopy,
  locale: string,
): string {
  return connections
    .map((connection) => {
      const date = connection.last_success_at
        ? new Date(connection.last_success_at)
        : null;
      const time =
        date && !Number.isNaN(date.getTime())
          ? date.toLocaleString(locale, {
              hour: "2-digit",
              minute: "2-digit",
              day: "2-digit",
              month: "2-digit",
            })
          : copy.neverSynced;
      return `${connection.key}: ${time}${connection.last_failed ? ` (${copy.lastSyncFailed})` : ""}`;
    })
    .join(" · ");
}

/** "Đồng bộ MISA"; giờ đồng bộ gần nhất nằm trong tooltip. Ẩn khi chưa cấu hình kết nối. */
export function CustomerMisaSyncButton({ online }: { online: boolean }) {
  const { copy, locale } = useCustomerCopy();
  const status = useCustomerMisaStatus();
  const sync = useSyncCustomers();
  const connections = status.data?.connections ?? [];
  if (!connections.length) return null;
  const run = () =>
    sync.mutate(undefined, {
      onSuccess: (results) => {
        for (const result of results) {
          if (result.error) {
            toast.error(`MISA ${result.connection}: ${result.error.message}`);
            continue;
          }
          toast.success(
            results.length > 1
              ? `${copy.synced} ${result.connection}`
              : copy.synced,
            {
              description: [
                `${result.linked ?? 0} ${copy.syncLinked}`,
                `${result.missing ?? 0} ${copy.syncMissing}`,
                `${result.unlinked_partners ?? 0} ${copy.syncUnlinked}`,
              ].join(", "),
            },
          );
        }
      },
      onError: (error) => toast.error(getMutationErrorMessage(error)),
    });
  return (
    <ActionButton
      kind="sync"
      className="hn-kh-sync"
      title={`${copy.lastSync}: ${lastSyncText(connections, copy, locale)}`}
      loading={sync.isPending}
      disabled={!online || sync.isPending}
      onClick={run}
    >
      {copy.sync}
    </ActionButton>
  );
}

/** Ô MISA của một dòng khách hàng. */
export function CustomerMisaState({ links }: { links: CustomerMisaLink[] }) {
  const { copy } = useCustomerCopy();
  if (!links.length)
    return <span className="hn-kh-link is-none">{copy.unlinked}</span>;
  return (
    <span className="hn-kh-links">
      {links.map((link) => (
        <span
          key={link.connection}
          className={`hn-kh-link${link.state === "MISSING" ? " is-missing" : ""}`}
          title={`${copy.misaCode}: ${link.amis_code ?? ""}${link.amis_inactive ? ` (${copy.misaInactive})` : ""}`}
        >
          <UiIcon
            name={link.state === "MISSING" ? "link-slash" : "link"}
            size="sm"
          />
          {links.length > 1 ? `${link.connection} · ` : ""}
          {link.state === "MISSING" ? copy.missing : copy.linked}
        </span>
      ))}
    </span>
  );
}

/** Dải MISA của form: một dòng cho mỗi kết nối. */
export function CustomerMisaStrip({
  connection,
  link,
  code,
  customerId,
  onTake,
  onPick,
  onUnlink,
}: {
  connection: CustomerMisaConnection;
  link: CustomerMisaLink | undefined;
  code: string;
  customerId: string | null;
  onTake: (partner: MisaPartner) => void;
  onPick: () => void;
  onUnlink: () => void;
}) {
  const { copy } = useCustomerCopy();
  const typed = useDebounced(code.trim());
  const matches = useMisaPartners(
    connection.key,
    typed,
    !link && typed !== "",
    30,
  );
  const hit = link
    ? undefined
    : matches.data?.find(
        (partner) =>
          sameCode(partner.code, code) &&
          (!partner.customer || partner.customer.id === customerId),
      );
  const title = `MISA AMIS ${connection.key}`;
  return (
    <div className="hn-kh-strip">
      <strong>{title}</strong>
      {link ? (
        <>
          <span>
            {link.state === "MISSING" ? copy.stripMissing : copy.stripLinked}{" "}
            <b>{link.amis_code}</b>
            {link.amis_name ? ` · ${link.amis_name}` : ""}
          </span>
          <ActionButton
            kind="revoke"
            className="hn-kh-outline"
            onClick={onUnlink}
          >
            {copy.unlink}
          </ActionButton>
        </>
      ) : hit ? (
        <>
          <span>
            {copy.stripHit} <b>{hit.code}</b> · {hit.name}
          </span>
          <ActionButton
            kind="confirm"
            icon={<UiIcon name="link" size="sm" />}
            className="hn-kh-outline"
            onClick={() => onTake(hit)}
          >
            {copy.linkThis}
          </ActionButton>
        </>
      ) : (
        <>
          <span>{customerId ? copy.stripPromptEdit : copy.stripPrompt}</span>
          <ActionButton
            kind="download"
            className="hn-kh-outline"
            onClick={onPick}
          >
            {customerId ? copy.chooseOnMisa : copy.pickFromMisa}
          </ActionButton>
        </>
      )}
    </div>
  );
}

/** Hộp "Lấy từ MISA": tìm trong dữ liệu đã đồng bộ. */
export function CustomerMisaPicker({
  connection,
  customerId,
  onClose,
  onPick,
}: {
  connection: CustomerMisaConnection;
  customerId: string | null;
  onClose: () => void;
  onPick: (partner: MisaPartner) => void;
}) {
  const { copy } = useCustomerCopy();
  const { otherFlag } = usePartnerParty();
  const [keyword, setKeyword] = useState("");
  const q = useDebounced(keyword.trim());
  const query = useMisaPartners(connection.key, q, true);
  const rows = query.data ?? [];
  return (
    <UiDialog
      open
      contentReady
      maxWidth="md"
      className="hn-kh-picker"
      title={copy.pickerTitle}
      onClose={onClose}
      closeButton={{ label: copy.close, onClick: onClose }}
      actions={
        <ActionButton kind="close" onClick={onClose}>
          {copy.close}
        </ActionButton>
      }
    >
      <UiTextField
        autoFocus
        fullWidth
        value={keyword}
        placeholder={copy.pickerPlaceholder}
        onChange={(event) => setKeyword(event.target.value)}
        slotProps={{
          htmlInput: { "aria-label": copy.pickerSearch, maxLength: 255 },
          input: { startAdornment: <UiIcon name="search" size="sm" /> },
        }}
      />
      <div className="hn-kh-picker-list" aria-busy={query.isFetching}>
        <table>
          <thead>
            <tr>
              <th>{copy.pickerCode}</th>
              <th>{copy.name}</th>
              <th>{copy.tax}</th>
              <th aria-label={copy.choose} />
            </tr>
          </thead>
          <tbody>
            {rows.map((partner) => {
              const other =
                partner.customer && partner.customer.id !== customerId
                  ? partner.customer
                  : null;
              return (
                <tr key={partner.amis_id} className={other ? "is-used" : ""}>
                  <td className="hn-kh-code">{partner.code}</td>
                  <td>
                    {partner.name}
                    {partner[otherFlag] ? (
                      <span className="hn-kh-tag">{copy.otherTag}</span>
                    ) : null}
                    <span className="hn-kh-sub">
                      {[
                        partner.address,
                        partner.inactive ? copy.misaInactive : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </td>
                  <td>{partner.tax_code ?? "—"}</td>
                  <td>
                    {other ? (
                      <span className="hn-kh-sub">
                        {copy.joined} {other.code || other.name}
                      </span>
                    ) : (
                      <ActionButton
                        kind="confirm"
                        className="hn-kh-outline"
                        icon={null}
                        aria-label={`${copy.choose} ${partner.code}`}
                        onClick={() => onPick(partner)}
                      >
                        {copy.choose}
                      </ActionButton>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!rows.length ? (
          <p className="hn-kh-picker-empty" role="status">
            {query.isPending
              ? copy.pickerLoading
              : query.isError
                ? getMutationErrorMessage(query.error)
                : connection.last_success_at === null
                  ? copy.pickerNeverSynced
                  : copy.pickerEmpty}
          </p>
        ) : null}
      </div>
    </UiDialog>
  );
}
