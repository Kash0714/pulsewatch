const LABELS = { up: 'Up', down: 'Down', unknown: 'Waiting for first check', paused: 'Paused' };

export default function StatusBadge({ status, paused }) {
  const key = paused ? 'paused' : status;
  return <span className={`badge badge-${key}`}>{LABELS[key] || status}</span>;
}
