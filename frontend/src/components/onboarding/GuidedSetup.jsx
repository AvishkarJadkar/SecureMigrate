import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Loader2, X } from 'lucide-react';
import useWalletActions, { errorMessage } from '../../hooks/useWalletActions';
import { GUIDE_DISMISSED_KEY, getGuideSteps, readFlag, writeFlag } from '../../lib/guide';
import './onboarding.css';

/**
 * Step-by-step setup card for the dashboard. Every step is detected from real
 * wallet/chain state and most can be completed with one click right here.
 */
export default function GuidedSetup({ wallets, transactions, onChanged }) {
  const { creating, funding, createWallet, fundWallet } = useWalletActions();
  const [dismissed, setDismissed] = useState(() => readFlag(GUIDE_DISMISSED_KEY));
  const [message, setMessage] = useState(null);
  const steps = getGuideSteps(wallets, transactions);
  const required = steps.filter((step) => !step.optional);
  const doneCount = required.filter((step) => step.done).length;
  const complete = doneCount === required.length;
  const currentId = steps.find((step) => !step.done && !step.optional)?.id;
  const busy = Boolean(creating || funding);

  if (complete && dismissed) return null;

  const runAction = async (action) => {
    setMessage(null);
    try {
      if (action.type === 'create') {
        await createWallet(action.walletType);
        setMessage({
          tone: 'success',
          text: `${action.walletType === 'mldsa' ? 'ML-DSA' : 'ECDSA'} wallet created and encrypted in your vault.`,
        });
      } else if (action.type === 'fund') {
        await fundWallet(action.address);
        setMessage({ tone: 'success', text: 'Added 100 test coins.' });
      }
      await onChanged?.();
    } catch (err) {
      setMessage({ tone: 'danger', text: errorMessage(err, 'That step failed. Try again.') });
    }
  };

  const isRunning = (action) =>
    (action?.type === 'create' && creating === action.walletType) ||
    (action?.type === 'fund' && funding === action.address);

  return (
    <section className="panel guide" aria-labelledby="guide-title">
      <div className="guide-head">
        <div>
          <div className="eyebrow">Guided setup</div>
          <h2 id="guide-title">{complete ? 'You have done it all 🎉' : 'Start here: 5 quick steps'}</h2>
          <p className="muted">
            {complete
              ? 'Your coins are now protected by a post-quantum key. Explore the benchmark or try more transfers.'
              : 'Follow the steps in order. Each button does the work for you.'}
          </p>
        </div>
        {complete && (
          <button
            type="button"
            className="icon-button"
            aria-label="Hide guided setup"
            onClick={() => {
              writeFlag(GUIDE_DISMISSED_KEY);
              setDismissed(true);
            }}
          >
            <X size={17} />
          </button>
        )}
      </div>

      <div className="guide-progress" aria-label={`${doneCount} of ${required.length} steps done`}>
        <div className="guide-progress-track">
          <div className="guide-progress-fill" style={{ width: `${(doneCount / required.length) * 100}%` }} />
        </div>
        <span>
          {doneCount}/{required.length}
        </span>
      </div>

      {message && <div className={`notice notice-${message.tone} guide-message`}>{message.text}</div>}

      <ol className="guide-steps">
        {steps.map((step, index) => {
          const state = step.done ? 'done' : step.id === currentId ? 'current' : 'todo';
          const action = step.action;
          return (
            <li key={step.id} className={`guide-step guide-step-${state} ${step.optional ? 'optional' : ''}`}>
              <span className="guide-marker" aria-hidden="true">
                {step.done ? <Check size={14} /> : index + 1}
              </span>
              <div className="guide-body">
                <strong>
                  {step.title}
                  {step.done && <span className="sr-only"> (done)</span>}
                </strong>
                <p>{step.text}</p>
              </div>
              {!step.done && action && (state === 'current' || step.optional) && (
                <div className="guide-action">
                  {action.type === 'link' ? (
                    <Link to={action.to} className={`btn ${step.optional ? 'btn-ghost' : 'btn-primary'} btn-sm`}>
                      {action.label} <ArrowRight size={14} />
                    </Link>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => runAction(action)}
                      disabled={busy}
                    >
                      {isRunning(action) ? (
                        <>
                          <Loader2 size={14} className="spin" /> Working…
                        </>
                      ) : (
                        action.label
                      )}
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {creating === 'mldsa' && (
        <p className="muted small">Generating ML-DSA-65 keys in your browser can take a moment.</p>
      )}
    </section>
  );
}
