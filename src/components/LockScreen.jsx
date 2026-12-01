import { useId, useRef, useState } from 'react';
import ConfirmDialog from './ConfirmDialog.jsx';
import { readBackup } from '../lib/backup.js';
import { readFileText } from '../lib/ui.js';

/** Shown when the saved data is encrypted with the passcode lock. */
export default function LockScreen({ onUnlock, onReset, onRestore }) {
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [forgot, setForgot] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const passId = useId();
  const fileRef = useRef(null);

  async function submit(e) {
    e.preventDefault();
    if (!pass || busy) return;
    setBusy(true);
    setError('');
    try {
      await onUnlock(pass);
    } catch (err) {
      setError(err?.message === 'wrong-passcode' ? 'That passcode did not unlock your data. Check it and try again.' : err?.message || 'Could not unlock.');
      setBusy(false);
    }
  }

  async function pickBackup(file) {
    if (!file) return;
    try {
      const s = readBackup(await readFileText(file));
      setConfirm({
        title: 'Restore this backup?',
        message: 'This replaces the locked data on this device with the backup. The passcode lock will be turned off; you can turn it on again in Settings.',
        confirmLabel: 'Replace and restore',
        danger: true,
        onConfirm: () => onRestore(s)
      });
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="card lock-card" aria-labelledby="lock-title">
      <h1 id="lock-title">Coinkeep is locked</h1>
      <p className="muted">Your budget on this device is encrypted. Enter your passcode to open it.</p>
      <form onSubmit={submit} className="stack">
        <label htmlFor={passId}>Passcode</label>
        <input
          id={passId}
          type="password"
          autoComplete="current-password"
          value={pass}
          onChange={(e) => setPass(e.target.value)}
          autoFocus
          aria-describedby={error ? `${passId}-err` : undefined}
          aria-invalid={error ? 'true' : undefined}
        />
        {error && (
          <p id={`${passId}-err`} className="field-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn primary" disabled={busy || !pass}>
          {busy ? 'Unlocking…' : 'Unlock'}
        </button>
      </form>
      <button type="button" className="link-btn" aria-expanded={forgot} onClick={() => setForgot((f) => !f)}>
        Forgot your passcode?
      </button>
      {forgot && (
        <div className="forgot">
          <p>
            <strong>Your passcode can't be reset or recovered.</strong> It is never stored anywhere, so nobody (including us) can
            decrypt this data without it. Your options:
          </p>
          <ul>
            <li>Restore an unencrypted JSON backup you exported earlier (this replaces the locked data), or</li>
            <li>Erase everything on this device and start again.</li>
          </ul>
          <div className="actions wrap">
            <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
              Restore a backup…
            </button>
            <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => pickBackup(e.target.files?.[0])} />
            <button
              type="button"
              className="btn danger"
              onClick={() =>
                setConfirm({
                  title: 'Erase all Coinkeep data?',
                  message: 'This permanently deletes the encrypted budget on this device. It cannot be undone.',
                  confirmLabel: 'Erase everything',
                  danger: true,
                  requireText: 'ERASE',
                  onConfirm: onReset
                })
              }
            >
              Erase and start over
            </button>
          </div>
        </div>
      )}
      {confirm && <ConfirmDialog {...confirm} onClose={() => setConfirm(null)} />}
    </section>
  );
}
