# SecureMigrate — Project Context

Last updated: 2026-10-20  
Purpose: handoff/state summary for the current SecureMigrate build.

## 1. Project summary

SecureMigrate is a local demonstration of migrating blockchain wallets from
legacy **ECDSA (secp256k1)** to post-quantum **ML-DSA-65 (FIPS 204)** on a
single-node blockchain.

Stack:

- **Frontend:** React 19, Vite, React Router, Axios, `@noble/curves`,
  `@noble/post-quantum`, `lucide-react`.
- **Backend:** FastAPI, SQLAlchemy, SQLite, Python `cryptography`, `liboqs`.
- **Chain:** single-node Python blockchain with proof-of-work-style block
  creation, persisted in SQLite.
- **Custody model:** client-side. Private keys are generated, encrypted, and
  used only in the browser. The API receives public keys and signatures only.

Primary routes:

- `/` — landing page.
- `/app` — dashboard.
- `/app/wallets` — wallet creation/management.
- `/app/send` — prepare, review, locally sign, and submit transfers.
- `/app/migrate` — dual-signed ECDSA → ML-DSA migration.
- `/app/activity` — transfers and migrations.
- `/app/benchmark` — ECDSA vs ML-DSA-65 comparison.

## 2. Completed work

### 2.1 P0 security fix: client-side key custody

- Browser generates ECDSA/secp256k1 and ML-DSA-65 keypairs.
- Private keys are encrypted with:
  - PBKDF2-SHA256, 210,000 iterations,
  - AES-256-GCM,
  - random salt and IV,
  - encrypted vault stored in browser `localStorage`.
- Vault password exists only in memory while unlocked.
- The API stores public keys and addresses only.
- New wallet rows store an empty string in the legacy `private_key` column.
- All pre-existing non-empty legacy private-key values are purged on backend
  startup via `purge_legacy_private_keys()`.
- Legacy `backend/app/crypto/keyvault.py` was removed.
- Request schemas use `extra="forbid"` for wallet/transfer/migration requests,
  so old clients sending `private_key` receive HTTP 422.
- Transaction signing target is the **ASCII hex `tx_hash`**:
  - ECDSA: DER-encoded secp256k1 signature.
  - ML-DSA-65: raw FIPS 204 signature.
- Server reconstructs each transaction, recomputes the hash, verifies
  signatures, checks address binding, and only then mines.

### 2.2 Backend flows

- `POST /api/wallets` registers `{wallet_type, public_key}`.
- `GET /api/wallets` returns public wallet info and balances.
- `POST /api/chain/faucet` funds registered addresses with test coins.
- `POST /api/transactions/prepare` builds the canonical unsigned transfer.
- `POST /api/transactions` verifies the client signature and mines.
- `POST /api/migrate/prepare` builds the dual-signed migration payload.
- `POST /api/migrate` verifies both signatures and executes the migration.
- Replay protection: nonce, expiry, chain ID, and migrated-address tracking.
- Migrations require the full wallet balance and permanently spend-disable the
  old ECDSA wallet.
- Migration history is persisted and exposed through `/api/migrate/migrations`.
- Benchmark endpoint uses the real liboqs backend.

### 2.3 Frontend

- Landing page with hero, migration visual, security model, workflow, stack, CTA.
- Encrypted vault setup/unlock gate.
- App shell with sidebar, mobile menu, topbar, API/liboqs status, and lock control.
- Dashboard with balances, chain status, wallet list, onboarding checklist, and
  recent activity.
- Wallets page with local ECDSA/ML-DSA creation, faucet, send, and migrate actions.
- Send page with compose → review → local sign → confirmed flow.
- Migrate page with destination creation, review, dual-signing, and history.
- Activity page with filters, direction markers, block numbers, and hashes.
- Benchmark page with summary metrics, comparison bars, and per-algorithm detail.
- Responsive styling in `frontend/src/index.css`.
- Fixed number-input validation bug by using `step="any"`.

### 2.4 Documentation and cleanup

- `README.md` rewritten for client custody, API, setup, tests, and limitations.
- Removed obsolete `TransactionsPage.jsx`, `App.css`, unused assets, smoke test
  script, `dist`, and temporary smoke databases.
- Active database legacy keys cleared.

### 2.5 Bug-fix and hardening pass (2026-12-10)

- Browser now recomputes the canonical `tx_hash` locally
  (`frontend/src/lib/txhash.js`, mirrors Python `json.dumps(sort_keys=True)`
  incl. float repr) and checks sender/recipient/amount/public keys before
  signing transfers and migrations. Cross-checked against Python on 20k cases.
- Amount/timestamp/expiry fields reject NaN/Infinity; faucet capped at
  1,000,000; non-finite input returns 422 instead of a 500.
- Migration expiry window capped server-side (client-built payloads cannot
  set a far-future expiry).
- Transfers to migrated (spend-disabled) addresses are rejected; recipient
  addresses are validated as `0x` + 40 hex and lowercased.
- Self-transfers rejected on submit; `GET /transactions?limit` bounded 1–500.
- Failed faucet mining no longer leaves a stale pending tx.
- Concurrent wallet registration of the same key no longer 500s.
- Frontend: stale sender/source selection after migration fixed; vault writes
  serialized (no lost keys on concurrent adds); dashboard no longer shows
  "Chain check failed"/"mock" when the API is offline; closed mobile sidebar
  is `inert`; Activity marks transfers between own wallets as "Internal";
  benchmark notice shows the clamped iteration count.
- New tests: `backend/tests/test_hardening.py` (32 tests total pass).

## 3. Verification status

Passed:

- Backend: `24 passed` via `pytest`.
- Backend: `compileall` clean.
- Frontend: `npm run build` succeeds.
- Frontend: `npm run lint` exits successfully with non-blocking warnings.
- Client-custody smoke test with real liboqs:
  - public-key registration,
  - faucet funding,
  - ECDSA-signed transfer,
  - invalid-signature rejection,
  - dual-signed migration,
  - replay rejection,
  - final migrated balance `100`.
- Browser end-to-end test:
  - vault creation,
  - ECDSA wallet creation and funding,
  - ML-DSA destination creation,
  - 25-coin transfer,
  - 75-coin migration,
  - activity page showing both records.
- Active database health check:
  - `custody: "client"`,
  - `pqc_backend: "liboqs"`,
  - chain valid.

## 4. Current data state

`D:\SecureMigrate\data\securemigrate.db`:

- 2 wallet rows, treated as demo/test data.
- 0 non-empty legacy private-key values.
- Chain length 3.
- Chain validates successfully.
- The 2 legacy wallets are no longer usable through the app unless their
  private keys were saved client-side, because server-side key copies were
  purged.

Other legacy files still present:

- `data/.master.key` — unused by current code; delete if old backups are no
  longer needed.
- `data/securemigrate.db.mock-backup` — old mock-era database backup.

## 5. Important file paths

### Backend

- `backend/app/main.py` — FastAPI app, startup purge, health, route registration.
- `backend/app/schemas.py` — strict request/response models.
- `backend/app/models.py` — SQLAlchemy models; `private_key` is legacy/nullable.
- `backend/app/services/wallet_service.py` — public-key registration.
- `backend/app/services/tx_service.py` — transfer prepare/submit/verify.
- `backend/app/routes/wallets.py` — wallet routes.
- `backend/app/routes/transactions.py` — transfer prepare/submit routes.
- `backend/app/routes/migration.py` — migration prepare/submit/history routes.
- `backend/app/migration/engine.py` — canonical dual-signed migration engine.
- `backend/app/blockchain/chain.py` — chain state, balances, nonces, rollback.
- `backend/app/blockchain/transaction.py` — transaction hashing and verification.
- `backend/app/crypto/ecdsa_wallet.py` — ECDSA verification/signing helpers.
- `backend/app/crypto/mldsa_wallet.py` — liboqs ML-DSA-65 helpers.
- `backend/app/chain_store.py` — SQLite chain persistence.
- `backend/tests/` — backend test suite.

### Frontend

- `frontend/src/App.jsx` — routes and providers.
- `frontend/src/api.js` — Axios API base URL.
- `frontend/src/lib/crypto.js` — browser keygen, address derivation, signing.
- `frontend/src/lib/vault.js` — PBKDF2/AES-GCM encrypted vault storage.
- `frontend/src/context/VaultContext.jsx` — vault state and wallet access.
- `frontend/src/components/VaultGate.jsx` — vault setup/unlock UI.
- `frontend/src/components/AppLayout.jsx` — app shell and route gate.
- `frontend/src/components/ui.jsx` — shared UI primitives.
- `frontend/src/pages/LandingPage.jsx`
- `frontend/src/pages/Dashboard.jsx`
- `frontend/src/pages/WalletsPage.jsx`
- `frontend/src/pages/SendPage.jsx`
- `frontend/src/pages/MigratePage.jsx`
- `frontend/src/pages/ActivityPage.jsx`
- `frontend/src/pages/BenchmarkPage.jsx`
- `frontend/src/index.css` — complete responsive visual system.
- `frontend/index.html` — page metadata.
- `README.md` — project/API/setup documentation.
- `PROJECT_CONTEXT.md` — this handoff summary.

## 6. Known bugs / rough edges

1. **Lint warnings (non-blocking)**
   - `react(set-state-in-effect)` warnings for fetch-on-mount effects.
   - `react(only-export-components)` warnings in `ui.jsx` and
     `VaultContext.jsx`.
   - `npm run lint` still exits 0.

2. **Off-canvas sidebar accessibility** — fixed: closed sidebar is `inert`
   below 980px.

3. **Legacy SQLite schema**
   - The `private_key` column still exists because old databases declared it
     `NOT NULL`.
   - New wallets store `""`; legacy values are purged at startup.
   - A future migration could rebuild the table without the column.

4. **Legacy secrets/backups**
   - `data/.master.key` and `data/securemigrate.db.mock-backup` remain.
   - No current code uses the master key, but keeping it means the old backup
     may still be decryptable.

5. **Stale demo wallets**
   - The active DB contains 2 old wallets whose server-side keys were purged.
   - They may be stranded unless their private keys were saved client-side.
   - Reset the DB for a clean demo if desired.

6. **First benchmark load can be slow**
   - `GET /api/benchmark/results` runs 50 iterations if no cached result exists.
   - ML-DSA operations are intentionally slower than ECDSA.

7. **Wallet loss is unrecoverable**
   - No password reset or server-side key recovery by design.
   - Losing the vault password or browser storage loses the keys.

8. **Demo-only security boundaries**
   - No login/authorization.
   - Faucet is unauthenticated and should not be public.
   - Single-node chain, no consensus or peer validation.
   - Browser `localStorage` is not protection against XSS or a compromised
     browser.

## 7. Outstanding tasks / next steps

### Immediate

1. Decide whether to reset `data/securemigrate.db` for a clean demo.
2. If old data is no longer needed, remove `data/.master.key` and
   `data/securemigrate.db.mock-backup`.
3. Optionally add a permanent integration/E2E test for the client-custody flow
   (the earlier smoke script was temporary and removed).

### Short-term polish

4. Fix or suppress the non-blocking lint warnings.
5. Add `inert`/focus management for the closed mobile sidebar.
6. Add CI for backend tests, frontend lint, and frontend build.
7. Add a simple empty/error state audit for API-offline scenarios.
8. Consider a vault backup/export UX with clear warnings.

### Later / production hardening

9. Add authentication and authorization.
10. Put the API behind HTTPS and rate limiting.
11. Remove or gate the faucet outside local development.
12. Move from single-node demo chain to a real consensus/network design.
13. Rebuild the SQLite schema without the legacy `private_key` column.
14. Document and test browser/security assumptions for production deployment.

## 8. Run commands

Backend:

```powershell
cd D:\SecureMigrate\backend
..\venv\Scripts\uvicorn app.main:app --reload --port 8000
```

Frontend:

```powershell
cd D:\SecureMigrate\frontend
npm install
npm run dev
```

If npm argument forwarding misbehaves:

```powershell
cd D:\SecureMigrate\frontend
npx vite --host 127.0.0.1 --port 5173
```

Backend tests:

```powershell
cd D:\SecureMigrate\backend
..\venv\Scripts\python -m pytest -q
```

Frontend checks:

```powershell
cd D:\SecureMigrate\frontend
npm run lint
npm run build
```

Use a temporary database for isolated tests:

```powershell
$env:DATABASE_URL="sqlite:///D:/SecureMigrate/data/test.db"
```

## 9. Security invariants to preserve

- Never add a `private_key` field to an API request or response.
- Never log private keys, vault passwords, or decrypted vault contents.
- Never store plaintext private keys in SQLite, `localStorage`, or files.
- The server must only verify signatures; it must not sign for wallets.
- Migrations must remain dual-signed, full-balance, nonce-protected, and
  replay-protected.
- Do not weaken `extra="forbid"` on wallet/transfer/migration request models.
- Keep the vault password out of persistent storage.
