import { Link, useOutletContext } from 'react-router-dom';
import { ArrowRight, PlayCircle } from 'lucide-react';
import { PageHeader } from '../components/ui';
import { GLOSSARY } from '../lib/glossary';
import '../components/onboarding/onboarding.css';

const STEPS = [
  {
    title: 'Create an ECDSA wallet',
    text: 'Go to Wallets and click "ECDSA". Your browser generates the key pair, sends only the public key to the server, and encrypts the private key in your vault.',
    to: '/app/wallets',
    cta: 'Open Wallets',
  },
  {
    title: 'Get free test coins',
    text: 'Click "Faucet 100" on the new wallet. The coins exist only on this local demo chain and have no value.',
    to: '/app/wallets',
    cta: 'Open Wallets',
  },
  {
    title: 'Create an ML-DSA wallet',
    text: 'Click "ML-DSA" on the Wallets page. This is your quantum-safe destination. Generating its larger keys can take a moment.',
    to: '/app/wallets',
    cta: 'Open Wallets',
  },
  {
    title: 'Optional: send a transfer',
    text: 'On Send, pick a wallet, paste a recipient address and an amount, then review. Your browser checks the transaction hash and signs it locally before submitting.',
    to: '/app/send',
    cta: 'Open Send',
  },
  {
    title: 'Migrate to ML-DSA',
    text: 'On Migrate, choose the funded ECDSA wallet and the ML-DSA destination. Both keys sign one transaction, the full balance moves, and the old wallet is retired.',
    to: '/app/migrate',
    cta: 'Open Migrate',
  },
  {
    title: 'Check the result',
    text: 'Activity lists every transfer and migration with its block number. Benchmark shows what quantum safety costs in speed and size.',
    to: '/app/activity',
    cta: 'Open Activity',
  },
];

const FAQ = [
  {
    q: 'Is this real money?',
    a: 'No. SecureMigrate runs a private demo chain. Faucet coins are created for testing and have no value. The live prices on the home page are only there for context.',
  },
  {
    q: 'I forgot my vault password. Can I reset it?',
    a: 'No, by design. The password encrypts your private keys in this browser and is never stored or sent anywhere, so nobody, including the server, can recover them. You can start over with a fresh vault and new wallets.',
  },
  {
    q: 'Why does a migration move my whole balance?',
    a: 'After migration the old ECDSA wallet is permanently disabled. Leaving coins behind would strand them, so the protocol requires moving everything in one step.',
  },
  {
    q: 'What can a migrated wallet still do?',
    a: 'Nothing: it can no longer send, and transfers to it are rejected so coins cannot get stuck there. It stays visible in your history as proof of the migration.',
  },
  {
    q: 'Why are ML-DSA keys and signatures so large?',
    a: 'Post-quantum schemes rely on different maths (lattices) that need bigger keys and signatures: about 1.9 KB public keys and 3.3 KB signatures versus 65 B and ~71 B for ECDSA. The Benchmark page shows the trade-off.',
  },
  {
    q: 'Why did my vault lock when I refreshed the page?',
    a: 'The password is only kept in memory while you use the app. Reloading or closing the tab locks the vault again; your encrypted keys stay saved in this browser.',
  },
  {
    q: 'Can I use my wallets in another browser?',
    a: 'Not yet. Keys live only in this browser’s encrypted storage. Clearing site data deletes them.',
  },
];

export default function HelpPage() {
  const { openTour } = useOutletContext() || {};
  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="Help"
        title="How to use SecureMigrate"
        subtitle="A short walkthrough, plain-English definitions and answers to common questions."
        actions={
          openTour && (
            <button type="button" className="btn btn-secondary" onClick={openTour}>
              <PlayCircle size={16} /> Replay welcome tour
            </button>
          )
        }
      />

      <section className="panel" aria-labelledby="help-steps">
        <div className="panel-head">
          <div>
            <div className="eyebrow">Walkthrough</div>
            <h2 id="help-steps">From a fresh vault to a quantum-safe wallet</h2>
          </div>
        </div>
        <ol className="help-steps">
          {STEPS.map((step, index) => (
            <li className="help-step" key={step.title}>
              <span className="help-step-number">{index + 1}</span>
              <div>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </div>
              <Link to={step.to} className="btn btn-ghost btn-xs">
                {step.cta} <ArrowRight size={13} />
              </Link>
            </li>
          ))}
        </ol>
        <p className="muted small">
          Prefer one-click buttons? The <Link to="/app" className="text-link">Guided setup</Link> on the
          Overview page does steps 1–3 for you.
        </p>
      </section>

      <section className="panel" aria-labelledby="help-glossary">
        <div className="panel-head">
          <div>
            <div className="eyebrow">Glossary</div>
            <h2 id="help-glossary">What the words mean</h2>
          </div>
        </div>
        <dl className="glossary">
          {Object.entries(GLOSSARY).map(([key, entry]) => (
            <div key={key}>
              <dt>{entry.term}</dt>
              <dd>{entry.text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="panel faq" aria-labelledby="help-faq">
        <div className="panel-head">
          <div>
            <div className="eyebrow">FAQ</div>
            <h2 id="help-faq">Common questions</h2>
          </div>
        </div>
        {FAQ.map((item) => (
          <details key={item.q}>
            <summary>{item.q}</summary>
            <p>{item.a}</p>
          </details>
        ))}
      </section>
    </div>
  );
}
