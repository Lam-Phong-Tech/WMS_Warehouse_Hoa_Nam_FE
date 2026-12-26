import type { CSSProperties, ReactNode } from "react";
import { useT } from "@/shared/i18n/useT";
import { formatQuantity } from "@/shared/utils/format-number";
import {
  axisAround,
  axisFromZero,
  labelEvery,
  type Axis,
} from "./report-scale";
import { colorStyle, signed, type ChartColor } from "./report-values";

export type ChartSeries = {
  name: string;
  color: ChartColor;
  values: number[];
  /** Nét đứt cho kỳ trước. */
  dashed?: boolean;
  /** Ghi số ở điểm cao nhất (cột) hoặc điểm cuối (đường). */
  labelled?: boolean;
};

type FrameProps = {
  axis: Axis;
  labels: string[];
  height: number;
  summary: string;
  base?: number;
  tickText?: (tick: number) => string;
  children: ReactNode;
};

function ChartFrame({
  axis,
  labels,
  height,
  summary,
  base = axis.min,
  tickText = formatQuantity,
  children,
}: FrameProps) {
  const every = labelEvery(labels.length);
  const top = (tick: number) =>
    ((axis.max - tick) / (axis.max - axis.min)) * 100;
  return (
    <figure className="hn-rk-chart" role="group" aria-label={summary}>
      <div className="hn-rk-chart__axis" style={{ height }} aria-hidden="true">
        {axis.ticks.map((tick) => (
          <span key={`w-${tick}`}>{tickText(tick)}</span>
        ))}
        {axis.ticks.map((tick) => (
          <i key={tick} style={{ top: `${top(tick)}%` }}>
            {tickText(tick)}
          </i>
        ))}
      </div>
      <div className="hn-rk-chart__main">
        <div className="hn-rk-plot" style={{ height }}>
          {axis.ticks.map((tick) => (
            <i
              key={tick}
              data-base={tick === base}
              style={{ top: `${top(tick)}%` }}
            />
          ))}
          {children}
        </div>
        <div
          className="hn-rk-labels"
          data-dense={labels.length / every > 7}
          aria-hidden="true"
        >
          {labels.map((label, index) => {
            const back = labels.length - 1 - index;
            return (
              <span
                key={`${label}-${index}`}
                data-minor={(back / every) % 2 === 1}
              >
                {back % every === 0 ? label : null}
              </span>
            );
          })}
        </div>
      </div>
    </figure>
  );
}

function Tip({
  title,
  lines,
  index,
  count,
}: {
  title: string;
  lines: { name: string; color?: ChartColor; text: string }[];
  index: number;
  count: number;
}) {
  const edge =
    index < count * 0.25 ? "start" : index >= count * 0.75 ? "end" : "middle";
  return (
    <div className="hn-rk-tip" data-edge={edge}>
      <strong>{title}</strong>
      {lines.map((line) => (
        <span key={line.name}>
          {line.color ? (
            <i className="hn-rk-swatch" style={colorStyle(line.color)} />
          ) : null}
          {line.name}
          <b>{line.text}</b>
        </span>
      ))}
    </div>
  );
}

function slotLabel(title: string, series: ChartSeries[], index: number) {
  return `${title}: ${series
    .map((item) => `${item.name} ${formatQuantity(item.values[index])}`)
    .join(", ")}`;
}

const summaryOf = (
  title: string,
  labels: string[],
  series: ChartSeries[],
): string =>
  `${title}. ${labels.map((label, index) => slotLabel(label, series, index)).join("; ")}`;

export type SeriesChartProps = {
  title: string;
  labels: string[];
  /** Tên đầy đủ của từng cột trong tooltip; mặc định dùng `labels`. */
  tipTitles?: string[];
  series: ChartSeries[];
  height?: number;
};

/** Cột đứng: cạnh nhau (mặc định) hoặc xếp chồng. */
export function ColumnChart({
  title,
  labels,
  tipTitles = labels,
  series,
  height = 190,
  stacked = false,
}: SeriesChartProps & { stacked?: boolean }) {
  const totals = labels.map((_, index) =>
    series.reduce((total, item) => total + item.values[index], 0),
  );
  const axis = axisFromZero(
    stacked ? totals : series.flatMap((item) => item.values),
  );
  const size = (value: number) =>
    value > 0 ? Math.max(1.5, (value / axis.max) * height) : 0;
  const peak = Math.max(...totals);
  return (
    <ChartFrame
      axis={axis}
      labels={labels}
      height={height}
      summary={summaryOf(title, tipTitles, series)}
    >
      <div className="hn-rk-slots">
        {labels.map((label, index) => (
          <div
            key={`${label}-${index}`}
            className="hn-rk-slot"
            role="img"
            tabIndex={0}
            aria-label={slotLabel(tipTitles[index], series, index)}
          >
            {stacked ? (
              <div className="hn-rk-pile">
                {series
                  .filter((item) => item.values[index] > 0)
                  .map((item, order, shown) => (
                    <span
                      key={item.name}
                      data-top={order === shown.length - 1}
                      style={colorStyle(item.color, {
                        height: Math.max(
                          1.5,
                          size(item.values[index]) -
                            (order < shown.length - 1 ? 2 : 0),
                        ),
                      })}
                    />
                  ))}
                {peak > 0 && index === totals.indexOf(peak) ? (
                  <span className="hn-rk-value">{formatQuantity(peak)}</span>
                ) : null}
              </div>
            ) : (
              series.map((item) => {
                const top = Math.max(...item.values);
                return (
                  <div
                    key={item.name}
                    className="hn-rk-bar"
                    style={colorStyle(item.color, {
                      height: size(item.values[index]),
                    })}
                  >
                    {item.labelled &&
                    top > 0 &&
                    index === item.values.indexOf(top) ? (
                      <span className="hn-rk-value">{formatQuantity(top)}</span>
                    ) : null}
                  </div>
                );
              })
            )}
            <Tip
              title={tipTitles[index]}
              index={index}
              count={labels.length}
              lines={series.map((item) => ({
                name: item.name,
                color: item.color,
                text: formatQuantity(item.values[index]),
              }))}
            />
          </div>
        ))}
      </div>
    </ChartFrame>
  );
}

/** Hai chuỗi đối xứng qua mốc 0: phía trên là vào, phía dưới là ra. */
export function MirrorChart({
  title,
  labels,
  tipTitles = labels,
  up,
  down,
  height = 182,
}: Omit<SeriesChartProps, "series"> & { up: ChartSeries; down: ChartSeries }) {
  const half = axisFromZero([...up.values, ...down.values], 2);
  const axis: Axis = {
    min: -half.max,
    max: half.max,
    ticks: [
      ...half.ticks
        .slice(1)
        .reverse()
        .map((tick) => -tick),
      ...half.ticks,
    ],
  };
  const series = [up, down];
  const bar = (item: ChartSeries, index: number) => {
    const value = item.values[index];
    if (value <= 0) return null;
    const top = Math.max(...item.values);
    return (
      <div
        className="hn-rk-mirror"
        data-side={item === down ? "down" : "up"}
        style={colorStyle(item.color, {
          height: Math.max(1.5, ((value / half.max) * height) / 2 - 1),
        })}
      >
        {index === item.values.indexOf(top) ? (
          <span className="hn-rk-value" data-below={item === down}>
            {formatQuantity(value)}
          </span>
        ) : null}
      </div>
    );
  };
  return (
    <ChartFrame
      axis={axis}
      labels={labels}
      height={height}
      base={0}
      tickText={(tick) => formatQuantity(Math.abs(tick))}
      summary={summaryOf(title, tipTitles, series)}
    >
      <div className="hn-rk-slots">
        {labels.map((label, index) => (
          <div
            key={`${label}-${index}`}
            className="hn-rk-slot"
            role="img"
            tabIndex={0}
            aria-label={slotLabel(tipTitles[index], series, index)}
          >
            {bar(up, index)}
            {bar(down, index)}
            <Tip
              title={tipTitles[index]}
              index={index}
              count={labels.length}
              lines={series.map((item) => ({
                name: item.name,
                color: item.color,
                text: formatQuantity(item.values[index]),
              }))}
            />
          </div>
        ))}
      </div>
    </ChartFrame>
  );
}

/** Đường theo thời gian; `area` tô nền dưới chuỗi đầu tiên không nét đứt. */
export function LineChart({
  title,
  labels,
  tipTitles = labels,
  series,
  height = 190,
  area = false,
  fromZero = true,
}: SeriesChartProps & { area?: boolean; fromZero?: boolean }) {
  const all = series.flatMap((item) => item.values);
  const axis = fromZero ? axisFromZero(all, 3) : axisAround(all);
  const count = labels.length;
  const x = (index: number) => ((index + 0.5) / count) * 100;
  const y = (value: number) =>
    ((axis.max - value) / (axis.max - axis.min)) * 100;
  return (
    <ChartFrame
      axis={axis}
      labels={labels}
      height={height}
      summary={summaryOf(title, tipTitles, series)}
    >
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {series.map((item) => {
          const points = item.values
            .map((value, index) => `${x(index)},${y(value)}`)
            .join(" ");
          return (
            <g key={item.name} style={colorStyle(item.color)}>
              {area && !item.dashed ? (
                <polygon
                  points={`${x(0)},100 ${points} ${x(count - 1)},100`}
                  fill="var(--rk-color)"
                  fillOpacity={0.1}
                />
              ) : null}
              <polyline
                points={points}
                fill="none"
                stroke="var(--rk-color)"
                strokeWidth={2}
                strokeDasharray={item.dashed ? "6 4" : undefined}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            </g>
          );
        })}
      </svg>
      <div className="hn-rk-slots">
        {labels.map((label, index) => (
          <div
            key={`${label}-${index}`}
            className="hn-rk-slot"
            role="img"
            tabIndex={0}
            aria-label={slotLabel(tipTitles[index], series, index)}
          >
            <Tip
              title={tipTitles[index]}
              index={index}
              count={count}
              lines={series.map((item) => ({
                name: item.name,
                color: item.color,
                text: formatQuantity(item.values[index]),
              }))}
            />
          </div>
        ))}
      </div>
      {series.map((item) => {
        const last = count - 1;
        const falling =
          count > 1 &&
          item.values[last] < item.values[last - 1] &&
          y(item.values[last]) < 80;
        return item.values.map((value, index) =>
          index === last || (!item.dashed && count <= 14) ? (
            <span
              key={`${item.name}-${index}`}
              className="hn-rk-dot"
              data-end={index === last}
              style={colorStyle(item.color, {
                left: `${x(index)}%`,
                top: `${y(value)}%`,
              })}
            >
              {index === last && item.labelled ? (
                <span
                  className="hn-rk-value"
                  data-below={falling}
                  data-edge={count > 12 ? "end" : undefined}
                >
                  {formatQuantity(value)}
                </span>
              ) : null}
            </span>
          ) : null,
        );
      })}
    </ChartFrame>
  );
}

export type BarItem = {
  key: string;
  label: ReactNode;
  sub?: ReactNode;
  /** Một thanh đơn. */
  value?: number;
  color?: ChartColor;
  /** Hoặc nhiều đoạn xếp nối tiếp. */
  parts?: { name: string; value: number; color: ChartColor }[];
  /** Chữ thay cho con số bên phải. */
  text?: string;
};

/** Thanh ngang xếp hạng; mỗi dòng đã có tên và số nên không cần chú giải. */
export function BarList({
  title,
  items,
  color = "s1",
  nameWidth = 110,
  spread = false,
  max,
}: {
  title: string;
  items: BarItem[];
  color?: ChartColor;
  /** Bề rộng cột tên (px). */
  nameWidth?: number;
  /** Dàn đều các dòng theo chiều cao thẻ. */
  spread?: boolean;
  max?: number;
}) {
  const t = useT();
  const totalOf = (item: BarItem) =>
    item.parts
      ? item.parts.reduce((total, part) => total + part.value, 0)
      : (item.value ?? 0);
  const top = max ?? Math.max(0, ...items.map(totalOf));
  if (items.length === 0)
    return <p className="hn-rk-none">{t("rpt.kit.noneInPeriod")}</p>;
  return (
    <ul
      className="hn-rk-hbars"
      aria-label={title}
      data-spread={spread}
      style={{ "--rk-name": `${nameWidth}px` } as CSSProperties}
    >
      {items.map((item) => {
        const parts = (
          item.parts ?? [
            { name: title, value: item.value ?? 0, color: item.color ?? color },
          ]
        ).filter((part) => part.value > 0);
        return (
          <li key={item.key} className="hn-rk-hbar">
            <span className="hn-rk-hbar__name">
              {item.label}
              {item.sub ? <small>{item.sub}</small> : null}
            </span>
            <span className="hn-rk-hbar__track" aria-hidden="true">
              {parts.map((part) => (
                <span
                  key={part.name}
                  style={colorStyle(part.color, {
                    width: `${top > 0 ? (part.value / top) * 100 : 0}%`,
                  })}
                />
              ))}
            </span>
            <b data-zero={totalOf(item) === 0}>
              {item.text ?? formatQuantity(totalOf(item))}
            </b>
            {item.parts ? (
              <Tip
                title={typeof item.label === "string" ? item.label : title}
                index={1}
                count={3}
                lines={item.parts.map((part) => ({
                  name: part.name,
                  color: part.color,
                  text: formatQuantity(part.value),
                }))}
              />
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

/** Thanh hai phía quanh mốc 0: phải là tăng/thừa, trái là giảm/thiếu. */
export function DivergingBars({
  title,
  items,
  nameWidth = 110,
}: {
  title: string;
  items: { key: string; label: ReactNode; value: number }[];
  nameWidth?: number;
}) {
  const t = useT();
  const top = Math.max(0, ...items.map((item) => Math.abs(item.value)));
  if (items.length === 0)
    return <p className="hn-rk-none">{t("rpt.kit.noneInPeriod")}</p>;
  return (
    <ul
      className="hn-rk-hbars"
      aria-label={title}
      style={{ "--rk-name": `${nameWidth}px`, gap: 9 } as CSSProperties}
    >
      {items.map((item) => (
        <li key={item.key} className="hn-rk-hbar">
          <span className="hn-rk-hbar__name">{item.label}</span>
          <span className="hn-rk-diverge" aria-hidden="true">
            {item.value !== 0 ? (
              <span
                data-side={item.value > 0 ? "plus" : "minus"}
                style={colorStyle(item.value > 0 ? "s1" : "s2", {
                  width: `${(Math.abs(item.value) / top) * 50}%`,
                })}
              />
            ) : null}
          </span>
          <b data-zero={item.value === 0}>{signed(item.value)}</b>
        </li>
      ))}
    </ul>
  );
}

export type SegmentPart = {
  key: string;
  name: string;
  value: number;
  color: ChartColor;
};

/** Một thanh chia phần, dùng cho tiến độ. */
export function SegmentBar({
  title,
  parts,
  height = 10,
}: {
  title: string;
  parts: SegmentPart[];
  height?: number;
}) {
  const shown = parts.filter((part) => part.value > 0);
  return (
    <div
      className="hn-rk-seg"
      role="img"
      style={{ height }}
      aria-label={`${title}: ${shown
        .map((part) => `${part.name} ${formatQuantity(part.value)}`)
        .join(", ")}`}
    >
      {shown.length === 0 ? (
        <span style={colorStyle("soft", { flex: 1, opacity: 0.4 })} />
      ) : (
        shown.map((part) => (
          <span
            key={part.key}
            title={`${part.name}: ${formatQuantity(part.value)}`}
            style={colorStyle(part.color, { flex: `${part.value} 1 0` })}
          />
        ))
      )}
    </div>
  );
}

/** Thanh chia phần kèm danh sách từng phần. */
export function SegmentList({
  title,
  parts,
  text = formatQuantity,
}: {
  title: string;
  parts: SegmentPart[];
  text?: (value: number) => string;
}) {
  return (
    <>
      <SegmentBar title={title} parts={parts} />
      <ul className="hn-rk-list">
        {parts.map((part) => (
          <li key={part.key}>
            <i className="hn-rk-swatch" style={colorStyle(part.color)} />
            {part.name}
            <b>{text(part.value)}</b>
          </li>
        ))}
      </ul>
    </>
  );
}

export function Meter({
  value,
  total,
  color = "s1",
  label,
}: {
  value: number;
  total: number;
  color?: ChartColor;
  label?: string;
}) {
  const share = total > 0 ? Math.min(100, (value / total) * 100) : 0;
  return (
    <div
      className="hn-rk-meter"
      role="img"
      aria-label={
        label ?? `${formatQuantity(value)} / ${formatQuantity(total)}`
      }
    >
      <span style={colorStyle(color, { width: `${share}%` })} />
    </div>
  );
}

export function ChartLegend({
  items,
}: {
  items: { name: string; color: ChartColor; line?: boolean }[];
}) {
  return (
    <ul className="hn-rk-legend">
      {items.map((item) => (
        <li key={item.name}>
          <i
            className="hn-rk-swatch"
            data-shape={item.line ? "line" : "box"}
            style={colorStyle(item.color)}
          />
          {item.name}
        </li>
      ))}
    </ul>
  );
}
