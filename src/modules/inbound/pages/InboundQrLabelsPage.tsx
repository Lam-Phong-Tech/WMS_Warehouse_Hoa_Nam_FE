import { useDeferredValue, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCanAny } from "@/shared/components/permission";
import { WMS_PERMISSION_CATALOG as P } from "@/shared/constants/wms-permissions";
import {
  ResponsiveDataTable,
  type ResponsiveTableColumn,
} from "@/shared/components/data-display/ResponsiveDataTable";
import { useRowSelection } from "@/shared/hooks/useRowSelection";
import { normalizeError } from "@/shared/api/api-error";
import { useT } from "@/shared/i18n/useT";
import {
  UiAlert,
  UiIcon,
  UiButton,
  UiIconButton,
  UiPagination,
  UiSelect,
  UiStatusBadge,
  UiTextField,
} from "@/shared/ui";
import { CreateInboundQrDrawer } from "../components/CreateInboundQrDrawer";
import { PrintInboundQrDialog } from "../components/PrintInboundQrDialog";
import {
  inboundQrLabelsService,
  QR_TYPES,
  type InboundQrLabel,
  type InboundQrType,
} from "../services/inboundQrLabelsService";
import "./inbound-qr-labels.css";

const rowKey = (row: InboundQrLabel) => row.id;
const emptyRows: InboundQrLabel[] = [];
const listKey = ["inbound-qr-labels", "list"];

export default function InboundQrLabelsPage() {
  const t = useT();
  const queryClient = useQueryClient();
  const canCreate = useCanAny([P.INBOUND_CREATE, P.INBOUND_SCAN]);
  const canPrint = useCanAny([P.LABEL_PRINT]);
  const [creating, setCreating] = useState(false);
  const [preview, setPreview] = useState<InboundQrLabel[]>([]);
  const [keyword, setKeyword] = useState("");
  const [type, setType] = useState<InboundQrType | "">("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const deferredKeyword = useDeferredValue(keyword.trim());
  const list = useQuery({
    queryKey: [...listKey, deferredKeyword, type, page, pageSize],
    queryFn: ({ signal }) =>
      inboundQrLabelsService.list(
        { keyword: deferredKeyword, type, page, per_page: pageSize },
        signal,
      ),
  });
  const rows = list.data?.data ?? emptyRows;
  const loadError = list.isError ? normalizeError(list.error) : undefined;
  const serviceUnavailable = loadError?.status === 404;
  const selection = useRowSelection(rows, rowKey);
  const columns: ResponsiveTableColumn<InboundQrLabel>[] = [
    {
      key: "item",
      header: t("inboundQr.itemOrBox"),
      render: (row) => <strong>{row.item_code}</strong>,
    },
    { key: "sku", header: t("inboundQr.sku"), render: (row) => row.sku_code },
    {
      key: "serial",
      header: t("inboundQr.serial"),
      render: (row) => row.serial ?? "—",
    },
    {
      key: "type",
      header: t("inboundQr.type"),
      render: (row) => (
        <UiStatusBadge
          tone={
            row.label_type === "PRODUCT"
              ? "success"
              : row.label_type === "COMPONENT"
                ? "info"
                : "neutral"
          }
          label={t(`inboundQr.${row.label_type}`)}
        />
      ),
    },
    {
      key: "status",
      header: t("inboundQr.status"),
      render: (row) => (
        <UiStatusBadge
          tone={row.printed_at ? "success" : "neutral"}
          label={t(
            row.printed_at ? "inboundQr.printed" : "inboundQr.unprinted",
          )}
        />
      ),
    },
  ];

  function goToPage(nextPage: number) {
    selection.clear();
    setPage(nextPage);
  }

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: listKey });
  }

  return (
    <div className="hn-inbound-qr" data-screen="IN-QR-01">
      <header className="hn-inbound-qr-header">
        <h1>{t("inboundQr.title")}</h1>
        <div className="hn-inbound-qr-actions">
          {canPrint && (
            <UiButton
              appearance="outlined"
              startIcon={<UiIcon name="print" />}
              disabled={!selection.selectedCount}
              onClick={() =>
                setPreview(rows.filter((row) => selection.isSelected(row.id)))
              }
            >
              {t("inboundQr.previewPrint")}
            </UiButton>
          )}
          {canCreate && (
            <UiButton
              startIcon={<UiIcon name="plus" />}
              disabled={serviceUnavailable}
              onClick={() => setCreating(true)}
            >
              {t("inboundQr.create")}
            </UiButton>
          )}
        </div>
      </header>
      <div className="hn-inbound-qr-filters">
        <div className="hn-inbound-qr-search">
          <UiIcon name="search" />
          <UiTextField
            fullWidth
            placeholder={t("inboundQr.search")}
            value={keyword}
            slotProps={{
              htmlInput: {
                "aria-label": t("inboundQr.search"),
                maxLength: 120,
              },
            }}
            onChange={(event) => {
              setKeyword(event.target.value);
              goToPage(1);
            }}
          />
        </div>
        <UiSelect
          fullWidth
          displayEmpty
          aria-label={t("inboundQr.type")}
          value={type}
          options={[
            { value: "", label: t("inboundQr.allTypes") },
            ...QR_TYPES.map((value) => ({
              value,
              label: t(`inboundQr.${value}`),
            })),
          ]}
          onChange={(value) => {
            setType(value as InboundQrType | "");
            goToPage(1);
          }}
        />
      </div>
      {list.isError ? (
        <UiAlert tone="error">
          {serviceUnavailable
            ? t("inboundQr.serviceUnavailable")
            : loadError?.message}
        </UiAlert>
      ) : (
        <div className="hn-inbound-qr-table">
          <ResponsiveDataTable
            rows={rows}
            rowKey={rowKey}
            columns={columns}
            loading={list.isPending}
            rowSelection={canPrint ? selection : undefined}
            hideActionHeader
            actionColumnWidth={64}
            headerCellStyle={{
              backgroundColor: "var(--ops-table-header)",
              backgroundImage: "none",
              color: "var(--ops-heading)",
              fontSize: "16px",
              fontWeight: 800,
              lineHeight: "24px",
            }}
            renderRowActions={
              canPrint
                ? (row) => (
                    <UiIconButton
                      aria-label={t("inboundQr.printSingle", {
                        code: row.item_code,
                      })}
                      title={t("inboundQr.printSingle", {
                        code: row.item_code,
                      })}
                      onClick={() => setPreview([row])}
                    >
                      <UiIcon name="print" />
                    </UiIconButton>
                  )
                : undefined
            }
          />
          {list.data && (
            <UiPagination
              page={page}
              pageSize={pageSize}
              total={list.data.meta.total ?? rows.length}
              onPageChange={goToPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                goToPage(1);
              }}
            />
          )}
        </div>
      )}
      {creating && (
        <CreateInboundQrDrawer
          onClose={() => setCreating(false)}
          onCreated={() => {
            setKeyword("");
            setType("");
            goToPage(1);
            refresh();
            setCreating(false);
          }}
        />
      )}
      {preview.length > 0 && (
        <PrintInboundQrDialog
          labels={preview}
          onClose={() => setPreview([])}
          onConfirmed={() => {
            refresh();
            selection.clear();
            setPreview([]);
          }}
        />
      )}
    </div>
  );
}
