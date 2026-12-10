// Web Worker: benchmarks ECDSA (secp256k1) and ML-DSA-65 in this browser with
// the same @noble libraries the app uses for signing. Runs off the main thread
// and reports progress after every iteration.
import { secp256k1 } from '@noble/curves/secp256k1.js';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import { ALGO_LABELS, OPS, buildAlgoResult } from './benchStats';

const ALGORITHMS = {
  ecdsa: {
    keygen: () => {
      const { secretKey } = secp256k1.keygen();
      return { secretKey, publicKey: secp256k1.getPublicKey(secretKey, false) };
    },
    sign: (keys, message) => secp256k1.sign(message, keys.secretKey, { format: 'der' }),
    verify: (keys, message, signature) =>
      secp256k1.verify(signature, message, keys.publicKey, { format: 'der' }),
  },
  mldsa: {
    keygen: () => ml_dsa65.keygen(),
    sign: (keys, message) => ml_dsa65.sign(message, keys.secretKey),
    verify: (keys, message, signature) => ml_dsa65.verify(signature, message, keys.publicKey),
  },
};

function runAlgorithm(algo, iterations, message, report) {
  const impl = ALGORITHMS[algo];
  // Warm-up, matching the server benchmark.
  for (let i = 0; i < 3; i += 1) {
    const keys = impl.keygen();
    if (!impl.verify(keys, message, impl.sign(keys, message))) {
      throw new Error(`${ALGO_LABELS[algo]} warm-up signature failed to verify`);
    }
  }

  const times = { keygen: [], sign: [], verify: [] };
  for (let i = 0; i < iterations; i += 1) {
    const start = performance.now();
    impl.keygen();
    times.keygen.push(performance.now() - start);
    report(algo, 'keygen', i + 1);
  }

  const keys = impl.keygen();
  const signatures = [];
  for (let i = 0; i < iterations; i += 1) {
    const start = performance.now();
    signatures.push(impl.sign(keys, message));
    times.sign.push(performance.now() - start);
    report(algo, 'sign', i + 1);
  }

  let correctnessOk = true;
  for (let i = 0; i < iterations; i += 1) {
    const start = performance.now();
    const ok = impl.verify(keys, message, signatures[i]);
    times.verify.push(performance.now() - start);
    correctnessOk = correctnessOk && ok;
    report(algo, 'verify', i + 1);
  }

  return buildAlgoResult({
    algorithm: `${ALGO_LABELS[algo]} (browser)`,
    times,
    sizes: {
      publicKey: keys.publicKey.length,
      privateKey: keys.secretKey.length,
      signature: signatures[0].length,
    },
    correctnessOk,
  });
}

self.onmessage = (event) => {
  const { type, iterations, messageSize } = event.data || {};
  if (type !== 'start') return;
  try {
    const message = crypto.getRandomValues(new Uint8Array(messageSize));
    const report = (algo, op, done) =>
      self.postMessage({ type: 'progress', algo, op, done, total: iterations });
    const result = { iterations, message_size: messageSize };
    for (const algo of ['ecdsa', 'mldsa']) {
      result[algo] = runAlgorithm(algo, iterations, message, report);
      self.postMessage({ type: 'partial', algo, data: result[algo] });
    }
    result.comparison = {
      correctness_ok: result.ecdsa.correctness_ok && result.mldsa.correctness_ok,
      pqc_backend: 'noble (JavaScript)',
    };
    self.postMessage({ type: 'done', result, ops: OPS });
  } catch (error) {
    self.postMessage({ type: 'error', message: error?.message || String(error) });
  }
};
