import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Compass } from 'lucide-react';
import { getGuideSteps, nextStep } from '../../lib/guide';
import './onboarding.css';

/** One-line "what to do next" banner for a page, based on real wallet state. */
export default function NextStepHint({ wallets }) {
  const location = useLocation();
  const step = nextStep(getGuideSteps(wallets));
  if (!step) return null;
  const onThisPage = step.page === location.pathname;
  const target = step.action?.type === 'link' ? step.action.to : step.page;
  return (
    <div className="next-hint" role="note">
      <Compass size={16} aria-hidden="true" />
      <span>
        <strong>Next step:</strong> {step.title}.{' '}
        <span className="muted">{onThisPage ? 'You can do it on this page.' : step.text}</span>
      </span>
      {!onThisPage && (
        <Link to={target} className="btn btn-ghost btn-xs">
          Go <ArrowRight size={13} />
        </Link>
      )}
    </div>
  );
}
