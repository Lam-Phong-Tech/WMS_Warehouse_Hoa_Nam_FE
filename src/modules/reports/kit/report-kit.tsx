import {
  useId,
  useMemo,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import dayjs from "dayjs";
import { UiButton, UiIcon } from "@/shared/ui";
import { UiSelect, type UiSelectChoice } from "@/shared/ui/components/UiSelect";
import { UiVuexyDateRangePicker } from "@/shared/ui/forms/UiVuexyDateRangePicker";
import { UnifiedLoading } from "@/shared/ui/loading/UnifiedLoading";
import { useLoadingParticipant } from "@/shared/ui/loading/loading-context";
import { ApiErrorAlert } from "@/shared/components/feedback/ApiErrorAlert";
import { SearchInput } from "@/shared/components/data-display/SearchInput";
import { CalendarIcon, ExpandIcon } from "@/shared/ui/icons";
import { useT } from "@/shared/i18n/useT";
import { businessToday } from "@/shared/utils/date-time";
import { reportRangePresets } from "@/modules/reports/operations/report-range-presets";
import { API_DATE } from "@/modules/reports/operations/report-format";
import type { Period } from "./report-scale";
import { documentStatus, type Tone } from "./report-values";
import { periodText } from "./use-report-period";
import "./report-kit.css";

export function ReportPage({
  testId,
  children,
}: {
  testId?: string;
  children: ReactNode;
}) {
  return (
    <div className="hn-rk-page" data-testid={testId}>
      {children}
    </div>
  );
}

/** Tiêu đề trang; không có dòng mô tả bên dưới (chốt 26/12/2026). */
export function ReportHead({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <header className="hn-rk-head">
      <h1>{title}</h1>
      {children ? <div className="hn-rk-head__tools">{children}</div> : null}
    </header>
  );
}

export function PeriodPicker({
  value,
  onChange,
  named = false,
}: {
  value: Period;
  onChange: (next: Period) => void;
  /** Hiện tên kỳ nhanh ("7 ngày gần nhất") thay cho hai mốc ngày. */
  named?: boolean;
}) {
  const t = useT();
  const presets = useMemo(() => reportRangePresets(t), [t]);
  const name = named
    ? presets.find((preset) => {
        const [from, to] = preset.range();
        return (
          from.format(API_DATE) === value.from &&
          to.format(API_DATE) === value.to
        );
      })?.label
    : undefined;
  return (
    <div
      className="hn-rk-period"
      data-named={name !== undefined}
      // Bấm vào nhãn hoặc biểu tượng cũng mở lịch; bàn phím dùng hai nút ngày.
      onClick={(event) => {
        const target = event.target as HTMLElement;
        // Lịch mở trong portal nhưng sự kiện vẫn nổi lên đây theo cây React.
        if (
          event.currentTarget.contains(target) &&
          !target.closest(".hn-vuexy-date-field")
        )
          event.currentTarget
            .querySelector<HTMLElement>(".hn-vuexy-date-field")
            ?.click();
      }}
    >
      <CalendarIcon aria-hidden="true" />
      <span>{t("rpt.kit.period")}</span>
      {name ? (
        <button
          type="button"
          className="hn-rk-period__name"
          aria-haspopup="dialog"
          title={periodText(value)}
        >
          {name}
        </button>
      ) : null}
      <UiVuexyDateRangePicker
        className="hn-rk-range"
        popupClassName="hn-report-date-popup hn-vuexy-date-popup"
        aria-label={t("rpt.kit.periodAria")}
        value={[dayjs(value.from, API_DATE), dayjs(value.to, API_DATE)]}
        onChange={(next) => {
          const [from, to] = next ?? [];
          if (from && to)
            onChange({ from: from.format(API_DATE), to: to.format(API_DATE) });
        }}
        presets={presets}
        maxDate={businessToday().endOf("day")}
        showFieldPrefixes={false}
        allowClear={false}
        autoApplyOnComplete
      />
      <ExpandIcon aria-hidden="true" />
    </div>
  );
}

/**
 * Thân trang theo trạng thái tải. Lần tải đầu hiện vòng chờ chứ không hiện số
 * 0; đổi kỳ thì làm mờ số cũ tới khi số mới về.
 */
export function ReportBody({
  loading,
  busy = false,
  error,
  errorTitle,
  notice,
  onRetry,
  children,
}: {
  loading: boolean;
  busy?: boolean;
  error?: unknown;
  errorTitle?: string;
  /** Một nguồn phụ chưa tải được: vẫn hiện số, kèm câu nói rõ phần thiếu. */
  notice?: string | null;
  onRetry?: () => void;
  children: ReactNode;
}) {
  const t = useT();
  useLoadingParticipant(loading && !error);
  if (error)
    return (
      <ApiErrorAlert
        error={error}
        title={errorTitle ?? t("rpt.kit.loadFailed")}
        onRetry={onRetry}
      />
    );
  if (loading) return <UnifiedLoading minHeight={420} />;
  return (
    <div className="hn-rk-body" aria-busy={busy}>
      {notice ? (
        <div className="hn-rk-notice" role="status">
          <span>{notice}</span>
          {onRetry ? (
            <UiButton appearance="outlined" onClick={onRetry}>
              {t("rpt.kit.retry")}
            </UiButton>
          ) : null}
        </div>
      ) : null}
      {children}
    </div>
  );
}

/** Hàng thẻ tự xuống dòng; `Cell` đặt tỉ lệ và bề rộng tối thiểu. */
export function Row({
  align,
  children,
}: {
  align?: "start";
  children: ReactNode;
}) {
  return (
    <div className="hn-rk-row" data-align={align}>
      {children}
    </div>
  );
}

export function Stack({
  grow,
  basis,
  children,
}: {
  grow?: number;
  basis?: number;
  children: ReactNode;
}) {
  return (
    <div className="hn-rk-stack" style={flexStyle(grow, basis)}>
      {children}
    </div>
  );
}

const flexStyle = (grow?: number, basis?: number) =>
  ({
    ...(grow === undefined ? null : { "--rk-grow": grow }),
    ...(basis === undefined ? null : { "--rk-basis": `${basis}px` }),
  }) as CSSProperties;

export function Card({
  title,
  sub,
  tools,
  foot,
  flush = false,
  grow,
  basis,
  children,
}: {
  title: string;
  sub?: ReactNode;
  /** Chú giải hoặc nút ở góc phải tiêu đề. */
  tools?: ReactNode;
  foot?: ReactNode;
  /** Thân thẻ là bảng: không đệm, có vạch dưới tiêu đề. */
  flush?: boolean;
  grow?: number;
  basis?: number;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      className="hn-rk-card"
      data-flush={flush}
      aria-labelledby={id}
      style={flexStyle(grow, basis)}
    >
      <div className="hn-rk-card__head">
        <div className="hn-rk-card__title">
          <h2 id={id}>{title}</h2>
          {sub ? <p>{sub}</p> : null}
        </div>
        {tools ? <div className="hn-rk-card__tools">{tools}</div> : null}
      </div>
      {children}
      {foot ? <div className="hn-rk-card__foot">{foot}</div> : null}
    </section>
  );
}

export function SectionHead({
  title,
  sub,
  children,
}: {
  title: string;
  sub?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="hn-rk-section">
      <div>
        <h2>{title}</h2>
        {sub ? <p className="hn-rk-note">{sub}</p> : null}
      </div>
      {children}
    </div>
  );
}

export type Figure = {
  key: string;
  label: string;
  value: string;
  /** Đơn vị hoặc so sánh đứng cạnh số. */
  note?: ReactNode;
  tone?: Exclude<Tone, "info" | "idle"> | "link";
  icon?: string;
};

export function FigureStrip({ items }: { items: Figure[] }) {
  return (
    <dl className="hn-rk-strip">
      {items.map((item) => (
        <div key={item.key}>
          <dt>{item.label}</dt>
          <dd>
            <b data-tone={item.tone}>{item.value}</b>
            {item.note ? <small>{item.note}</small> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function FigureCards({ items }: { items: Figure[] }) {
  return (
    <div className="hn-rk-kpis">
      {items.map((item) => (
        <dl key={item.key} className="hn-rk-kpi">
          <dt>
            {item.label}
            {item.icon ? (
              <span className="hn-rk-icon">
                <UiIcon name={item.icon} />
              </span>
            ) : null}
          </dt>
          <dd>
            <b data-tone={item.tone}>{item.value}</b>
            {item.note ? <small>{item.note}</small> : null}
          </dd>
        </dl>
      ))}
    </div>
  );
}

export function Pill({
  tone = "idle",
  children,
}: {
  tone?: Tone;
  children: ReactNode;
}) {
  return (
    <span className="hn-rk-pill" data-tone={tone}>
      {children}
    </span>
  );
}

export function DocumentStatusPill({ status }: { status: string }) {
  const t = useT();
  const { label, tone } = documentStatus(status, t);
  return <Pill tone={tone}>{label}</Pill>;
}

export function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="hn-rk-dl">
      {items.map(([name, value]) => (
        <FactRow key={name} name={name} value={value} />
      ))}
    </dl>
  );
}

function FactRow({ name, value }: { name: string; value: ReactNode }) {
  return (
    <>
      <dt>{name}</dt>
      <dd>{value}</dd>
    </>
  );
}

/** Mã chính kèm dòng phụ. */
export function Code({
  children,
  sub,
}: {
  children: ReactNode;
  sub?: ReactNode;
}) {
  return (
    <>
      <span className="hn-rk-code">{children}</span>
      {sub ? <span className="hn-rk-sub">{sub}</span> : null}
    </>
  );
}

// ── Bộ lọc ───────────────────────────────────────────────────────────────

export function FilterRow({
  search,
  onSearch,
  searchLabel,
  filtered = false,
  onClear,
  children,
}: {
  search: string;
  onSearch: (value: string) => void;
  searchLabel: string;
  filtered?: boolean;
  onClear?: () => void;
  children?: ReactNode;
}) {
  const t = useT();
  return (
    <div className="hn-rk-filters" role="search">
      <div className="hn-rk-search">
        <SearchInput
          value={search}
          onChange={onSearch}
          placeholder={searchLabel}
          width="100%"
        />
      </div>
      {children}
      {filtered && onClear ? (
        <button
          type="button"
          className="hn-rk-textbtn hn-rk-clear"
          onClick={onClear}
        >
          {t("rpt.kit.clearFilters")}
        </button>
      ) : null}
    </div>
  );
}

/** Ô lọc dạng "Tên: Giá trị"; giá trị rỗng nghĩa là Tất cả. */
export function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: UiSelectChoice[];
}) {
  const t = useT();
  return (
    <div>
      <UiSelect
        fullWidth
        filterLabel={label}
        aria-label={label}
        value={value}
        onChange={onChange}
        placeholder={t("rpt.kit.all")}
        options={options}
      />
    </div>
  );
}

// ── Tab và nút chuyển ────────────────────────────────────────────────────

export type TabItem<K extends string> = {
  key: K;
  label: string;
  icon?: string;
};

export function Tabs<K extends string>({
  label,
  items,
  value,
  onChange,
}: {
  label: string;
  items: TabItem<K>[];
  value: K;
  onChange: (key: K) => void;
}) {
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const step =
      event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const index = items.findIndex((item) => item.key === value);
    const next = items[(index + step + items.length) % items.length];
    onChange(next.key);
    event.currentTarget
      .querySelector<HTMLButtonElement>(`[data-key="${next.key}"]`)
      ?.focus();
  };
  return (
    <div
      className="hn-rk-tabs"
      role="tablist"
      aria-label={label}
      onKeyDown={move}
    >
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          role="tab"
          data-key={item.key}
          aria-selected={item.key === value}
          tabIndex={item.key === value ? 0 : -1}
          onClick={() => onChange(item.key)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

export function Switch<K extends string>({
  label,
  items,
  value,
  onChange,
}: {
  label: string;
  items: TabItem<K>[];
  value: K;
  onChange: (key: K) => void;
}) {
  return (
    <div className="hn-rk-switch" role="group" aria-label={label}>
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          aria-pressed={item.key === value}
          onClick={() => onChange(item.key)}
        >
          {item.icon ? <UiIcon name={item.icon} size="sm" /> : null}
          {item.label}
        </button>
      ))}
    </div>
  );
}
