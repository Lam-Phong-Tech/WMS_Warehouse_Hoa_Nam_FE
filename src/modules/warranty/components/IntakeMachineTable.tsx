import { UiIcon } from "@/shared/ui";
import { useCopy } from "@/shared/i18n/useCopy";
import type { IntakeRow } from "./warranty-intake-rows";
import type { MachineInfoTarget } from "./IntakeMachineInfo";

/** Danh sách máy của một lần tiếp nhận nhiều máy; dòng lỗi đứng đầu. */
export function IntakeMachineTable({
  rows,
  codes,
  errors,
  showMissing,
  disabled,
  onReported,
  onRemove,
  onInfo,
}: {
  rows: IntakeRow[];
  /** Mã phiếu sẽ cấp cho từng dòng hợp lệ. */
  codes: Map<string, string>;
  errors: Map<string, string>;
  /** Đã bấm lưu: tô đỏ ô "Khách phản ánh" còn trống. */
  showMissing: boolean;
  disabled: boolean;
  onReported: (key: string, text: string) => void;
  onRemove: (key: string) => void;
  onInfo: (target: MachineInfoTarget) => void;
}) {
  const copy = useCopy();
  const errorOf = (row: IntakeRow) => errors.get(row.key) || row.saveError;
  const shown = [
    ...rows.filter((row) => errorOf(row)),
    ...rows.filter((row) => !errorOf(row)),
  ];
  return (
    <div className="hn-wi-table">
      <table
        aria-label={copy("Danh sách máy tiếp nhận", "Machines to receive")}
      >
        <thead>
          <tr>
            <th>#</th>
            <th>{copy("Mã phiếu", "Case number")}</th>
            <th>{copy("Mã máy", "Machine code")}</th>
            <th>{copy("Khách phản ánh", "Reported issue")}</th>
            <th>{copy("Kiểm tra", "Check")}</th>
            <th aria-label={copy("Bỏ dòng", "Remove")} />
          </tr>
        </thead>
        <tbody>
          {shown.map((row, index) => {
            const error = errorOf(row);
            const missing = !errors.get(row.key) && !row.reported.trim();
            const { check } = row;
            return (
              <tr key={row.key} className={error ? "is-bad" : undefined}>
                <td>{index + 1}</td>
                <td>
                  <b>{codes.get(row.key) || "–"}</b>
                </td>
                <td>
                  {check?.item ? (
                    <button
                      type="button"
                      className="hn-wi-code"
                      title={copy(
                        "Xem phiếu bán hàng và ngày xuất kho",
                        "Show the sales voucher and issue date",
                      )}
                      onClick={(event) =>
                        onInfo({ anchor: event.currentTarget, check })
                      }
                    >
                      {check.item.item_code ?? row.code}
                    </button>
                  ) : (
                    <b>{row.code || copy("Chưa có mã", "No code")}</b>
                  )}
                  <small>
                    {check?.item?.sku_name ??
                      check?.item?.sku_code ??
                      copy("Chưa xác định", "Unknown")}
                  </small>
                </td>
                <td>
                  <input
                    value={row.reported}
                    maxLength={2000}
                    disabled={disabled}
                    aria-label={`${copy("Khách phản ánh", "Reported issue")} ${row.code}`}
                    aria-invalid={(missing && showMissing) || undefined}
                    placeholder={copy("Nhập lỗi khách báo", "Reported issue")}
                    onChange={(event) =>
                      onReported(row.key, event.target.value)
                    }
                  />
                </td>
                <td
                  className={
                    error ? "is-error" : missing ? "is-missing" : "is-ok"
                  }
                >
                  {error ||
                    (missing
                      ? copy("Thiếu khách phản ánh", "Reported issue needed")
                      : copy("Hợp lệ", "Valid"))}
                </td>
                <td>
                  <button
                    type="button"
                    className="hn-wi-remove"
                    disabled={disabled}
                    aria-label={`${copy("Bỏ dòng", "Remove")} ${row.code}`}
                    title={copy("Bỏ dòng", "Remove")}
                    onClick={() => onRemove(row.key)}
                  >
                    <UiIcon name="cross-small" size="sm" />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
