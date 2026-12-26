import { useRef, useState } from "react";
import { Box, Stack, UiAlert, UiDialog } from "@/shared/ui";
import { ActionButton } from "@/shared/components/actions";
import {
  lookupInboundSkus,
  type InboundSkuOption,
} from "@/modules/inbound/services/inboundSkuLookupService";
import {
  downloadExcelLineTemplate,
  parseExcelLines,
} from "./inbound-lines-excel";

import "./inbound-lines-editor.css";

export interface ExcelImportedLine {
  sku: InboundSkuOption;
  qty: number;
  /** Chỉ có khi người nhập có quyền giá và ô don_gia có số. */
  price: number | null;
}

interface PreviewRow {
  row: number;
  code: string;
  qty: string;
  price: string;
  sku?: InboundSkuOption;
  error?: string;
}

export interface InboundLinesExcelImportProps {
  open: boolean;
  warehouseId: string;
  priceVisible: boolean;
  onClose: () => void;
  onImport: (lines: ExcelImportedLine[], mode: "append" | "replace") => void;
  /** Đã có dòng đã quét thì không cho "thay toàn bộ". */
  canReplace: boolean;
}

/** Nhập dòng hàng từ Excel: đọc file → tra mã → xem trước, dòng lỗi không được nhập. */
export function InboundLinesExcelImport({
  open,
  warehouseId,
  priceVisible,
  onClose,
  onImport,
  canReplace,
}: InboundLinesExcelImportProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<PreviewRow[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const readFile = async (file: File) => {
    setFileName(file.name);
    setError("");
    setRows([]);
    setBusy(true);
    try {
      const parsed = parseExcelLines(await file.arrayBuffer());
      if (parsed.length === 0)
        throw new Error("File không có dòng hàng nào dưới tiêu đề.");
      if (parsed.length > 2000)
        throw new Error("Tối đa 2.000 dòng mỗi lần nhập.");
      const skus = await lookupInboundSkus({
        codes: parsed.map((row) => row.code),
        warehouseId,
      });
      const byCode = new Map(
        skus.map((sku) => [sku.skuCode.toUpperCase(), sku]),
      );
      setRows(
        parsed.map((row) => {
          const sku = byCode.get(row.code.toUpperCase());
          let message: string | undefined;
          if (!sku)
            message = "Mã hàng không có trong danh mục (hoặc đã ngừng dùng).";
          else if (!/^\d+$/.test(row.qty) || Number(row.qty) <= 0)
            message = "Số lượng phải là số nguyên lớn hơn 0.";
          else if (
            priceVisible &&
            row.price !== "" &&
            !(Number(row.price) >= 0)
          )
            message = "Đơn giá không hợp lệ.";
          return { ...row, sku, error: message };
        }),
      );
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Không đọc được file Excel.",
      );
    } finally {
      setBusy(false);
    }
  };

  const valid = rows.filter((row) => !row.error && row.sku);
  const invalid = rows.length - valid.length;

  const submit = (mode: "append" | "replace") =>
    onImport(
      valid.map((row) => ({
        sku: row.sku as InboundSkuOption,
        qty: Number(row.qty),
        price: priceVisible && row.price !== "" ? Number(row.price) : null,
      })),
      mode,
    );

  return (
    <UiDialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      title="Nhập dòng hàng từ Excel"
      actions={
        <>
          <ActionButton kind="back" onClick={onClose}>
            Hủy
          </ActionButton>
          {canReplace ? (
            <ActionButton
              kind="import"
              appearance="tonal"
              disabled={valid.length === 0}
              onClick={() => submit("replace")}
            >
              Thay toàn bộ dòng
            </ActionButton>
          ) : null}
          <ActionButton
            kind="import"
            disabled={valid.length === 0}
            onClick={() => submit("append")}
          >
            {valid.length ? `Thêm ${valid.length} dòng` : "Thêm dòng"}
          </ActionButton>
        </>
      }
    >
      <Stack spacing={1.5}>
        <Box sx={{ typography: "body2", color: "text.secondary" }}>
          Sheet đầu tiên, dòng tiêu đề gồm <b>ma_hang</b>, <b>so_luong</b>
          {priceVisible ? (
            <>
              {" "}
              và <b>don_gia</b> (không bắt buộc — có giá thì dòng dùng “Nhập giá
              khác”, để trống thì lấy giá mặc định)
            </>
          ) : (
            " (cột đơn giá nếu có sẽ bỏ qua)"
          )}
          . Mỗi dòng Excel thành một dòng trên phiếu.
        </Box>
        <Stack
          direction="row"
          sx={{ gap: 1, alignItems: "center", flexWrap: "wrap" }}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,.xls"
            hidden
            aria-label="Chọn file Excel"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void readFile(file);
            }}
          />
          <ActionButton
            kind="upload"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
          >
            Chọn file Excel
          </ActionButton>
          <ActionButton
            kind="download"
            appearance="tonal"
            onClick={() => downloadExcelLineTemplate(priceVisible)}
          >
            Tải file mẫu
          </ActionButton>
          {fileName ? (
            <span>{busy ? `Đang đọc ${fileName}…` : fileName}</span>
          ) : null}
        </Stack>
        {error ? <UiAlert tone="error">{error}</UiAlert> : null}
        {rows.length ? (
          <UiAlert tone={invalid ? "warning" : "success"}>
            {valid.length} dòng hợp lệ
            {invalid
              ? ` · ${invalid} dòng lỗi sẽ không được nhập — sửa file rồi chọn lại`
              : ""}
            .
          </UiAlert>
        ) : null}
        {rows.length ? (
          <div className="hn-inbound-lines__scroll hn-inbound-qs__body">
            <table className="hn-inbound-lines__table">
              <thead>
                <tr>
                  <th className="num" style={{ width: 70 }}>
                    Dòng
                  </th>
                  <th>Mã hàng</th>
                  <th>Tên hàng</th>
                  <th className="num">Số lượng</th>
                  {priceVisible ? <th className="num">Đơn giá</th> : null}
                  <th>Kiểm tra</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.row}
                    className={row.error ? "is-error" : undefined}
                  >
                    <td className="num">{row.row}</td>
                    <td>
                      <b>{row.sku?.skuCode ?? row.code}</b>
                    </td>
                    <td>{row.sku?.skuName ?? ""}</td>
                    <td className="num">{row.qty}</td>
                    {priceVisible ? <td className="num">{row.price}</td> : null}
                    <td
                      className={
                        row.error ? "hn-inbound-lines__err" : undefined
                      }
                    >
                      {row.error ?? "Hợp lệ"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Stack>
    </UiDialog>
  );
}
