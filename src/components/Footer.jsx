import FeedbackMenu from './FeedbackMenu.jsx';
import VisitCounter from './VisitCounter.jsx';
import StudioCredit from './StudioCredit.jsx';
import { APP_VERSION } from '../lib/feedback.js';

export default function Footer() {
  return (
    <footer className="app-footer">
      <FeedbackMenu version={APP_VERSION} />
      <p className="small">
        Your budget data never leaves this device: no account, no bank login. The only outside request is one anonymous visit
        count, which carries no financial data.
      </p>
      <p className="app-version small">Coinkeep v{APP_VERSION}</p>
      <VisitCounter />
      <StudioCredit />
    </footer>
  );
}
