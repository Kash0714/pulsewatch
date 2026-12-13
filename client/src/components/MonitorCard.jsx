import { Link } from 'react-router-dom';
import StatusBadge from './StatusBadge.jsx';
import PulseBars from './PulseBars.jsx';
import { timeAgo } from '../utils/format.js';

export default function MonitorCard({ monitor: m, onToggle, onDelete }) {
  return (
    <article className={`card monitor monitor-${m.isActive ? m.currentStatus : 'paused'}`}>
      <div className="monitor-head">
        <div>
          <Link to={`/monitors/${m._id}`} className="monitor-name">{m.name}</Link>
          <p className="muted url">{m.url}</p>
        </div>
        <StatusBadge status={m.currentStatus} paused={!m.isActive} />
      </div>

      <PulseBars checks={m.recentChecks} />

      <div className="monitor-foot">
        <span className="muted">
          Every {m.intervalMinutes} min · checked {timeAgo(m.lastCheckedAt)}
          {m.lastResponseTimeMs != null && ` · ${m.lastResponseTimeMs} ms`}
        </span>
        <span className="actions">
          <button className="btn btn-ghost" onClick={() => onToggle(m)}>{m.isActive ? 'Pause' : 'Resume'}</button>
          <button className="btn btn-ghost btn-danger" onClick={() => onDelete(m)}>Delete</button>
        </span>
      </div>
    </article>
  );
}
