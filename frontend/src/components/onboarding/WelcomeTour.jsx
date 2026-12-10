import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Coins, Fingerprint, KeyRound, LifeBuoy, LockKeyhole, ShieldCheck, X } from 'lucide-react';
import './onboarding.css';

const SLIDES = [
  {
    icon: ShieldCheck,
    title: 'Welcome to SecureMigrate',
    body: (
      <>
        <p>
          Today&apos;s crypto wallets use <strong>ECDSA</strong> signatures, which a future quantum
          computer could break. This app lets you practise moving coins to a quantum-safe{' '}
          <strong>ML-DSA</strong> wallet.
        </p>
        <p className="muted">Everything runs on a local test chain with free demo coins. No real money is involved.</p>
      </>
    ),
  },
  {
    icon: LockKeyhole,
    title: 'Your keys never leave this browser',
    body: (
      <>
        <p>
          Private keys are generated here and stored encrypted in your vault. The server only sees
          public keys and signatures.
        </p>
        <p className="muted">
          There is no password reset. If you forget the vault password, the keys cannot be
          recovered.
        </p>
      </>
    ),
  },
  {
    icon: Coins,
    title: 'The whole flow in 5 steps',
    body: (
      <ol className="tour-flow">
        <li>
          <KeyRound size={15} /> Create an ECDSA wallet
        </li>
        <li>
          <Coins size={15} /> Get free test coins from the faucet
        </li>
        <li>
          <Fingerprint size={15} /> Create an ML-DSA wallet
        </li>
        <li>
          <ArrowRight size={15} /> Optional: send a test transfer
        </li>
        <li>
          <ShieldCheck size={15} /> Migrate: both keys sign, coins move, the old key retires
        </li>
      </ol>
    ),
  },
  {
    icon: LifeBuoy,
    title: 'Help is always one click away',
    body: (
      <>
        <p>
          The <strong>Guided setup</strong> on the Overview page walks you through each step with
          one-click buttons.
        </p>
        <p className="muted">
          Words with a dotted underline explain themselves on hover. The Help page has a glossary
          and FAQ, and the Guide button in the top bar reopens this tour.
        </p>
      </>
    ),
  },
];

export default function WelcomeTour({ onClose }) {
  const [index, setIndex] = useState(0);
  const navigate = useNavigate();
  const primaryRef = useRef(null);
  const dialogRef = useRef(null);
  const slide = SLIDES[index];
  const Icon = slide.icon;
  const last = index === SLIDES.length - 1;

  useEffect(() => {
    primaryRef.current?.focus();
  }, [index]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'Tab' && dialogRef.current) {
        // Keep keyboard focus inside the dialog.
        const focusable = dialogRef.current.querySelectorAll('button');
        const first = focusable[0];
        const lastEl = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          lastEl.focus();
        } else if (!event.shiftKey && document.activeElement === lastEl) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const finish = () => {
    onClose();
    navigate('/app');
  };

  return (
    <div className="tour-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="tour" role="dialog" aria-modal="true" aria-labelledby="tour-title" ref={dialogRef}>
        <button type="button" className="icon-button tour-close" onClick={onClose} aria-label="Close tour">
          <X size={17} />
        </button>
        <div className="tour-icon">
          <Icon size={24} />
        </div>
        <div className="tour-step-count">
          Step {index + 1} of {SLIDES.length}
        </div>
        <h2 id="tour-title">{slide.title}</h2>
        <div className="tour-body">{slide.body}</div>
        <div className="tour-dots" aria-hidden="true">
          {SLIDES.map((item, dot) => (
            <span key={item.title} className={dot === index ? 'active' : ''} />
          ))}
        </div>
        <div className="tour-actions">
          {index > 0 ? (
            <button type="button" className="btn btn-ghost" onClick={() => setIndex(index - 1)}>
              <ArrowLeft size={15} /> Back
            </button>
          ) : (
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Skip
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary"
            ref={primaryRef}
            onClick={last ? finish : () => setIndex(index + 1)}
          >
            {last ? 'Start guided setup' : 'Next'} <ArrowRight size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}
