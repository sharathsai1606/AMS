import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, Table2 } from "lucide-react";
import { Card, EmptyState } from "./index";
import { money, short } from "../../utils/format";

// Validated for colour-vision deficiency on white (blue/orange); status pairs always carry labels.
export const SERIES = ["#2563EB", "#EB6834"];
export const STATUS = { good: "#16A34A", warn: "#D97706", neutral: "#94A3B8", blue: "#2563EB" };

const axis = { tickLine: false, axisLine: false, tick: { fill: "#64748B", fontSize: 12 } };

const Legend = ({ items }) => (
  <ul className="legend">
    {items.map((i) => (
      <li key={i.label}>
        <span style={{ background: i.color }} /> {i.label}{i.value !== undefined && <strong> {i.value}</strong>}
      </li>
    ))}
  </ul>
);

/** Card with a chart and an equivalent table view. */
function ChartCard({ title, empty, head, body, legend, children }) {
  const [table, setTable] = useState(false);
  return (
    <Card
      title={title}
      actions={!empty && (
        <button type="button" className="icon-btn" onClick={() => setTable((t) => !t)} aria-label={table ? "Show chart" : "Show as table"} title={table ? "Show chart" : "Show as table"}>
          {table ? <BarChart3 size={16} /> : <Table2 size={16} />}
        </button>
      )}
    >
      {empty ? <EmptyState title="No data yet" /> : table ? (
        <div className="table-wrap">
          <table className="table compact">
            <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{body.map((row) => <tr key={row[0]}>{row.map((c, i) => <td key={i} data-label={head[i]}><div>{c}</div></td>)}</tr>)}</tbody>
          </table>
        </div>
      ) : (
        <>
          {legend && <Legend items={legend} />}
          {children}
        </>
      )}
    </Card>
  );
}

export function SeriesChart({ title, data, series, type = "bar", currency }) {
  const format = currency ? money : (v) => v;
  const empty = !data?.some((d) => series.some((s) => d[s.key]));
  const Chart = type === "line" ? LineChart : BarChart;
  return (
    <ChartCard
      title={title}
      empty={empty}
      head={["Month", ...series.map((s) => s.label)]}
      body={(data || []).map((d) => [d.label, ...series.map((s) => format(d[s.key]))])}
      legend={series.length > 1 ? series.map((s, i) => ({ label: s.label, color: SERIES[i] })) : null}
    >
      <ResponsiveContainer width="100%" height={230}>
        <Chart data={data} barGap={2} margin={{ top: 6, right: 8, left: -8, bottom: 0 }}>
          <CartesianGrid stroke="#E2E8F0" vertical={false} />
          <XAxis dataKey="label" {...axis} tickFormatter={(v) => `${v.slice(0, 3)} ${v.slice(-2)}`} />
          <YAxis {...axis} allowDecimals={false} tickFormatter={short} />
          <Tooltip formatter={(v, name) => [format(v), name]} cursor={{ fill: "#F1F5F9" }} />
          {series.map((s, i) =>
            type === "line" ? (
              <Line key={s.key} dataKey={s.key} name={s.label} stroke={SERIES[i]} strokeWidth={2} dot={{ r: 4 }} isAnimationActive={false} />
            ) : (
              <Bar key={s.key} dataKey={s.key} name={s.label} fill={SERIES[i]} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
            )
          )}
        </Chart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export function DonutChart({ title, data, colors }) {
  const total = (data || []).reduce((s, d) => s + d.value, 0);
  return (
    <ChartCard
      title={title}
      empty={!total}
      head={["Group", "Count"]}
      body={(data || []).map((d) => [d.name, d.value])}
      legend={(data || []).map((d, i) => ({ label: d.name, value: d.value, color: colors[i] }))}
    >
      <ResponsiveContainer width="100%" height={200}>
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={2} isAnimationActive={false}>
            {data?.map((d, i) => <Cell key={d.name} fill={colors[i]} />)}
          </Pie>
          <Tooltip />
        </PieChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

/** Horizontal bars for a single measure across named categories. */
export function CategoryChart({ title, data, currency }) {
  const format = currency ? money : (v) => v;
  return (
    <ChartCard title={title} empty={!data?.length} head={["Category", currency ? "Amount" : "Count"]} body={(data || []).map((d) => [d.name, format(d.value)])}>
      <ResponsiveContainer width="100%" height={Math.max(180, (data?.length || 0) * 38)}>
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: currency ? 80 : 32, left: 0, bottom: 0 }}>
          <XAxis type="number" hide allowDecimals={false} />
          <YAxis type="category" dataKey="name" width={130} {...axis} />
          <Tooltip formatter={(v) => [format(v), currency ? "Amount" : "Count"]} cursor={{ fill: "#F1F5F9" }} />
          <Bar dataKey="value" fill={SERIES[0]} radius={[0, 4, 4, 0]} barSize={16} isAnimationActive={false}>
            <LabelList dataKey="value" position="right" formatter={format} fill="#0F172A" fontSize={12} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
