import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';

export default function ResponseChart({ checks }) {
  const data = [...checks].reverse().map((c) => ({
    time: new Date(c.checkedAt).getTime(),
    ms: c.status === 'up' ? c.responseTimeMs : null, // gaps show outages
  }));

  if (data.length < 2) return <p className="muted empty">The chart appears after a couple of checks.</p>;

  return (
    <div className="chart">
      <ResponsiveContainer width="100%" height={240}>
        <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
          <CartesianGrid stroke="var(--line)" vertical={false} />
          <XAxis
            dataKey="time" type="number" scale="time" domain={['dataMin', 'dataMax']}
            tickFormatter={(t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            stroke="var(--muted)" fontSize={12} tickLine={false}
          />
          <YAxis stroke="var(--muted)" fontSize={12} tickLine={false} axisLine={false} unit=" ms" width={64} />
          <Tooltip
            labelFormatter={(t) => new Date(t).toLocaleString()}
            formatter={(v) => [`${v} ms`, 'Response time']}
            contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 6 }}
          />
          <Line type="monotone" dataKey="ms" stroke="var(--accent)" strokeWidth={2} dot={false} connectNulls={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
