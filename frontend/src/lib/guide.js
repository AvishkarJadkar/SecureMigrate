// The getting-started flow, derived from real wallet and chain state so the
// guide, page hints and Help page always agree on "what do I do next?".

export const GUIDE_DISMISSED_KEY = 'securemigrate.guide.dismissed.v1';
export const TOUR_SEEN_KEY = 'securemigrate.tour.v1';

/** Merge local vault wallets with server balances/flags. */
export function mergeWallets(localWallets, serverWallets) {
  const byAddress = new Map(serverWallets.map((wallet) => [wallet.address, wallet]));
  return localWallets.map((wallet) => ({ ...wallet, ...(byAddress.get(wallet.address) || {}) }));
}

/**
 * @param wallets      merged wallets (see mergeWallets)
 * @param transactions optional transaction list; without it the optional
 *                     transfer step is reported as unknown (done: null)
 */
export function getGuideSteps(wallets, transactions = null) {
  const ecdsa = wallets.filter((w) => w.walletType === 'ecdsa');
  const mldsa = wallets.filter((w) => w.walletType === 'mldsa');
  const activeEcdsa = ecdsa.filter((w) => !w.is_migrated);
  const migrated = ecdsa.some((w) => w.is_migrated);
  const fundedEcdsa = activeEcdsa.find((w) => Number(w.balance || 0) > 0);
  const unfundedEcdsa = activeEcdsa.find((w) => !(Number(w.balance || 0) > 0));
  const destination = mldsa.find((w) => !w.is_migrated);
  const localAddresses = new Set(wallets.map((w) => w.address));
  const sentTransfer = transactions
    ? transactions.some((tx) => tx.tx_type === 'transfer' && localAddresses.has(tx.sender))
    : null;

  const migrateQuery =
    fundedEcdsa && destination ? `?from=${fundedEcdsa.address}&to=${destination.address}` : '';
  const sendQuery =
    fundedEcdsa && destination
      ? `?from=${fundedEcdsa.address}&to=${destination.address}&amount=10`
      : '';

  return [
    {
      id: 'vault',
      title: 'Create your encrypted vault',
      text: 'Done. Your keys are encrypted in this browser with your password.',
      done: true,
    },
    {
      id: 'ecdsa',
      title: 'Create an ECDSA wallet',
      text: 'This is a "legacy" wallet, like the ones Bitcoin and Ethereum use today.',
      done: ecdsa.length > 0,
      action: { type: 'create', walletType: 'ecdsa', label: 'Create ECDSA wallet' },
      page: '/app/wallets',
    },
    {
      id: 'fund',
      title: 'Get free test coins',
      text: 'The faucet adds 100 test coins so you have something to move. They have no real value.',
      done: Boolean(fundedEcdsa) || migrated,
      action: unfundedEcdsa
        ? { type: 'fund', address: unfundedEcdsa.address, label: 'Get 100 test coins' }
        : null,
      page: '/app/wallets',
    },
    {
      id: 'mldsa',
      title: 'Create an ML-DSA wallet',
      text: 'Your post-quantum destination. Its keys resist attacks from future quantum computers.',
      done: mldsa.length > 0,
      action: { type: 'create', walletType: 'mldsa', label: 'Create ML-DSA wallet' },
      page: '/app/wallets',
    },
    {
      id: 'send',
      title: 'Try a transfer (optional)',
      text: 'Send a few coins and watch your browser sign the transaction locally.',
      done: sentTransfer,
      optional: true,
      action: { type: 'link', to: `/app/send${sendQuery}`, label: 'Open Send' },
      page: '/app/send',
    },
    {
      id: 'migrate',
      title: 'Migrate to ML-DSA',
      text: 'Both keys sign one transaction that moves everything to the quantum-safe wallet.',
      done: migrated,
      action: { type: 'link', to: `/app/migrate${migrateQuery}`, label: 'Start migration' },
      page: '/app/migrate',
    },
  ];
}

/** First required step that is not done yet, or null when finished. */
export function nextStep(steps) {
  return steps.find((step) => !step.optional && !step.done) || null;
}

export function readFlag(key) {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

export function writeFlag(key) {
  try {
    localStorage.setItem(key, '1');
  } catch {
    // Non-essential UI preference; ignore storage failures.
  }
}
