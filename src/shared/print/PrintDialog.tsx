/**
 * Hộp chọn mẫu in dùng chung: chọn mẫu, chọn in ra giấy hay tải file PDF, Excel, và xem trước
 * đúng phiếu sẽ ra.
 */
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  actionIcon,
  ActionButton,
  type ActionKind,
} from "@/shared/components/actions";
import { useCopy } from "@/shared/i18n/useCopy";
import {
  FormControlLabel,
  Radio,
  RadioGroup,
  UiDialog,
  UiStatusBadge,
} from "@/shared/ui";
import { PrintPreview } from "./PrintPreview";
import { PrintSheets } from "./PrintSheets";
import type { PrintSheet } from "./print-sheet";
import "./print.css";

type Output = "print" | "pdf" | "xlsx";
const OUTPUTS: Array<[Output, ActionKind]> = [
  ["print", "print"],
  ["pdf", "exportPdf"],
  ["xlsx", "exportExcel"],
];
const MIME = {
  pdf: "application/pdf",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

function download(data: ArrayBuffer, type: string, filename: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Có trình duyệt đọc file sau khi bấm, thu hồi ngay thì file tải về bị rỗng.
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export interface PrintTemplate<T extends string> {
  key: T;
  name: string;
  detail: string;
}

export function PrintDialog<T extends string>({
  title,
  templates,
  initial,
  suggested = null,
  build,
  fileStem,
  hint,
  onClose,
}: {
  title: string;
  templates: Array<PrintTemplate<T>>;
  initial: T;
  /** Mẫu hợp nhất với chứng từ, có nhãn "Phù hợp". */
  suggested?: T | null;
  /** Dựng các tờ phiếu theo mẫu; mỗi chứng từ một tờ. */
  build: (template: T) => PrintSheet[];
  /** Tên file tải về, không có đuôi. */
  fileStem: string;
  hint?: string;
  onClose: () => void;
}) {
  const copy = useCopy();
  const [template, setTemplate] = useState<T>(initial);
  const [output, setOutput] = useState<Output>("print");
  const [busy, setBusy] = useState(false);
  const [printing, setPrinting] = useState(false);
  const sheets = useMemo(() => build(template), [build, template]);
  const stem = fileStem.replace(/[\\/:*?"<>|]+/g, "-");
  const outputText: Record<Output, [name: string, detail: string]> = {
    print: [copy("In", "Print"), copy("Ra máy in", "To a printer")],
    pdf: ["PDF", copy("Tải file để gửi", "A file to send")],
    xlsx: ["Excel", copy("Tải file để sửa", "A file to edit")],
  };
  const submit = async () => {
    if (output === "print") return setPrinting(true);
    setBusy(true);
    try {
      // Thư viện tạo file chỉ tải khi cần, không làm nặng trang.
      const data =
        output === "pdf"
          ? await (await import("./print-pdf")).buildSheetsPdf(sheets)
          : await (await import("./print-excel")).buildSheetsExcel(sheets);
      const filename = `${stem}.${output}`;
      download(data, MIME[output], filename);
      toast.success(`${copy("Đã tải file", "Downloaded")} ${filename}`);
      onClose();
    } catch {
      toast.error(
        copy(
          "Chưa tạo được file. Kiểm tra mạng rồi bấm tải lại.",
          "The file could not be created. Check your connection and try again.",
        ),
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <UiDialog
      open
      contentReady
      maxWidth="lg"
      onClose={busy ? undefined : onClose}
      title={title}
      closeButton={{
        label: copy("Đóng", "Close"),
        onClick: onClose,
        disabled: busy,
      }}
      actions={
        <>
          <ActionButton
            kind="cancel"
            appearance="tonal"
            disabled={busy}
            onClick={onClose}
          />
          <ActionButton
            kind={OUTPUTS.find(([key]) => key === output)![1]}
            loading={busy || printing}
            onClick={() => void submit()}
          >
            {output === "print"
              ? copy("In", "Print")
              : output === "pdf"
                ? copy("Tải PDF", "Download PDF")
                : copy("Tải Excel", "Download Excel")}
          </ActionButton>
        </>
      }
    >
      <div className="si-printer">
        <div>
          <RadioGroup
            className="si-templates"
            aria-label={copy("Mẫu in", "Print template")}
            value={template}
            onChange={(_event, value) => setTemplate(value as T)}
          >
            {templates.map(({ key, name, detail }) => (
              <FormControlLabel
                key={key}
                value={key}
                disabled={busy}
                className="si-templates__item"
                control={<Radio size="small" />}
                disableTypography
                label={
                  <span className="si-templates__text">
                    <b>{name}</b>
                    <small>{detail}</small>
                    {key === suggested ? (
                      <UiStatusBadge
                        tone="success"
                        label={copy("Phù hợp", "Best match")}
                      />
                    ) : null}
                  </span>
                }
              />
            ))}
          </RadioGroup>
          <p className="si-printer__label" id="si-printer-output">
            {copy("Xuất ra", "Output")}
          </p>
          <RadioGroup
            className="si-outputs"
            aria-labelledby="si-printer-output"
            value={output}
            onChange={(_event, value) => setOutput(value as Output)}
          >
            {OUTPUTS.map(([key, kind]) => (
              <FormControlLabel
                key={key}
                value={key}
                disabled={busy}
                className={`si-outputs__item is-${key}`}
                control={<Radio size="small" />}
                disableTypography
                label={
                  <span className="si-outputs__text">
                    {actionIcon(kind)}
                    <b>{outputText[key][0]}</b>
                    <small>{outputText[key][1]}</small>
                  </span>
                }
              />
            ))}
          </RadioGroup>
          {hint ? <p className="si-templates__hint">{hint}</p> : null}
        </div>
        <PrintPreview
          sheets={sheets}
          filename={output === "print" ? null : `${stem}.${output}`}
          excel={output === "xlsx"}
        />
      </div>
      {printing ? (
        <PrintSheets sheets={sheets} title={stem} onDone={onClose} />
      ) : null}
    </UiDialog>
  );
}
