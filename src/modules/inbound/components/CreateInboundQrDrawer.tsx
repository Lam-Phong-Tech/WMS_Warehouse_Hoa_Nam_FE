import { useDeferredValue, useId, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { getApiErrorMessage } from "@/shared/api/api-error";
import { useT } from "@/shared/i18n/useT";
import {
  UiAlert,
  UiIcon,
  UiAutocomplete,
  UiButton,
  UiDrawer,
  UiIconButton,
  UiSelect,
  UiTextField,
} from "@/shared/ui";
import {
  inboundQrLabelsService,
  QR_TYPES,
  type InboundQrSku,
  type InboundQrType,
} from "../services/inboundQrLabelsService";
import { InboundQrImage } from "./InboundQrImage";

const codePattern = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,99}$/u;
const skuPattern = /^[A-Za-z0-9._-]+$/u;

export function CreateInboundQrDrawer({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const t = useT();
  const formId = useId();
  const [type, setType] = useState<InboundQrType>("PRODUCT");
  const [sku, setSku] = useState<InboundQrSku>();
  const [keyword, setKeyword] = useState("");
  const [serial, setSerial] = useState("");
  const [item, setItem] = useState("");
  const [useSerial, setUseSerial] = useState(true);
  const [sequence, setSequence] = useState("");
  const deferredKeyword = useDeferredValue(keyword.trim().slice(0, 120));
  const skus = useQuery({
    queryKey: ["inbound-qr-labels", "skus", type, deferredKeyword],
    queryFn: ({ signal }) =>
      inboundQrLabelsService.skus(type, deferredKeyword, signal),
  });
  const found = skus.data ?? [];
  const options =
    sku && !found.some((option) => option.sku_id === sku.sku_id)
      ? [sku, ...found]
      : found;
  const isBox = type === "BOX";
  const skuCode = sku?.sku_code.trim().toUpperCase() ?? "";
  const serialCode = serial.trim().toUpperCase();
  const itemCode = useSerial ? serialCode : item.trim().toUpperCase();
  const sequenceCode = sequence.trim();
  const boxCode = `BOX-${skuCode}-${sequenceCode.replace(/^0+(?=\d)/u, "").padStart(4, "0")}`;
  const filled = sku && (isBox ? sequenceCode : serialCode && itemCode);
  const valid =
    skuPattern.test(skuCode) &&
    (isBox
      ? /^\d{1,8}$/u.test(sequenceCode) &&
        Number(sequenceCode) > 0 &&
        boxCode.length <= 100
      : codePattern.test(serialCode) && codePattern.test(itemCode));
  const payload = valid
    ? isBox
      ? boxCode
      : `HN1|SKU=${skuCode}|ITEM=${itemCode}|SER=${serialCode}`
    : "";
  const create = useMutation({
    mutationFn: inboundQrLabelsService.create,
    onSuccess(label) {
      toast.success(t("inboundQr.created", { code: label.item_code }));
      onCreated();
    },
  });

  function close() {
    if (!create.isPending) onClose();
  }

  return (
    <UiDrawer
      open
      className="hn-inbound-qr-drawer"
      width={800}
      onClose={close}
      title={t("inboundQr.create")}
      headerEnd={
        <UiIconButton
          aria-label={t("inboundQr.close")}
          onClick={close}
          disabled={create.isPending}
        >
          <UiIcon name="cross-small" />
        </UiIconButton>
      }
      actions={
        <>
          <UiButton
            appearance="outlined"
            onClick={close}
            disabled={create.isPending}
          >
            {t("inboundQr.close")}
          </UiButton>
          <UiButton
            type="submit"
            form={formId}
            startIcon={<UiIcon name="plus" />}
            disabled={!payload}
            loading={create.isPending}
          >
            {t("inboundQr.create")}
          </UiButton>
        </>
      }
    >
      <form
        id={formId}
        className="hn-inbound-qr-create"
        onSubmit={(event) => {
          event.preventDefault();
          if (!sku || !payload || create.isPending) return;
          create.mutate({
            type,
            sku_id: sku.sku_id,
            ...(isBox
              ? { box_sequence: sequenceCode }
              : { item_code: itemCode, serial: serialCode }),
          });
        }}
      >
        <div className="hn-inbound-qr-fields">
          <UiSelect
            fullWidth
            value={type}
            label={t("inboundQr.type")}
            options={QR_TYPES.map((value) => ({
              value,
              label: t(`inboundQr.${value}`),
            }))}
            disabled={create.isPending}
            onChange={(value) => {
              setType(value as InboundQrType);
              setSku(undefined);
              setKeyword("");
              create.reset();
            }}
          />
          <UiAutocomplete
            key={type}
            fullWidth
            label={t("inboundQr.sku")}
            placeholder={t("inboundQr.skuSearch")}
            required
            noOptionsText={t("inboundQr.skuEmpty")}
            filterMode="server"
            options={options.map((option) => ({
              value: option.sku_id,
              label: `${option.sku_code} · ${option.sku_name}`,
            }))}
            loading={skus.isFetching}
            disabled={create.isPending}
            value={sku?.sku_id ?? null}
            onInputChange={setKeyword}
            onChange={(value) =>
              setSku(options.find((option) => option.sku_id === value))
            }
          />
          {isBox ? (
            <UiTextField
              fullWidth
              required
              label={t("inboundQr.boxSequence")}
              value={sequence}
              disabled={create.isPending}
              slotProps={{ htmlInput: { inputMode: "numeric", maxLength: 8 } }}
              onChange={(event) => setSequence(event.target.value)}
            />
          ) : (
            <>
              <UiTextField
                fullWidth
                required
                label={t("inboundQr.serialInput")}
                value={serial}
                disabled={create.isPending}
                slotProps={{ htmlInput: { maxLength: 100 } }}
                onChange={(event) => setSerial(event.target.value)}
              />
              <div>
                <UiTextField
                  fullWidth
                  required
                  label={t("inboundQr.item")}
                  value={useSerial ? serial : item}
                  disabled={create.isPending}
                  slotProps={{
                    input: { readOnly: useSerial },
                    htmlInput: { maxLength: 100 },
                  }}
                  onChange={(event) => setItem(event.target.value)}
                />
                <label className="hn-inbound-qr-copy-serial">
                  <input
                    type="checkbox"
                    checked={useSerial}
                    disabled={create.isPending}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      if (!checked) setItem(serial);
                      setUseSerial(checked);
                    }}
                  />
                  {t("inboundQr.useSerial")}
                </label>
              </div>
            </>
          )}
        </div>
        {skus.isError && (
          <UiAlert tone="error">{getApiErrorMessage(skus.error)}</UiAlert>
        )}
        {create.isError && (
          <UiAlert tone="error">{getApiErrorMessage(create.error)}</UiAlert>
        )}
        <section
          className="hn-inbound-qr-live"
          aria-label={t("inboundQr.previewQr")}
        >
          <h2>{t("inboundQr.previewQr")}</h2>
          <div className="hn-inbound-qr-image">
            {payload ? (
              <InboundQrImage payload={payload} />
            ) : (
              <p>{t(filled ? "inboundQr.qrInvalid" : "inboundQr.qrEmpty")}</p>
            )}
          </div>
          {payload && <code>{payload}</code>}
        </section>
      </form>
    </UiDrawer>
  );
}
