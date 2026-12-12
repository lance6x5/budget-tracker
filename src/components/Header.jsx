import { GuillocheBand, Icon } from './ornaments.jsx';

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
              <Icon name="lock" size={18} />
              <span>Lock</span>
            </button>
          )}
        </div>
      </div>
      {showNav && (
        <nav aria-label="Main" className="nav-wrap">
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
      <GuillocheBand className="guilloche-band header-band" lines={5} waves={18} />
    </header>
  );
}
