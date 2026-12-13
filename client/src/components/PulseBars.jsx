const SLOTS = 30;

/** The last 30 checks as a strip of bars: green = up, red = down, grey = no data yet. */
export default function PulseBars({ checks = [] }) {
  const padded = [...Array(Math.max(0, SLOTS - checks.length)).fill(null), ...checks];
  return (
    <div className="pulse" role="img" aria-label={`Last ${checks.length} checks`}>
      {padded.map((c, i) => (
        <span
          key={i}
          className={`bar ${c ? `bar-${c.status}` : 'bar-empty'}`}
          title={c ? `${c.status === 'up' ? 'Up' : 'Down'}, ${c.responseTimeMs ?? '-'} ms` : 'No data'}
        />
      ))}
    </div>
  );
}
