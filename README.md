# SecureMigrate

ECDSA → ML-DSA-65 wallet migration on a single-node blockchain, with
**client-side key custody**. Private keys are generated and used in the browser;
the API only receives public keys and signed transactions.

Today's wallets sign with ECDSA, which a large quantum computer could break.
SecureMigrate lets you practise moving funds to a post-quantum **ML-DSA-65**
(FIPS 204) wallet in one dual-signed transaction, on a local demo chain with
free test coins.

**Contents:** [Features](#features) · [Tech stack](#tech-stack) ·
[How it works](#how-it-works) · [Security model](#security-model) · [API](#api) ·
[Setup](#setup) · [Using the app](#using-the-app) · [Project layout](#project-layout) ·
[Tests](#tests) · [Troubleshooting](#troubleshooting) · [Demo limitations](#demo-limitations)

## Tech stack

| Layer | Technology |
| --- | --- |
| Backend | Python 3.12, FastAPI, SQLAlchemy, SQLite |
| Post-quantum crypto | liboqs (ML-DSA-65, FIPS 204) on the server; `@noble/post-quantum` in the browser |
| Classical crypto | `cryptography` (secp256k1) on the server; `@noble/curves` in the browser |
| Frontend | React 19, Vite 8, React Router 7, lucide icons |
| Charts | `lightweight-charts` (market); hand-built SVG (benchmark) |
| Tooling | pytest, oxlint |

## How it works

```mermaid
sequenceDiagram
    participant B as Browser (vault + keys)
    participant S as API server
    participant C as Chain (SQLite)
    B->>S: POST /migrate/prepare (old + new address)
    S-->>B: unsigned migration + tx_hash (nonce, expiry, chain ID)
    B->>B: verify fields, recompute tx_hash
    B->>B: sign tx_hash with ECDSA key and ML-DSA key
    B->>S: POST /migrate (fields + both signatures)
    S->>S: rebuild tx, re-hash, verify both signatures, check nonce/replay
    S->>C: mine block, move full balance, mark old wallet migrated
    S-->>B: migration record
```

Transfers follow the same prepare → verify → sign → submit pattern with a single
signature. Private keys never leave the browser at any step.

## Features

- **Client-custody wallets.** ECDSA (secp256k1) and ML-DSA-65 keys are created in
  the browser and kept in an encrypted vault. The server never sees a private key.
- **Transfers and migrations.** The server builds the canonical transaction; the
  browser re-checks it and signs it locally. A migration is signed by both the old
  and the new key, moves the full balance, and permanently retires the old wallet.
- **Live crypto market on the landing page.** Prices, 24h change and sparklines
  for BTC, ETH, SOL, BNB, XRP and ADA, plus an interactive area/candlestick chart
  (1D / 1W / 1M / 1Y).
- **Interactive benchmark** comparing ECDSA and ML-DSA-65:
  - run on the server (native liboqs), in your browser (JavaScript, in a Web
    Worker) or both;
  - choose iterations (10–500) and message size (32 B / 1 KB / 64 KB), with live
    progress and a Stop button;
  - head-to-head scoreboard, speed bars, timing distribution, run-by-run timeline,
    key/signature sizes, a "what it means for a block" calculator, server vs
    browser comparison, and run-to-run change;
  - every chart has hover/keyboard tooltips and a table view; runs can be compared
    and exported as JSON or CSV.
- **Guided onboarding.** A welcome tour on first unlock, a step-by-step setup card
  on the dashboard with one-click actions, "next step" hints on each page, inline
  explanations of jargon, and a Help page with a walkthrough, glossary and FAQ.

## What is real

- ECDSA (secp256k1) keygen/sign/verify via `cryptography` and `@noble/curves`.
- ML-DSA-65 (FIPS 204) keygen/sign/verify via **liboqs** and
  `@noble/post-quantum`. Mock mode has been removed.
- Client-generated public keys are registered with the server.
- Dual-signed migration transactions are verified, mined, and persisted.
- Address ownership, nonces, expiry, chain ID, and replay protection are checked.
- Chain state, balances, migrated addresses, and migration records persist in SQLite.
- Benchmark numbers are measured live, on your machine and in your browser.
- Market prices come live from public exchange APIs (see below).

## Security model

1. The browser generates an ECDSA or ML-DSA-65 keypair.
2. Private keys are encrypted locally with **AES-256-GCM** using a
   **PBKDF2-SHA256** key (210,000 iterations). The encrypted vault is stored in
   this browser's `localStorage`; the vault password only exists in memory while
   the vault is unlocked.
3. The API stores the public key, derives the address, and never receives a
   private key.
4. For a transfer or migration, the API builds the canonical unsigned
   transaction and returns its `tx_hash`.
5. The client checks that the returned fields match what the user asked for,
   recomputes `tx_hash` itself, and only then signs the **ASCII hex `tx_hash`**
   locally.
6. The client submits the signed fields. The server reconstructs the transaction,
   recomputes the hash, verifies every signature, and mines it.

Signing formats:

- ECDSA: DER-encoded secp256k1 signature, SHA-256 prehash (noble default).
- ML-DSA-65: raw FIPS 204 signature over the message bytes.

Request models use `extra="forbid"`, so legacy `private_key` fields are rejected
with HTTP 422 rather than silently accepted. On startup, the backend also clears
any encrypted private-key values left by the old server-custody build.

### Third-party data

The landing page's market section calls **Binance** (REST + WebSocket) directly
from the browser, and falls back to **CoinGecko** if Binance is unreachable. If
both fail, the section shows "Offline" and the rest of the app is unaffected.
These requests carry no wallet or user data. Market prices are shown for context
only; the demo chain's test coins have no value.

## API

Base URL: `http://127.0.0.1:8000/api`

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Health check and active PQC backend |
| `POST` | `/wallets` | Register `{wallet_type, public_key}` |
| `GET` | `/wallets` | List public wallets and balances |
| `GET` | `/wallets/{address}` | One wallet |
| `GET` | `/wallets/{address}/history` | Transactions for one wallet |
| `GET` | `/chain` | List blocks |
| `GET` | `/chain/status` | Chain height, validity and pending count |
| `POST` | `/chain/mine` | Mine pending transactions |
| `POST` | `/chain/faucet` | Mint test coins to a registered address |
| `POST` | `/transactions/prepare` | Build unsigned transfer + `tx_hash` |
| `POST` | `/transactions` | Submit transfer fields + `signature` |
| `GET` | `/transactions` | List mined transactions (`limit` 1–500) |
| `GET` | `/transactions/{tx_hash}` | One transaction |
| `POST` | `/migrate/prepare` | Build unsigned ECDSA → ML-DSA migration |
| `POST` | `/migrate` | Submit migration fields + both signatures |
| `GET` | `/migrate/migrations` | List migration records |
| `GET` | `/migrate/migrations/{id}` | One migration record |
| `POST` | `/benchmark/run` | Run the benchmark: `{iterations: 1–500, message_size: 1–65536}` |
| `GET` | `/benchmark/results` | Latest server benchmark result |

Benchmark results include average, median, standard deviation, 95th percentile and
the raw per-iteration times for key generation, signing and verification.

Interactive docs: <http://127.0.0.1:8000/docs>

## Setup

Requirements: Python 3.12, Node.js 20.19+ (or 22.12+), and (to build liboqs) CMake with the MSVC
Build Tools.

### 1. Python

```powershell
python -m venv venv
.\venv\Scripts\pip install -r backend\requirements.txt
```

### 2. Build liboqs (required)

```powershell
.\scripts\build_liboqs.ps1
```

This produces `backend/liboqs/bin/oqs.dll`. `mldsa_wallet.py` points
`OQS_INSTALL_PATH` at `backend/liboqs` automatically.

### 3. Run the backend

```powershell
cd backend
..\venv\Scripts\uvicorn app.main:app --reload --port 8000
```

### 4. Run the frontend

```powershell
cd frontend
npm install
npm run dev
```

Open <http://127.0.0.1:5173>.

### Configuration

| Variable | Where | Default |
| --- | --- | --- |
| `DATABASE_URL` | backend | `sqlite:///<repo>/data/securemigrate.db` |
| `CORS_ORIGINS` | backend | `localhost`/`127.0.0.1` on ports 3000 and 5173 |
| `CHAIN_ID` | backend | `securemigrate-v1` |
| `VITE_API_URL` | frontend | `http://127.0.0.1:8000/api` |

To try the app without touching your main database, point `DATABASE_URL` at a
scratch file, for example `sqlite:///C:/temp/demo.db`.

## Using the app

1. Open the app and **create a vault password**. There is no reset: if you forget
   it, the keys in this browser cannot be recovered.
2. A short **welcome tour** explains the flow (reopen it any time with **Guide**
   in the top bar).
3. Follow the **Guided setup** card on the Overview page:
   1. create an ECDSA wallet,
   2. get 100 free test coins from the faucet,
   3. create an ML-DSA wallet,
   4. optionally send a test transfer,
   5. migrate: both keys sign, the full balance moves, the old wallet is retired.
4. Check **Activity** for the mined transactions and **Benchmark** to see what
   quantum safety costs in speed and size.

Words with a dotted underline explain themselves on hover, and **Help** has a
walkthrough, glossary and FAQ. Reloading the page locks the vault; no password or
private key is persisted in plaintext.

## Project layout

```
backend/
  app/
    crypto/      ECDSA and ML-DSA (liboqs) wallets
    blockchain/  chain and blocks
    migration/   dual-signature migration engine
    routes/      FastAPI routers (wallets, transactions, migrate, chain, benchmark)
    services/    business logic, including the benchmark
  tests/         pytest suite (uses real liboqs)
frontend/
  src/
    pages/       Landing, Dashboard, Wallets, Send, Migrate, Activity, Benchmark, Help
    components/
      market/      live price ticker and chart
      bench/       benchmark charts and panels
      onboarding/  tour, guided setup, hints, glossary terms
    context/     encrypted vault (VaultContext)
    hooks/       market data, wallet actions, element width
    lib/         crypto, tx hash check, market API, benchmark worker and stats
scripts/         build_liboqs.ps1
data/            SQLite database (git-ignored)
```

## Tests

```powershell
cd backend
..\venv\Scripts\python -m pytest
```

The tests use the real liboqs backend and fail rather than silently falling back
to a mock.

Frontend checks:

```powershell
cd frontend
npm run lint
npm run build
```

## Troubleshooting

| Problem | Fix |
| --- | --- |
| Backend fails to start with a liboqs / `oqs.dll` error | Run `.\scripts\build_liboqs.ps1` and check `backend/liboqs/bin/oqs.dll` exists |
| UI shows "API offline" or requests fail with CORS errors | Start the backend on port 8000, or set `VITE_API_URL` and add the UI's origin to `CORS_ORIGINS` |
| Market section says "Offline" or "Delayed" | Binance (and CoinGecko) are unreachable from your network; the rest of the app still works |
| Forgot the vault password | Keys cannot be recovered by design; clear the site's data and create a new vault |
| Wallets missing after switching browser or clearing data | Keys live only in the browser that created them |
| Want a fresh chain | Stop the backend, back up and delete `data/securemigrate.db`, start again |

## Database notes

- The schema keeps the legacy `private_key` column for compatibility, but new
  wallets store only an empty string there. All non-empty legacy values are
  purged on backend startup.
- `data/.master.key` is legacy from the old server-custody build. No current
  code reads it; delete it if you no longer need it.
- Chain state lives in the same SQLite database. For a clean demo, back up
  `data/securemigrate.db` and remove it (or set `DATABASE_URL`) before starting
  the backend.

## Demo limitations

- Single-node chain; no consensus, networking, or peer validation.
- The unauthenticated faucet mints test funds. Do not expose it publicly.
- There is no user login or server-side access control.
- Browser `localStorage` is not protection against a compromised/XSS page; the
  vault protects keys at rest, not a fully compromised browser.
- Wallets live only in the browser that created them; clearing site data deletes
  them.
- Intended for local demonstration, not production custody.
