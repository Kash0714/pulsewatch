import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api, { parseError } from '../api/client.js';
import StatusBadge from '../components/StatusBadge.jsx';
import MonitorForm from '../components/MonitorForm.jsx';
import ResponseChart from '../components/ResponseChart.jsx';
import { formatDateTime, formatDuration, timeAgo } from '../utils/format.js';

const RANGES = ['24h', '7d', '30d'];

export default function MonitorDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [monitor, setMonitor] = useState(null);
  const [stats, setStats] = useState(null);
  const [checks, setChecks] = useState([]);
  const [incidents, setIncidents] = useState([]);
  const [range, setRange] = useState('24h');
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [checking, setChecking] = useState(false);

  const load = useCallback(async () => {
    try {
      const [m, s, c, i] = await Promise.all([
        api.get(`/monitors/${id}`),
        api.get(`/monitors/${id}/stats`, { params: { range } }),
        api.get(`/monitors/${id}/checks`, { params: { range, limit: 300 } }),
        api.get(`/monitors/${id}/incidents`),
      ]);
      setMonitor(m.data); setStats(s.data); setChecks(c.data); setIncidents(i.data);
      setError('');
    } catch (err) {
      if (err.response?.status === 404) return navigate('/', { replace: true });
      setError(parseError(err).message);
    }
  }, [id, range, navigate]);

  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [load]);

  async function checkNow() {
    setChecking(true);
    try { await api.post(`/monitors/${id}/check-now`); await load(); } catch (err) { setError(parseError(err).message); }
    setChecking(false);
  }

  async function save(payload) {
    await api.put(`/monitors/${id}`, payload);
    setEditing(false);
    load();
  }

  if (!monitor) return error ? <p className="error banner">{error}</p> : <p className="muted">Loading…</p>;

  return (
    <>
      <Link to="/" className="back">Back to monitors</Link>
      <div className="page-head">
        <div>
          <h1>{monitor.name}</h1>
          <p className="muted url">{monitor.url}</p>
        </div>
        <div className="head-actions">
          <StatusBadge status={monitor.currentStatus} paused={!monitor.isActive} />
          <button className="btn" onClick={checkNow} disabled={checking}>{checking ? 'Checking…' : 'Check now'}</button>
          <button className="btn btn-ghost" onClick={() => setEditing(!editing)}>{editing ? 'Close' : 'Edit'}</button>
        </div>
      </div>

      {error && <p className="error banner">{error}</p>}
      {editing && <MonitorForm initial={monitor} submitLabel="Save changes" onSubmit={save} onCancel={() => setEditing(false)} />}

      <div className="range">
        {RANGES.map((r) => (
          <button key={r} className={`chip ${r === range ? 'chip-on' : ''}`} onClick={() => setRange(r)}>{r === '24h' ? 'Last 24 hours' : r === '7d' ? 'Last 7 days' : 'Last 30 days'}</button>
        ))}
      </div>

      <section className="stats">
        <div className="stat"><b>{stats?.uptimePercent != null ? `${stats.uptimePercent}%` : 'No data'}</b><span>Uptime</span></div>
        <div className="stat"><b>{stats?.avgResponseMs != null ? `${stats.avgResponseMs} ms` : 'No data'}</b><span>Average response</span></div>
        <div className="stat"><b>{stats?.totalChecks ?? 0}</b><span>Checks</span></div>
        <div className="stat"><b>{stats?.incidents ?? 0}</b><span>Incidents</span></div>
      </section>

      <section className="card">
        <h2>Response time</h2>
        <ResponseChart checks={checks} />
      </section>

      <section className="card">
        <h2>Incidents</h2>
        {incidents.length === 0 ? <p className="muted empty">No incidents recorded. A monitor is marked down after 2 failed checks in a row.</p> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Started</th><th>Duration</th><th>Status</th><th>Reason</th></tr></thead>
            <tbody>{incidents.map((i) => (
              <tr key={i._id}>
                <td>{formatDateTime(i.startedAt)}</td>
                <td>{formatDuration(i.durationMs)}</td>
                <td>{i.resolvedAt ? 'Resolved' : <b className="error">Ongoing</b>}</td>
                <td>{i.reason || '-'}</td>
              </tr>))}</tbody>
          </table></div>
        )}
      </section>

      <section className="card">
        <h2>Recent checks</h2>
        {checks.length === 0 ? <p className="muted empty">No checks yet. The first one runs within a minute, or press Check now.</p> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Time</th><th>Result</th><th>Status code</th><th>Response</th><th>Error</th></tr></thead>
            <tbody>{checks.slice(0, 20).map((c) => (
              <tr key={c._id}>
                <td title={formatDateTime(c.checkedAt)}>{timeAgo(c.checkedAt)}</td>
                <td><span className={`dot dot-${c.status}`} />{c.status === 'up' ? 'Up' : 'Down'}</td>
                <td>{c.statusCode ?? '-'}</td>
                <td>{c.responseTimeMs != null ? `${c.responseTimeMs} ms` : '-'}</td>
                <td>{c.error || '-'}</td>
              </tr>))}</tbody>
          </table></div>
        )}
      </section>
    </>
  );
}
