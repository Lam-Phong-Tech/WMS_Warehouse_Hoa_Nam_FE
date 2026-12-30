import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Popover, UiIcon } from "@/shared/ui";
import { useHasPermission } from "@/shared/components/permission";
import { ROUTES } from "@/shared/constants/routes";
import { useCopy } from "@/shared/i18n/useCopy";
import { useT } from "@/shared/i18n/useT";
import { formatDate, formatDateTime } from "@/shared/utils/format-date";
import type { IntakeCheck } from "@/modules/warranty/services/warranty-intake.service";

/** Máy đang xem và chỗ vừa bấm. */
export interface MachineInfoTarget {
  anchor: HTMLElement;
  check: IntakeCheck;
}

/** Hộp nhỏ cạnh máy: thuộc phiếu bán hàng nào, xuất kho ngày nào, cho ai. */
export function IntakeMachineInfo({
  target,
  onClose,
}: {
  target: MachineInfoTarget | null;
  onClose: () => void;
}) {
  const t = useT();
  const copy = useCopy();
  const can = useHasPermission();
  const { item, issue } = target?.check ?? {};
  // Mở ở thẻ mới để không mất form đang nhập.
  const link = (to: string, text: string, allowed: boolean) =>
    allowed ? (
      <Link to={to} target="_blank" rel="noopener">
        {text}
      </Link>
    ) : (
      <b>{text}</b>
    );
  const joined = (...parts: (string | null | undefined)[]) =>
    parts.filter(Boolean).join(" · ");
  const rows: [string, ReactNode][] = issue
    ? [
        [
          copy("Phiếu bán hàng", "Sales voucher"),
          issue.sales ? (
            <>
              {link(
                `${ROUTES.SALES_INVOICES}?id=${issue.sales.id}`,
                issue.sales.no,
                can("sales_invoice.view"),
              )}
              {issue.sales.date
                ? ` · ${copy("lập ngày", "created on")} ${formatDate(issue.sales.date)}`
                : null}
            </>
          ) : (
            copy("Không có, kho xuất trực tiếp", "None, issued directly")
          ),
        ],
        [
          copy("Ngày xuất kho", "Issued at"),
          <b key="date">{formatDateTime(issue.issued_at)}</b>,
        ],
        [
          copy("Phiếu xuất kho", "Issue slip"),
          link(
            `${ROUTES.OUTBOUND}?screen=OUT-02&id=${issue.document_id}`,
            issue.document_no,
            can("outbound.view"),
          ),
        ],
        [
          copy("Kho xuất", "Warehouse"),
          joined(issue.warehouse_code, issue.warehouse_name),
        ],
        ...(issue.customer
          ? ([
              [
                copy("Khách mua", "Buyer"),
                joined(issue.customer.code, issue.customer.name),
              ],
            ] as [string, ReactNode][])
          : []),
      ]
    : [];
  const title = `${copy("Máy", "Machine")} ${item?.item_code ?? target?.check.code ?? ""}`;

  return (
    <Popover
      open={Boolean(target)}
      anchorEl={target?.anchor}
      onClose={onClose}
      anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
      slotProps={{
        paper: {
          className: "hn-wi-info",
          role: "dialog",
          "aria-label": title,
        },
      }}
    >
      <h4>
        {title}
        <button
          type="button"
          aria-label={t("common.close")}
          title={t("common.close")}
          onClick={onClose}
        >
          <UiIcon name="cross-small" />
        </button>
      </h4>
      {issue ? (
        <dl>
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p>
          {copy(
            "Hệ thống chưa có phiếu xuất kho nào ghi máy này.",
            "No issue slip in the system lists this machine.",
          )}
        </p>
      )}
    </Popover>
  );
}
