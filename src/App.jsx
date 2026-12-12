import { useCallback, useEffect, useRef, useState } from 'react';
import { useHashRoute } from './hooks.js';
import { loadRecord, saveRecord, clearAll, requestPersistence } from './lib/db.js';
import { cleanState, freshState } from './lib/backup.js';
import { activeBudget, updateActive, touchRecent } from './lib/budget.js';
import { isEncrypted, unlock, createLock, encryptJSON } from './lib/vault.js';
import { monthOf, today } from './lib/dates.js';
import Header from './components/Header.jsx';
import Footer from './components/Footer.jsx';
import BudgetPage from './components/BudgetPage.jsx';
import TransactionsPage from './components/TransactionsPage.jsx';
import ImportPage from './components/ImportPage.jsx';
import BillsPage from './components/BillsPage.jsx';
import ReportsPage from './components/ReportsPage.jsx';
import SettingsPage from './components/SettingsPage.jsx';
import LockScreen from './components/LockScreen.jsx';
import TransactionDialog from './components/TransactionDialog.jsx';
import { Icon } from './components/ornaments.jsx';

const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'];

export default function App() {
  const route = useHashRoute();
  const [phase, setPhase] = useState('loading'); // loading | locked | ready | error
  const [state, setState] = useState(null);
  const [lockedRecord, setLockedRecord] = useState(null);
  const [lockOn, setLockOn] = useState(false);
  const lockRef = useRef(null); // { key, header } while unlocked with the passcode lock on (memory only)
  const [month, setMonth] = useState(() => monthOf(today()));
  const [txDialog, setTxDialog] = useState(null); // null | { tx?: object }
  const [toast, setToast] = useState(null); // null | { msg, action?: { label, run }, key }
  const [saveError, setSaveError] = useState('');
  const toastTimer = useRef(null);
  const saveChain = useRef(Promise.resolve());
  const loadedRef = useRef(false);

  /** Show a short message. Pass an action (such as Undo) to offer a way back for a few seconds. */
  const notify = useCallback((msg, action) => {
    setToast({ msg, action, key: Date.now() });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), action ? 8000 : 4000);
  }, []);

  const runToastAction = () => {
    const action = toast?.action;
    clearTimeout(toastTimer.current);
    setToast(null);
    action?.run();
  };

  // ---- load ----
  useEffect(() => {
    let alive = true;
    loadRecord().then((rec) => {
      if (!alive) return;
      if (isEncrypted(rec)) {
        setLockedRecord(rec);
        setLockOn(true);
        setPhase('locked');
        return;
      }
      setState(cleanState(rec) || freshState());
      setPhase('ready');
      requestPersistence();
    });
    return () => {
      alive = false;
    };
  }, []);

  // ---- save (serialised so writes never land out of order) ----
  const persist = useCallback((s) => {
    const job = saveChain.current.then(async () => {
      try {
        const lock = lockRef.current;
        const record = lock ? await encryptJSON(s, lock.key, lock.header) : s;
        await saveRecord(record);
        if (lock) setLockedRecord(record);
        setSaveError('');
      } catch (e) {
        setSaveError(e?.message || 'Could not save.');
      }
    });
    saveChain.current = job;
    return job;
  }, []);

  useEffect(() => {
    if (phase !== 'ready' || !state) return undefined;
    if (!loadedRef.current) {
      loadedRef.current = true;
      return undefined;
    }
    const t = setTimeout(() => persist(state), 250);
    return () => clearTimeout(t);
  }, [state, phase, persist]);

  const latest = useRef(state);
  latest.current = state;

  // ---- passcode lock ----
  const lockNow = useCallback(async () => {
    if (!lockRef.current || !latest.current) return;
    await persist(latest.current);
    lockRef.current = null;
    loadedRef.current = false;
    setState(null);
    setTxDialog(null);
    setPhase('locked');
  }, [persist]);

  const doUnlock = useCallback(async (passcode) => {
    const { value, key, header } = await unlock(lockedRecord, passcode);
    lockRef.current = { key, header };
    loadedRef.current = false;
    setState(cleanState(value) || freshState());
    setPhase('ready');
  }, [lockedRecord]);

  const enableLock = useCallback(
    async (passcode) => {
      lockRef.current = await createLock(passcode);
      setLockOn(true);
      await persist(latest.current);
    },
    [persist]
  );

  const disableLock = useCallback(async () => {
    lockRef.current = null;
    setLockOn(false);
    setLockedRecord(null);
    await persist(latest.current);
  }, [persist]);

  // Auto-lock after a period without activity.
  const minutes = state?.settings?.autoLockMinutes ?? 10;
  useEffect(() => {
    if (!lockOn || phase !== 'ready' || !minutes) return undefined;
    let last = Date.now();
    const bump = () => {
      last = Date.now();
    };
    for (const e of ACTIVITY_EVENTS) window.addEventListener(e, bump, { passive: true });
    const timer = setInterval(() => {
      if (Date.now() - last > minutes * 60000) lockNow();
    }, 10000);
    return () => {
      for (const e of ACTIVITY_EVENTS) window.removeEventListener(e, bump);
      clearInterval(timer);
    };
  }, [lockOn, phase, minutes, lockNow]);

  // ---- data helpers passed to pages ----
  const updateBudget = useCallback((fn) => setState((s) => updateActive(s, fn)), []);

  const saveTransaction = useCallback(
    (tx) => {
      updateBudget((b) => {
        const exists = b.transactions.some((t) => t.id === tx.id);
        return {
          ...b,
          transactions: exists ? b.transactions.map((t) => (t.id === tx.id ? tx : t)) : [...b.transactions, tx],
          recent: touchRecent(b.recent, tx.categoryId)
        };
      });
    },
    [updateBudget]
  );

  const deleteTransaction = useCallback(
    (id) => updateBudget((b) => ({ ...b, transactions: b.transactions.filter((t) => t.id !== id) })),
    [updateBudget]
  );

  const resetAll = useCallback(async () => {
    await saveChain.current;
    await clearAll();
    lockRef.current = null;
    setLockOn(false);
    setLockedRecord(null);
    loadedRef.current = false;
    setState(freshState());
    setPhase('ready');
    notify('All Coinkeep data was deleted from this browser.');
    location.hash = '#/';
  }, [notify]);

  /** Replace everything with an imported state (used by backup import, also from the lock screen). */
  const replaceState = useCallback(
    async (next, { dropLock = false } = {}) => {
      if (dropLock) {
        lockRef.current = null;
        setLockOn(false);
        setLockedRecord(null);
      }
      loadedRef.current = true;
      setState(next);
      setPhase('ready');
      await persist(next);
    },
    [persist]
  );

  const budget = state ? activeBudget(state) : null;
  const openTx = useCallback((tx) => setTxDialog({ tx }), []);

  let page = null;
  if (phase === 'ready' && budget) {
    const common = { state, budget, updateBudget, setState, notify, month, setMonth, openTx, query: route.query };
    switch (route.path) {
      case '/transactions':
        page = <TransactionsPage {...common} deleteTransaction={deleteTransaction} saveTransaction={saveTransaction} />;
        break;
      case '/import':
        page = <ImportPage {...common} />;
        break;
      case '/bills':
        page = <BillsPage {...common} />;
        break;
      case '/reports':
        page = <ReportsPage {...common} />;
        break;
      case '/settings':
        page = (
          <SettingsPage
            {...common}
            lockOn={lockOn}
            enableLock={enableLock}
            disableLock={disableLock}
            lockNow={lockNow}
            resetAll={resetAll}
            replaceState={replaceState}
          />
        );
        break;
      default:
        page = <BudgetPage {...common} />;
    }
  }

  return (
    <div className="app">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Header route={route.path} showNav={phase === 'ready'} lockOn={lockOn && phase === 'ready'} onLock={lockNow} />
      <main id="main" tabIndex={-1}>
        {phase === 'loading' && <p className="loading">Opening your budget…</p>}
        {phase === 'locked' && <LockScreen onUnlock={doUnlock} onReset={resetAll} onRestore={(s) => replaceState(s, { dropLock: true })} />}
        {saveError && (
          <p className="banner error" role="alert">
            {saveError}
          </p>
        )}
        {page}
      </main>
      {phase === 'ready' && budget && (
        <button type="button" className="fab" onClick={() => setTxDialog({})} aria-label="Add a transaction">
          <Icon name="plus" size={22} /> Add
        </button>
      )}
      {txDialog && budget && (
        <TransactionDialog
          budget={budget}
          tx={txDialog.tx}
          onSave={(tx, again) => {
            saveTransaction(tx);
            notify(txDialog.tx ? 'Transaction updated.' : 'Transaction added.');
            if (!again) setTxDialog(null);
          }}
          onDelete={
            txDialog.tx
              ? () => {
                  const removed = txDialog.tx;
                  deleteTransaction(removed.id);
                  setTxDialog(null);
                  notify('Transaction deleted.', { label: 'Undo', run: () => saveTransaction(removed) });
                }
              : undefined
          }
          onClose={() => setTxDialog(null)}
        />
      )}
      <div className={`toast${toast ? ' show' : ''}`} role="status" aria-live="polite">
        {toast && (
          <>
            <span key={toast.key} className="toast-msg">
              {toast.msg}
            </span>
            {toast.action && (
              <button type="button" className="toast-action" onClick={runToastAction}>
                <Icon name="undo" size={18} />
                {toast.action.label}
              </button>
            )}
          </>
        )}
      </div>
      <Footer />
    </div>
  );
}
