import { useState } from 'react';
import { parseError } from '../api/client.js';

const INTERVALS = [1, 5, 10, 30];

export default function MonitorForm({ initial, onSubmit, onCancel, submitLabel = 'Add monitor' }) {
  const [form, setForm] = useState({
    name: initial?.name ?? '',
    url: initial?.url ?? 'https://',
    intervalMinutes: initial?.intervalMinutes ?? 5,
    expectedStatus: initial?.expectedStatus ?? 200,
    timeoutSeconds: (initial?.timeoutMs ?? 10000) / 1000,
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  async function handleSubmit(e) {
    e.preventDefault();
    setErrors({});
    setFormError('');
    setSaving(true);
    try {
      await onSubmit({
        name: form.name,
        url: form.url,
        intervalMinutes: Number(form.intervalMinutes),
        expectedStatus: Number(form.expectedStatus),
        timeoutMs: Math.round(Number(form.timeoutSeconds) * 1000),
      });
    } catch (err) {
      const { message, fields } = parseError(err);
      setErrors(fields);
      setFormError(Object.keys(fields).length ? '' : message);
      setSaving(false);
    }
  }

  const field = (key, label, input) => (
    <label className="field">
      <span>{label}</span>
      {input}
      {errors[key] && <small className="error">{errors[key]}</small>}
    </label>
  );

  return (
    <form className="card form" onSubmit={handleSubmit} noValidate>
      {field('name', 'Name', <input value={form.name} onChange={set('name')} placeholder="Production API" maxLength={60} required />)}
      {field('url', 'URL to check', <input value={form.url} onChange={set('url')} placeholder="https://api.example.com/health" required />)}
      <div className="form-row">
        {field('intervalMinutes', 'Check every', (
          <select value={form.intervalMinutes} onChange={set('intervalMinutes')}>
            {INTERVALS.map((i) => <option key={i} value={i}>{i} minute{i > 1 ? 's' : ''}</option>)}
          </select>
        ))}
        {field('expectedStatus', 'Expected status', <input type="number" value={form.expectedStatus} onChange={set('expectedStatus')} min="100" max="599" />)}
        {field('timeoutMs', 'Timeout (seconds)', <input type="number" value={form.timeoutSeconds} onChange={set('timeoutSeconds')} min="1" max="30" step="1" />)}
      </div>
      {formError && <p className="error banner">{formError}</p>}
      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : submitLabel}</button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
