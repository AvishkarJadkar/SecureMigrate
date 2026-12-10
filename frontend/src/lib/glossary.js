// Plain-English definitions used by inline <Term> tooltips and the Help page.
export const GLOSSARY = {
  ecdsa: {
    term: 'ECDSA',
    text: 'The signature scheme Bitcoin and Ethereum use today (on the secp256k1 curve). Secure now, but a large quantum computer could forge its signatures.',
  },
  mldsa: {
    term: 'ML-DSA-65',
    text: 'A post-quantum signature scheme standardised by NIST as FIPS 204. Built to stay secure even against quantum computers. Keys and signatures are much larger.',
  },
  vault: {
    term: 'Vault',
    text: 'Encrypted storage for your private keys inside this browser, locked with your password (AES-256-GCM). The password is never stored or sent anywhere.',
  },
  faucet: {
    term: 'Faucet',
    text: 'A test-only tap that gives free demo coins so you can try transfers and migrations. The coins have no real value.',
  },
  wallet: {
    term: 'Wallet',
    text: 'A key pair plus the address derived from it. The private key signs; the public key and address are shared.',
  },
  txhash: {
    term: 'Transaction hash',
    text: 'A unique fingerprint of the transaction details. Your key signs this hash; your browser recomputes it first to be sure it matches what you reviewed.',
  },
  signature: {
    term: 'Signature',
    text: 'Proof made with a private key that you approved this exact transaction. Anyone can check it with the public key, but nobody can forge it.',
  },
  dualsig: {
    term: 'Dual signature',
    text: 'In a migration, both the old ECDSA key and the new ML-DSA key sign the same hash: proof you own the old wallet and the new one.',
  },
  nonce: {
    term: 'Nonce',
    text: 'A random one-time value inside the migration. Once used it can never be accepted again, which blocks replay attacks.',
  },
  migration: {
    term: 'Migration',
    text: 'Moving the full balance from an ECDSA wallet to an ML-DSA wallet in one dual-signed transaction. The old wallet is permanently disabled afterwards.',
  },
  block: {
    term: 'Block',
    text: 'A batch of verified transactions added to the chain. Each block links to the previous one, so history cannot be changed silently.',
  },
};
