import { businessNow, businessToday } from "@/shared/utils/date-time";
import { Fragment, useMemo, useState } from "react";
import type { ChangeEvent, FocusEvent, KeyboardEvent, MouseEvent } from "react";
import type { Dayjs } from "dayjs";
import Box from "@mui/material/Box";
import Popover from "@mui/material/Popover";
import { CalendarIcon, NextIcon, PrevIcon } from "@/shared/ui/icons";
import {
  CONTROL,
  MOTION,
  RADIUS,
  SEMANTIC_LIGHT as S,
} from "@/shared/ui/tokens";
import { useT } from "@/shared/i18n/useT";
import { defaultDateBounds } from "@/shared/validation/date-rules";

/**
 * Base DatePicker MỘT ngày theo ngôn ngữ Vuexy — biến thể một-ô của
 * `UiVuexyDateRangePicker` (cùng ô cao 38/radius 6/viền token, cùng Popover neo
 * bằng MUI để chạy đúng trong vùng cuộn của shell).
 *
 * Vì sao cần bản riêng thay vì dùng range picker: màn báo cáo 8.4 đặt "Từ ngày"
 * và "Đến ngày" thành HAI ô độc lập nằm ở hai cột lưới khác nhau, mỗi ô có nhãn
 * riêng phía trên — range picker gộp hai ô trong một control nên không xếp được
 * vào lưới đó.
 *
 * Nhãn tháng/thứ đọc từ shared.datePicker.* — cùng bộ khoá với
 * UiVuexyDateRangePicker để hai lịch không nói hai thứ tiếng (UAT TC_UI_17:
 * lịch "Mốc đối soát" ở RPT-02 từng hiện "March 2023 · Sun Mon Tue…" giữa một
 * màn toàn tiếng Việt).
 */

const WEEKDAY_KEYS = [
  "shared.datePicker.weekdaySun",
  "shared.datePicker.weekdayMon",
  "shared.datePicker.weekdayTue",
  "shared.datePicker.weekdayWed",
  "shared.datePicker.weekdayThu",
  "shared.datePicker.weekdayFri",
  "shared.datePicker.weekdaySat",
] as const;

export interface UiVuexyDateFieldProps {
  value: Dayjs | null;
  onChange: (value: Dayjs | null) => void;
  /** Nhãn trợ năng của ô (nhãn nhìn thấy do màn hình tự đặt phía trên ô). */
  "aria-label": string;
  /** Chuỗi hiện khi chưa chọn ngày. */
  placeholder?: string;
  format?: string;
  disabled?: boolean;
  /** Giá trị `data-date-field` + `data-date-value` để E2E bắt đúng ô. */
  field?: string;
  id?: string;
  /** Chặn chọn ngày trước mốc này (dùng cho ô "Đến ngày"). */
  minDate?: Dayjs | null;
  /** Chặn chọn ngày sau mốc này (dùng cho ô "Từ ngày"). */
  maxDate?: Dayjs | null;
  /**
   * Dùng làm ô lọc (quy tắc ô lọc, docs/ui/sku-list-filter-table-style.md): tên bộ lọc
   * hiện TRONG ô (`Từ ngày:` màu --ops-muted đậm 400), ngày đã chọn màu --ops-text đậm
   * 500, cao 48px như hàng lọc. Không đặt nhãn rời bên ngoài ô.
   */
  filterLabel?: string;
  /** Thêm nút "Hôm nay" ở chân lịch. */
  showToday?: boolean;
  /**
   * Chọn cả giờ:phút:giây. Chọn ngày khác giữ nguyên giờ đang có; "Hôm nay" lấy cả giờ
   * hiện tại. Màn hình tự truyền `format` có giờ để ô hiện đủ.
   */
  withTime?: boolean;
}

/** Một ô giờ/phút/giây: gõ tối đa 2 số, rời ô thì hiện lại đủ 2 chữ số. */
function TimePart({
  label,
  value,
  max,
  onChange,
}: {
  label: string;
  value: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <Box
      component="input"
      type="text"
      inputMode="numeric"
      aria-label={label}
      value={draft ?? String(value).padStart(2, "0")}
      onFocus={(event: FocusEvent<HTMLInputElement>) => event.target.select()}
      onBlur={() => setDraft(null)}
      onChange={(event: ChangeEvent<HTMLInputElement>) => {
        const digits = event.target.value.replace(/\D/g, "").slice(0, 2);
        setDraft(digits);
        if (digits) onChange(Math.min(Number(digits), max));
      }}
      onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
        const step =
          event.key === "ArrowUp" ? 1 : event.key === "ArrowDown" ? -1 : 0;
        if (!step) return;
        event.preventDefault();
        setDraft(null);
        onChange((value + step + max + 1) % (max + 1));
      }}
      sx={{
        width: 40,
        height: 32,
        p: 0,
        border: `1px solid ${S.borderInput}`,
        borderRadius: `${RADIUS.control}px`,
        bgcolor: S.bgSurface,
        color: S.textHigh,
        font: "inherit",
        fontSize: 13,
        textAlign: "center",
        "&:focus": {
          outline: "none",
          borderColor: S.primary,
          boxShadow: S.focusRing,
        },
      }}
    />
  );
}

function buildCalendarDays(month: Dayjs) {
  const firstCell = month.startOf("month").startOf("week");
  return Array.from({ length: 42 }, (_, index) => firstCell.add(index, "day"));
}

export function UiVuexyDateField({
  value,
  onChange,
  "aria-label": ariaLabel,
  placeholder,
  format = "DD/MM/YYYY",
  disabled = false,
  field,
  id,
  minDate: minDateProp = null,
  maxDate: maxDateProp = null,
  filterLabel,
  showToday = false,
  withTime = false,
}: UiVuexyDateFieldProps) {
  const t = useT();
  // Không ô ngày nào được "vô hạn": màn không truyền mốc thì áp cửa sổ chung
  // của dự án (date-rules.ts) — chặn cả việc bấm lùi lịch về năm 0001.
  const fallbackBounds = useMemo(() => defaultDateBounds(), []);
  const minDate = minDateProp ?? fallbackBounds.minDate;
  const maxDate = maxDateProp ?? fallbackBounds.maxDate;
  const resolvedPlaceholder = placeholder ?? t("shared.datePicker.selectDate");
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const [panelMonth, setPanelMonth] = useState(() =>
    (value ?? businessToday()).startOf("month"),
  );

  const open = Boolean(anchorEl);
  const days = useMemo(() => buildCalendarDays(panelMonth), [panelMonth]);
  const selectedValue = value?.startOf("day").valueOf() ?? null;
  const todayValue = businessToday().startOf("day").valueOf();
  const minValue = minDate.startOf("day").valueOf();
  const maxValue = maxDate.startOf("day").valueOf();
  const canGoPrevMonth = panelMonth.startOf("month").isAfter(minDate, "month");
  const canGoNextMonth = panelMonth.startOf("month").isBefore(maxDate, "month");

  const openPicker = (event: MouseEvent<HTMLElement>) => {
    if (disabled) return;
    setPanelMonth((value ?? businessToday()).startOf("month"));
    setAnchorEl(event.currentTarget);
  };

  const closePicker = () => setAnchorEl(null);

  return (
    <>
      <Box
        component="button"
        type="button"
        id={id}
        disabled={disabled}
        className="hn-vuexy-date-field"
        data-date-field={field}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={openPicker}
        sx={{
          width: "100%",
          minWidth: 0,
          height: filterLabel ? 48 : CONTROL.height,
          px: filterLabel ? 1.5 : 1.25,
          display: "grid",
          gridTemplateColumns: filterLabel
            ? "auto minmax(0, 1fr) auto"
            : "minmax(0, 1fr) auto",
          alignItems: "center",
          gap: 1,
          border: `1px solid ${open ? S.primary : S.borderInput}`,
          borderRadius: `${RADIUS.control}px`,
          bgcolor: S.bgSurface,
          boxShadow: open ? S.focusRing : "none",
          color: S.textHigh,
          font: "inherit",
          textAlign: "left",
          cursor: disabled ? "not-allowed" : "pointer",
          opacity: disabled ? 0.56 : 1,
          transition: `border-color ${MOTION.duration.fast}ms ${MOTION.easing.standard}, box-shadow ${MOTION.duration.fast}ms ${MOTION.easing.standard}`,
          "&:hover": { borderColor: disabled ? S.borderInput : S.primary },
          "&:focus-visible": {
            outline: "none",
            borderColor: S.primary,
            boxShadow: S.focusRing,
          },
        }}
      >
        {filterLabel ? (
          <Box
            component="span"
            sx={{
              color: "var(--ops-muted, #627c8e)",
              fontSize: 14,
              fontWeight: 400,
              whiteSpace: "nowrap",
            }}
          >
            {filterLabel}:
          </Box>
        ) : null}
        <Box
          component="span"
          data-date-value={field}
          sx={{
            overflow: "hidden",
            color: value
              ? filterLabel
                ? "var(--ops-text, #12344b)"
                : S.textHigh
              : S.textDisabled,
            fontSize: 14,
            fontWeight: filterLabel && value ? 500 : 400,
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {value ? value.format(format) : resolvedPlaceholder}
        </Box>
        <CalendarIcon style={{ color: S.textMedium }} />
      </Box>

      <Popover
        open={open}
        anchorEl={anchorEl}
        onClose={closePicker}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        transformOrigin={{ vertical: "top", horizontal: "left" }}
        marginThreshold={12}
        slotProps={{
          paper: {
            role: "dialog",
            "aria-label": ariaLabel,
            sx: {
              width: 272,
              maxWidth: "calc(100vw - 24px)",
              mt: 0.75,
              p: 1.5,
              overflow: "hidden",
              border: `1px solid ${S.border}`,
              borderRadius: `${RADIUS.control}px`,
              bgcolor: S.bgSurface,
              boxShadow: S.shadowFloating,
            },
          },
        }}
      >
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: "minmax(0, 1fr) 34px 34px",
            alignItems: "center",
            gap: 0.25,
          }}
        >
          <Box
            sx={{
              pl: 1,
              color: S.textHigh,
              fontSize: 15,
              fontWeight: 500,
            }}
          >
            {t("shared.datePicker.monthLabel", {
              month: panelMonth.format("M YYYY"),
            })}
          </Box>
          <Box
            component="button"
            type="button"
            aria-label={t("shared.datePicker.prevMonth")}
            disabled={!canGoPrevMonth}
            onClick={() => setPanelMonth((m) => m.subtract(1, "month"))}
            sx={calendarNavButtonSx}
          >
            <PrevIcon />
          </Box>
          <Box
            component="button"
            type="button"
            aria-label={t("shared.datePicker.nextMonth")}
            disabled={!canGoNextMonth}
            onClick={() => setPanelMonth((m) => m.add(1, "month"))}
            sx={calendarNavButtonSx}
          >
            <NextIcon />
          </Box>
        </Box>

        <Box
          aria-hidden="true"
          sx={{
            mt: 1,
            display: "grid",
            gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
          }}
        >
          {WEEKDAY_KEYS.map((weekdayKey) => (
            <Box
              key={weekdayKey}
              sx={{
                height: 30,
                display: "grid",
                placeItems: "center",
                color: S.textMedium,
                fontSize: 12,
              }}
            >
              {t(weekdayKey)}
            </Box>
          ))}
        </Box>

        <Box
          role="grid"
          aria-label={t("shared.datePicker.monthLabel", {
            month: panelMonth.format("M YYYY"),
          })}
          sx={{
            display: "grid",
            gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
          }}
        >
          {days.map((day) => {
            const dayValue = day.startOf("day").valueOf();
            const selected = dayValue === selectedValue;
            const isToday = dayValue === todayValue;
            const outsideMonth = day.month() !== panelMonth.month();
            const disabledDay =
              (minValue != null && dayValue < minValue) ||
              (maxValue != null && dayValue > maxValue);

            return (
              <Box
                key={day.format("YYYY-MM-DD")}
                role="gridcell"
                sx={{ minHeight: 38, display: "grid", placeItems: "center" }}
              >
                <Box
                  component="button"
                  type="button"
                  aria-label={day.format(withTime ? "DD/MM/YYYY" : format)}
                  aria-selected={selected}
                  aria-disabled={disabledDay}
                  disabled={disabledDay}
                  onClick={() => {
                    const time = value ?? businessNow();
                    onChange(
                      withTime
                        ? day
                            .hour(time.hour())
                            .minute(time.minute())
                            .second(time.second())
                        : day.startOf("day"),
                    );
                    closePicker();
                  }}
                  sx={{
                    width: 32,
                    height: 32,
                    display: "grid",
                    placeItems: "center",
                    border: 0,
                    borderRadius: RADIUS.pill,
                    bgcolor:
                      selected || isToday ? S.primarySoft : "transparent",
                    color:
                      selected || isToday
                        ? S.infoText
                        : outsideMonth
                          ? S.textDisabled
                          : S.textHigh,
                    font: "inherit",
                    fontSize: 13,
                    fontWeight: selected || isToday ? 600 : 400,
                    cursor: disabledDay ? "not-allowed" : "pointer",
                    opacity: disabledDay ? 0.35 : 1,
                    transition: `background ${MOTION.duration.fast}ms ${MOTION.easing.standard}`,
                    "&:hover": {
                      bgcolor: S.primarySoft,
                      color: S.infoText,
                    },
                    "&:focus-visible": {
                      outline: `2px solid ${S.primary}`,
                      outlineOffset: 1,
                    },
                  }}
                >
                  {day.date()}
                </Box>
              </Box>
            );
          })}
        </Box>
        {withTime || showToday ? (
          <Box
            sx={{
              mt: 1,
              pt: 1,
              borderTop: `1px solid ${S.border}`,
              display: "grid",
              justifyItems: "center",
              gap: 1,
            }}
          >
            {withTime ? (
              <Box
                role="group"
                aria-label={t("shared.datePicker.time")}
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: 0.5,
                  color: S.textHigh,
                  fontSize: 13,
                }}
              >
                <Box component="span" sx={{ mr: 0.75, fontWeight: 600 }}>
                  {t("shared.datePicker.time")}:
                </Box>
                {(["hour", "minute", "second"] as const).map((unit, index) => (
                  <Fragment key={unit}>
                    {index ? <span aria-hidden="true">:</span> : null}
                    <TimePart
                      label={t(`shared.datePicker.${unit}`)}
                      value={(value ?? businessToday()).get(unit)}
                      max={unit === "hour" ? 23 : 59}
                      onChange={(next) =>
                        onChange((value ?? businessToday()).set(unit, next))
                      }
                    />
                  </Fragment>
                ))}
              </Box>
            ) : null}
            {showToday ? (
              <Box
                component="button"
                type="button"
                disabled={todayValue < minValue || todayValue > maxValue}
                onClick={() => {
                  onChange(withTime ? businessNow() : businessToday());
                  closePicker();
                }}
                sx={{
                  px: 1.5,
                  height: 32,
                  border: 0,
                  borderRadius: `${RADIUS.control}px`,
                  bgcolor: "transparent",
                  color: S.primary,
                  font: "inherit",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                  "&:hover": { bgcolor: S.primarySoft },
                  "&:focus-visible": {
                    outline: `2px solid ${S.primary}`,
                    outlineOffset: 1,
                  },
                  "&:disabled": { opacity: 0.35, cursor: "not-allowed" },
                }}
              >
                {t("shared.datePicker.today")}
              </Box>
            ) : null}
          </Box>
        ) : null}
      </Popover>
    </>
  );
}

const calendarNavButtonSx = {
  width: 34,
  height: 34,
  display: "grid",
  placeItems: "center",
  border: 0,
  borderRadius: RADIUS.pill,
  bgcolor: S.bgSubtle,
  color: S.textHigh,
  font: "inherit",
  fontSize: 16,
  cursor: "pointer",
  transition: `background ${MOTION.duration.fast}ms ${MOTION.easing.standard}`,
  "&:hover": { bgcolor: S.primarySoft, color: S.infoText },
  "&:focus-visible": { outline: `2px solid ${S.primary}`, outlineOffset: 1 },
  "&:disabled": { opacity: 0.35, cursor: "not-allowed" },
} as const;
