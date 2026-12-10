// Recomputes the server's canonical transaction hash in the browser, so the
// client never signs a hash it has not verified against the reviewed fields.
//
// Must match backend/app/blockchain/transaction.py:
//   sha256(json.dumps(_hash_fields(), sort_keys=True).encode("utf-8")).hexdigest()
// i.e. Python's default separators (", " / ": "), ensure_ascii string escaping,
// and Python's float repr for every numeric field.

const encoder = new TextEncoder();

// Python's repr() for a finite float: shortest round-trip digits, fixed
// notation when -4 < decpt <= 16, otherwise scientific ("1e-05", "1e+16").
export function pythonFloatRepr(value) {
  const x = Number(value);
  if (!Number.isFinite(x)) throw new Error('Transaction contains a non-finite number');
  if (x === 0) return Object.is(x, -0) ? '-0.0' : '0.0';

  const sign = x < 0 ? '-' : '';
  const [mantissa, expPart] = Math.abs(x).toExponential().split('e');
  const digits = mantissa.replace('.', '');
  const exponent = Number(expPart);
  const decpt = exponent + 1;

  if (decpt > -4 && decpt <= 16) {
    if (decpt <= 0) return `${sign}0.${'0'.repeat(-decpt)}${digits}`;
    if (decpt >= digits.length) {
      return `${sign}${digits}${'0'.repeat(decpt - digits.length)}.0`;
    }
    return `${sign}${digits.slice(0, decpt)}.${digits.slice(decpt)}`;
  }

  const fraction = digits.length > 1 ? `.${digits.slice(1)}` : '';
  const expSign = exponent < 0 ? '-' : '+';
  return `${sign}${digits[0]}${fraction}e${expSign}${String(Math.abs(exponent)).padStart(2, '0')}`;
}

const SIMPLE_ESCAPES = {
  '"': '\\"',
  '\\': '\\\\',
  '\n': '\\n',
  '\r': '\\r',
  '\t': '\\t',
  '\b': '\\b',
  '\f': '\\f',
};

// Python json.dumps(ensure_ascii=True): everything outside printable ASCII
// (0x20-0x7e) is written as a lowercase \uXXXX escape per UTF-16 code unit.
export function pythonJsonString(value) {
  if (typeof value !== 'string') throw new Error('Expected a string field');
  let out = '"';
  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i];
    const code = value.charCodeAt(i);
    if (SIMPLE_ESCAPES[ch]) out += SIMPLE_ESCAPES[ch];
    else if (code < 0x20 || code > 0x7e) out += `\\u${code.toString(16).padStart(4, '0')}`;
    else out += ch;
  }
  return `${out}"`;
}

const FLOAT_FIELDS = new Set(['amount', 'timestamp', 'expiry']);

export function canonicalTxJson(tx) {
  const fields = {
    sender: tx.sender,
    recipient: tx.recipient,
    amount: tx.amount,
    public_key: tx.public_key,
    sig_algo: tx.sig_algo,
    timestamp: tx.timestamp,
    tx_type: tx.tx_type,
    new_public_key: tx.new_public_key ?? '',
    nonce: tx.nonce ?? '',
    expiry: tx.expiry ?? 0,
    chain_id: tx.chain_id,
  };
  const parts = Object.keys(fields)
    .sort()
    .map((key) => {
      const value = FLOAT_FIELDS.has(key)
        ? pythonFloatRepr(fields[key])
        : pythonJsonString(fields[key]);
      return `${pythonJsonString(key)}: ${value}`;
    });
  return `{${parts.join(', ')}}`;
}

export async function computeTxHash(tx) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(canonicalTxJson(tx)));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
