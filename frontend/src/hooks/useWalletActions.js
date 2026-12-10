import { useState } from 'react';
import api from '../api';
import { useVault } from '../context/VaultContext';
import { generateWallet } from '../lib/crypto';

export const FAUCET_AMOUNT = 100;

/** Readable message from an API or local error. */
export function errorMessage(err, fallback) {
  const detail = err?.response?.data?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && detail[0]?.msg) return detail[0].msg;
  return err?.message || fallback;
}

/**
 * Create client-custody wallets and request faucet funds. Shared by the
 * dashboard guide, Wallets and Migrate pages so the flow behaves the same
 * everywhere: generate keys locally, register only the public key, then
 * store the private key in the encrypted vault.
 */
export default function useWalletActions() {
  const { addWallet } = useVault();
  const [creating, setCreating] = useState('');
  const [funding, setFunding] = useState('');

  const createWallet = async (walletType) => {
    setCreating(walletType);
    try {
      const wallet = await generateWallet(walletType);
      const response = await api.post('/wallets', {
        wallet_type: walletType,
        public_key: wallet.publicKey,
      });
      if (response.data.address !== wallet.address) {
        throw new Error('The server returned a different address for this key.');
      }
      await addWallet(wallet);
      return wallet;
    } finally {
      setCreating('');
    }
  };

  const fundWallet = async (address, amount = FAUCET_AMOUNT) => {
    setFunding(address);
    try {
      await api.post('/chain/faucet', { address, amount });
    } finally {
      setFunding('');
    }
  };

  return { creating, funding, createWallet, fundWallet };
}
