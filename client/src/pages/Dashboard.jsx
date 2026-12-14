import { useCallback, useEffect, useState } from 'react';
import api, { parseError } from '../api/client.js';
import MonitorCard from '../components/MonitorCard.jsx';
import MonitorForm from '../components/MonitorForm.jsx';

export default function Dashboard() {
  const [monitors, setMonitors] = useState(null);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [statusFilter, setStatusFilter] = useState('All');

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/monitors');
      setMonitors(data);
      setError('');
    } catch (err) {
      setError(parseError(err).message);
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 30000); // keep the dashboard fresh
    return () => clearInterval(t);
  }, [load]);

  async function create(payload) {
    await api.post('/monitors', payload);
    setAdding(false);
    load();
  }

  async function toggle(m) {
    try { await api.patch(`/monitors/${m._id}/toggle`); load(); } catch (err) { setError(parseError(err).message); }
  }

  async function remove(m) {
    if (!window.confirm(`Delete "${m.name}" and all its history? This cannot be undone.`)) return;
    try { await api.delete(`/monitors/${m._id}`); load(); } catch (err) { setError(parseError(err).message); }
  }

  const count = (fn) => (monitors || []).filter(fn).length;
  const down = count((m) => m.isActive && m.currentStatus === 'down');
  const up = count((m) => m.isActive && m.currentStatus === 'up');
  const paused = count((m) => !m.isActive);

  const filteredMonitors = (monitors || []).filter((m) => {
    if (statusFilter === 'All') return true;
    if (statusFilter === 'Up') return m.isActive && m.currentStatus === 'up';
    if (statusFilter === 'Down') return m.isActive && m.currentStatus === 'down';
    if (statusFilter === 'Paused') return !m.isActive;
    return true;
  });

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Monitors</h1>
          {monitors && monitors.length > 0 && (
            <p className={down ? 'summary summary-down' : 'summary'}>
              {down > 0 ? `${down} down` : 'Everything is up'} · {up} up{paused > 0 && ` · ${paused} paused`}
            </p>
          )}
        </div>
        {!adding && <button className="btn btn-primary" onClick={() => setAdding(true)}>Add monitor</button>}
      </div>

      {error && <p className="error banner">{error}</p>}
      <div className="range">
        <button
          type="button"
          className={statusFilter === 'All' ? 'chip chip-on' : 'chip'}
          aria-pressed={statusFilter === 'All'}
          onClick={() => setStatusFilter('All')}
        >All</button>
        <button
          type="button"
          className={statusFilter === 'Up' ? 'chip chip-on' : 'chip'}
          aria-pressed={statusFilter === 'Up'}
          onClick={() => setStatusFilter('Up')}
        >Up</button>
        <button
          type="button"
          className={statusFilter === 'Down' ? 'chip chip-on' : 'chip'}
          aria-pressed={statusFilter === 'Down'}
          onClick={() => setStatusFilter('Down')}
        >Down</button>
        <button
          type="button"
          className={statusFilter === 'Paused' ? 'chip chip-on' : 'chip'}
          aria-pressed={statusFilter === 'Paused'}
          onClick={() => setStatusFilter('Paused')}
        >Paused</button>
      </div>
      {adding && <MonitorForm onSubmit={create} onCancel={() => setAdding(false)} />}

      {monitors === null && !error && <p className="muted">Loading monitors…</p>}
      {monitors?.length === 0 && !adding && (
        <div className="card empty-state">
          <h2>No monitors yet</h2>
          <p className="muted">Add the URL of a website or API health endpoint and PulseWatch will check it for you on a schedule.</p>
          <button className="btn btn-primary" onClick={() => setAdding(true)}>Add your first monitor</button>
        </div>
      )}

      {monitors?.length > 0 && filteredMonitors.length === 0 && (
        <div className="card empty-state">
          <p className="muted">No monitors match this filter.</p>
        </div>
      )}
      <div className="stack">
        {monitors === null ? null : filteredMonitors.map((m) => <MonitorCard key={m._id} monitor={m} onToggle={toggle} onDelete={remove} />)}
      </div>
    </>
  );
}
