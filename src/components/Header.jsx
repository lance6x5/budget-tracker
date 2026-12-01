const NAV = [
  ['/', 'Budget'],
  ['/transactions', 'Transactions'],
  ['/bills', 'Bills'],
  ['/reports', 'Reports'],
  ['/import', 'Import'],
  ['/settings', 'Settings']
];

export default function Header({ route, showNav, lockOn, onLock }) {
  return (
    <header className="app-header">
      <div className="header-row">
        <a className="brand" href="#/" aria-label="Coinkeep home">
          <img src={`${import.meta.env.BASE_URL}mark.svg`} alt="" width="36" height="36" />
          <span className="brand-text">
            <span className="brand-name">Coinkeep</span>
            <span className="brand-tagline">A private budget. No bank login.</span>
          </span>
        </a>
        <div className="header-tools">
          {lockOn && (
            <button type="button" className="btn small ghost" onClick={onLock}>
              <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16">
                <path fill="currentColor" d="M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5zm-3 8V7a3 3 0 1 1 6 0v3z" />
              </svg>
              <span>Lock</span>
            </button>
          )}
        </div>
      </div>
      {showNav && (
        <nav aria-label="Main">
          <ul className="nav">
            {NAV.map(([path, label]) => (
              <li key={path}>
                <a href={`#${path}`} aria-current={route === path ? 'page' : undefined}>
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </header>
  );
}
