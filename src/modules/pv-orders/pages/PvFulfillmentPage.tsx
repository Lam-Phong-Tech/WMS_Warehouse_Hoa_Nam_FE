/**
 * PV-STO-01 — Điểm nhận hàng và cấu hình giao hàng của App PV, cùng khung với Đơn
 * hàng App PV. Phần cấu hình đang sửa giữ ở đây để đổi tab không mất.
 */
import { useRef, useState } from "react";
import { toast } from "sonner";
import { UiButton, UiTabs } from "@/shared/ui";
import { ApiErrorAlert } from "@/shared/components/feedback/ApiErrorAlert";
import {
  getMutationErrorMessage,
  normalizeError,
} from "@/shared/api/api-error";
import { useFitPageToViewport } from "@/shared/hooks/useFitPageToViewport";
import { useT } from "@/shared/i18n/useT";
import {
  usePvFulfillmentSettings,
  usePvPickupPoints,
  useSavePvFulfillmentSettings,
} from "@/modules/pv-orders/hooks/use-pv-orders";
import { PvFulfillmentSettingsPanel } from "./PvFulfillmentSettingsPanel";
import { PvPickupPointsPanel } from "./PvPickupPointsPanel";
import {
  changedFields,
  draftToPayload,
  settingsToForm,
  validateFulfillment,
  type FulfillmentDraft,
} from "./pv-fulfillment-form";
import { firstErrors, isStale, usePvOrderPermissions } from "./pv-orders-utils";
import "@/modules/inbound/pages/inbound-list.css";
import "./pv-orders-list.css";
import "./pv-fulfillment.css";

export function PvFulfillmentPage() {
  const t = useT();
  const perms = usePvOrderPermissions();
  const readOnly = !perms.canManageFulfillment;
  const points = usePvPickupPoints();
  const query = usePvFulfillmentSettings();
  const save = useSavePvFulfillmentSettings();
  const [tab, setTab] = useState("points");
  const [draft, setDraft] = useState<FulfillmentDraft>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const pageRef = useRef<HTMLDivElement>(null);
  useFitPageToViewport(pageRef);

  const base = query.data ? settingsToForm(query.data.settings) : null;
  const form = base ? { ...base, ...draft } : null;
  const dirty = base !== null && changedFields(base, draft).length > 0;

  const reset = () => {
    setDraft({});
    setErrors({});
  };
  const submit = () => {
    if (!base || !form || !query.data) return;
    const found = validateFulfillment(form, t);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      toast.error(t("pvOrders.fulfillment.checkFields"));
      return;
    }
    save.mutate(
      { version: query.data.version, settings: draftToPayload(base, draft) },
      {
        onSuccess: () => {
          reset();
          toast.success(t("pvOrders.fulfillment.settingsSaved"));
        },
        onError: (error) => {
          // Giữ phần đang sửa, tải bản mới để người dùng xem rồi lưu lại.
          if (isStale(error)) {
            toast.error(t("pvOrders.common.stale"));
            void query.refetch();
            return;
          }
          setErrors(firstErrors(normalizeError(error).errors));
          toast.error(getMutationErrorMessage(error));
        },
      },
    );
  };

  return (
    <div
      ref={pageRef}
      className="inbound-page hn-mvp-source-screen hn-inbound-list hn-pvo-list hn-pvo-points"
      data-screen="PV-STO-01"
      data-testid="pv-fulfillment-page"
    >
      <header className="hn-inbound-header">
        <div>
          <h1>{t("pvOrders.fulfillment.title")}</h1>
        </div>
      </header>
      <div className="hn-pvo-tabrow">
        <UiTabs
          aria-label={t("pvOrders.fulfillment.tabsAria")}
          value={tab}
          onChange={setTab}
          items={[
            {
              key: "points",
              label: (
                <span className="hn-pvo-tab">
                  {t("pvOrders.fulfillment.tabPoints")}
                  {points.data ? <em>{points.data.length}</em> : null}
                </span>
              ),
            },
            {
              key: "settings",
              label: (
                <span className="hn-pvo-tab">
                  {t("pvOrders.fulfillment.tabSettings")}
                  {dirty ? (
                    <i
                      role="img"
                      aria-label={t("pvOrders.fulfillment.unsaved")}
                    />
                  ) : null}
                </span>
              ),
            },
          ]}
        />
        {tab === "settings" && form && !readOnly ? (
          <div className="hn-pvo-cfg-actions">
            {dirty ? <span>{t("pvOrders.fulfillment.unsaved")}</span> : null}
            <UiButton
              appearance="outlined"
              disabled={!dirty || save.isPending}
              onClick={reset}
            >
              {t("pvOrders.fulfillment.discard")}
            </UiButton>
            <UiButton
              appearance="filled"
              className="hn-pvo-cfg-save"
              loading={save.isPending}
              disabled={!dirty || save.isPending}
              onClick={submit}
            >
              {t("pvOrders.fulfillment.saveSettings")}
            </UiButton>
          </div>
        ) : null}
      </div>
      {tab === "points" ? (
        <PvPickupPointsPanel />
      ) : form ? (
        <PvFulfillmentSettingsPanel
          form={form}
          errors={errors}
          readOnly={readOnly}
          dirty={dirty}
          onChange={(field, value) => {
            setDraft((current) => ({ ...current, [field]: value }));
            setErrors((current) =>
              Object.fromEntries(
                Object.entries(current).filter(
                  ([name]) => name.split(".")[0] !== field,
                ),
              ),
            );
          }}
        />
      ) : query.isError ? (
        <ApiErrorAlert
          error={query.error}
          title={t("pvOrders.common.loadError")}
          hideDetails
          onRetry={() => query.refetch()}
        />
      ) : (
        <div className="hn-inbound-loading" role="status">
          {t("pvOrders.fulfillment.loadingSettings")}
        </div>
      )}
    </div>
  );
}
