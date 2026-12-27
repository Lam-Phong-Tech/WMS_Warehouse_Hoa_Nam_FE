import { useT } from "@/shared/i18n/useT";
import { PvErrorState } from "@/modules/pv/components/PvErrorState";
import { useStoreConfig } from "@/modules/pv/hooks/use-pv-storefront";
import type { PvStoreHours } from "@/modules/pv/types/pv-storefront.types";
import { safeHttps, telHref } from "./app-catalog";
import { ChatIcon, MailIcon, PhoneIcon } from "./app-icons";

function useContactLinks() {
  const t = useT();
  const contact = useStoreConfig().data?.contact;
  const zalo = safeHttps(contact?.zalo_oa_url);
  return [
    contact?.hotline
      ? {
          key: "phone",
          href: telHref(contact.hotline),
          label: contact.hotline,
          Icon: PhoneIcon,
        }
      : null,
    zalo
      ? { key: "zalo", href: zalo, label: t("pv.app.zalo"), Icon: ChatIcon }
      : null,
    contact?.email
      ? {
          key: "email",
          href: `mailto:${contact.email}`,
          label: contact.email,
          Icon: MailIcon,
        }
      : null,
  ].filter((link) => link !== null);
}

function ContactLinks({
  links,
}: {
  links: ReturnType<typeof useContactLinks>;
}) {
  return (
    <div className="pva-contact__links">
      {links.map(({ key, href, label, Icon }) => (
        <a
          key={key}
          className="pva-button"
          href={href}
          {...(key === "zalo"
            ? { target: "_blank", rel: "noopener noreferrer" }
            : {})}
        >
          <Icon />
          {label}
        </a>
      ))}
    </div>
  );
}

/** Khối "Cần tư vấn thêm?" ở trang chi tiết; chưa cấu hình kênh nào thì ẩn. */
export function AppContact() {
  const t = useT();
  const links = useContactLinks();
  if (!links.length) return null;
  return (
    <aside className="pva-contact">
      <p>
        <ChatIcon />
        {t("pv.app.consult")}
      </p>
      <ContactLinks links={links} />
    </aside>
  );
}

const hoursText = (hours: PvStoreHours | undefined) =>
  hours?.open && hours.close ? `${hours.open} – ${hours.close}` : null;

export function AppSupport() {
  const t = useT();
  const config = useStoreConfig();
  const links = useContactLinks();
  const hours = config.data?.support_hours;
  const rows = [
    [t("pv.app.weekdays"), hoursText(hours?.weekday)],
    [t("pv.app.saturday"), hoursText(hours?.saturday)],
  ].filter((row): row is [string, string] => Boolean(row[1]));

  return (
    <div className="pva-page" data-testid="pv-app-support">
      <h1>{t("pv.app.tabSupport")}</h1>
      {config.isError ? (
        <PvErrorState error={config.error} onRetry={() => config.refetch()} />
      ) : (
        <>
          <p className="pva-note">
            {t(
              links.length || config.isPending
                ? "pv.app.supportIntro"
                : "pv.app.supportEmpty",
            )}
          </p>
          <ContactLinks links={links} />
          {rows.length ? (
            <section className="pva-block">
              <h2>{t("pv.app.hours")}</h2>
              <dl className="pva-facts">
                {rows.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              {hours?.note ? <p className="pva-note">{hours.note}</p> : null}
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
