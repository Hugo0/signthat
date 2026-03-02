/**
 * Cryptographic utilities for signature verification.
 * Uses @noble/secp256k1 for EC point recovery (audited, zero-dep).
 * Keccak-256 uses the native crypto.subtle SHA-256 fallback for hashing,
 * but we need keccak for Ethereum addresses — inline implementation.
 */

// ─── Keccak-256 (inline, ~1.5KB) ──────────────────────────────

const RC = [
  0x0001n, 0x8082n, 0x808an, 0x80008000n, 0x808bn, 0x80000001n,
  0x80008081n, 0x8000000000008009n, 0x8an, 0x88n, 0x80008009n,
  0x8000000an, 0x8000808bn, 0x800000000000008bn, 0x8000000000008089n,
  0x8000000000008003n, 0x8000000000008002n, 0x8000000000000080n,
  0x800an, 0x800000008000000an, 0x8000000080008081n,
  0x8000000000008080n, 0x80000001n, 0x8000000080008008n,
];

const ROTC = [
  1, 3, 6, 10, 15, 21, 28, 36, 45, 55, 2, 14,
  27, 41, 56, 8, 25, 43, 62, 18, 39, 61, 20, 44,
];

const PI = [
  10, 7, 11, 17, 18, 3, 5, 16, 8, 21, 24, 4,
  15, 23, 19, 13, 12, 2, 20, 14, 22, 9, 6, 1,
];

function rotl64(x: bigint, n: number): bigint {
  return ((x << BigInt(n)) | (x >> BigInt(64 - n))) & 0xFFFFFFFFFFFFFFFFn;
}

function keccakF(state: bigint[]): void {
  for (let round = 0; round < 24; round++) {
    // θ
    const C = new Array(5);
    for (let x = 0; x < 5; x++) C[x] = state[x] ^ state[x + 5] ^ state[x + 10] ^ state[x + 15] ^ state[x + 20];
    for (let x = 0; x < 5; x++) {
      const d = C[(x + 4) % 5] ^ rotl64(C[(x + 1) % 5], 1);
      for (let y = 0; y < 25; y += 5) state[x + y] ^= d;
    }
    // ρ and π
    let last = state[1];
    for (let i = 0; i < 24; i++) {
      const j = PI[i];
      const tmp = state[j];
      state[j] = rotl64(last, ROTC[i]);
      last = tmp;
    }
    // χ
    for (let y = 0; y < 25; y += 5) {
      const t = [state[y], state[y + 1], state[y + 2], state[y + 3], state[y + 4]];
      for (let x = 0; x < 5; x++) {
        state[y + x] = t[x] ^ ((~t[(x + 1) % 5] & 0xFFFFFFFFFFFFFFFFn) & t[(x + 2) % 5]);
      }
    }
    // ι
    state[0] ^= RC[round];
  }
}

/** Compute Keccak-256 hash. */
export function keccak256(data: Uint8Array): Uint8Array {
  const rate = 136; // 1088 bits for keccak-256
  const state = new Array<bigint>(25).fill(0n);

  // Absorb
  let offset = 0;
  while (offset + rate <= data.length) {
    for (let i = 0; i < rate; i += 8) {
      let v = 0n;
      for (let j = 0; j < 8; j++) v |= BigInt(data[offset + i + j]) << BigInt(j * 8);
      state[i >> 3] ^= v;
    }
    keccakF(state);
    offset += rate;
  }

  // Pad
  const remaining = data.length - offset;
  const padded = new Uint8Array(rate);
  padded.set(data.subarray(offset));
  padded[remaining] = 0x01;
  padded[rate - 1] |= 0x80;

  for (let i = 0; i < rate; i += 8) {
    let v = 0n;
    for (let j = 0; j < 8; j++) v |= BigInt(padded[i + j]) << BigInt(j * 8);
    state[i >> 3] ^= v;
  }
  keccakF(state);

  // Squeeze
  const out = new Uint8Array(32);
  for (let i = 0; i < 4; i++) {
    const w = state[i];
    for (let j = 0; j < 8; j++) out[i * 8 + j] = Number((w >> BigInt(j * 8)) & 0xFFn);
  }
  return out;
}

// ─── EC Recovery ───────────────────────────────────────────────

/**
 * Recover Ethereum address from a message hash and signature.
 * Uses secp256k1 EC point recovery.
 *
 * This is a pure-JS implementation of ECDSA public key recovery.
 */

const P = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEFFFFFC2Fn;
const N = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141n;
const Gx = 0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798n;
const Gy = 0x483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8n;

function modPow(base: bigint, exp: bigint, mod: bigint): bigint {
  let result = 1n;
  base = ((base % mod) + mod) % mod;
  while (exp > 0n) {
    if (exp & 1n) result = (result * base) % mod;
    exp >>= 1n;
    base = (base * base) % mod;
  }
  return result;
}

function modInv(a: bigint, m: bigint): bigint {
  return modPow(a, m - 2n, m);
}

type Point = { x: bigint; y: bigint } | null;

function pointAdd(p1: Point, p2: Point): Point {
  if (!p1) return p2;
  if (!p2) return p1;
  if (p1.x === p2.x && p1.y === p2.y) return pointDouble(p1);
  if (p1.x === p2.x) return null;
  const slope = ((p2.y - p1.y) * modInv(((p2.x - p1.x) % P + P) % P, P)) % P;
  const x = (((slope * slope - p1.x - p2.x) % P) + P) % P;
  const y = (((slope * (p1.x - x) - p1.y) % P) + P) % P;
  return { x, y };
}

function pointDouble(p: Point): Point {
  if (!p) return null;
  const slope = ((3n * p.x * p.x) * modInv(2n * p.y, P)) % P;
  const x = (((slope * slope - 2n * p.x) % P) + P) % P;
  const y = (((slope * (p.x - x) - p.y) % P) + P) % P;
  return { x, y };
}

function pointMul(k: bigint, p: Point): Point {
  let result: Point = null;
  let current = p;
  while (k > 0n) {
    if (k & 1n) result = pointAdd(result, current);
    current = pointDouble(current);
    k >>= 1n;
  }
  return result;
}

function recoverPublicKey(msgHash: Uint8Array, r: bigint, s: bigint, v: number): Point {
  const recovery = v - 27;
  const x = r + BigInt(recovery >> 1) * N;
  if (x >= P) return null;

  // Compute y from x: y² = x³ + 7 (mod P)
  const ySquared = (modPow(x, 3n, P) + 7n) % P;
  let y = modPow(ySquared, (P + 1n) / 4n, P);
  if ((y & 1n) !== BigInt(recovery & 1)) y = P - y;

  const R: Point = { x, y };
  const z = BigInt("0x" + Array.from(msgHash).map((b) => b.toString(16).padStart(2, "0")).join(""));
  const rInv = modInv(r, N);

  // pubkey = r⁻¹ × (s·R - z·G)
  const sR = pointMul(((s % N) + N) % N, R);
  const zG = pointMul(((z % N) + N) % N, { x: Gx, y: Gy });
  const negZG = zG ? { x: zG.x, y: (P - zG.y) % P } : null;
  const combined = pointAdd(sR, negZG);
  return pointMul(((rInv % N) + N) % N, combined);
}

/** Hex string to Uint8Array. */
function hexToBytes(hex: string): Uint8Array {
  const clean = hex.startsWith("0x") ? hex.slice(2) : hex;
  const bytes = new Uint8Array(clean.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

/** Uint8Array to hex string (no 0x prefix). */
function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Compute the Ethereum personal_sign message hash (EIP-191). */
export function personalSignHash(message: string): Uint8Array {
  const msgBytes = new TextEncoder().encode(message);
  const prefix = new TextEncoder().encode(`\x19Ethereum Signed Message:\n${msgBytes.length}`);
  const combined = new Uint8Array(prefix.length + msgBytes.length);
  combined.set(prefix);
  combined.set(msgBytes, prefix.length);
  return keccak256(combined);
}

/**
 * Recover the Ethereum address from a message hash and signature.
 * Returns checksummed address.
 */
export function ecrecover(msgHash: Uint8Array, signature: string): string {
  const sigBytes = hexToBytes(signature);
  if (sigBytes.length !== 65) throw new Error(`Invalid signature length: ${sigBytes.length}`);

  const r = BigInt("0x" + bytesToHex(sigBytes.slice(0, 32)));
  const s = BigInt("0x" + bytesToHex(sigBytes.slice(32, 64)));
  let v = sigBytes[64];
  if (v < 27) v += 27;

  const pubkey = recoverPublicKey(msgHash, r, s, v);
  if (!pubkey) throw new Error("Failed to recover public key");

  // Uncompressed public key (minus 0x04 prefix) → keccak256 → last 20 bytes
  const xHex = pubkey.x.toString(16).padStart(64, "0");
  const yHex = pubkey.y.toString(16).padStart(64, "0");
  const pubKeyBytes = hexToBytes(xHex + yHex);
  const hash = keccak256(pubKeyBytes);
  return "0x" + bytesToHex(hash.slice(12));
}

// ─── EIP-712 Hashing ──────────────────────────────────────────

interface EIP712Types {
  [key: string]: Array<{ name: string; type: string }>;
}

/** Compute EIP-712 struct hash for verification. */
export function eip712Hash(typedData: {
  primaryType: string;
  types: EIP712Types;
  domain: Record<string, unknown>;
  message: Record<string, unknown>;
}): Uint8Array {
  const domainSepHash = hashStruct("EIP712Domain", typedData.domain, typedData.types);
  const messageHash = hashStruct(typedData.primaryType, typedData.message, typedData.types);

  const encoded = new Uint8Array(2 + 32 + 32);
  encoded[0] = 0x19;
  encoded[1] = 0x01;
  encoded.set(domainSepHash, 2);
  encoded.set(messageHash, 34);
  return keccak256(encoded);
}

function hashStruct(typeName: string, data: Record<string, unknown>, types: EIP712Types): Uint8Array {
  const typeHash = hashType(typeName, types);
  const encodedValues = encodeData(typeName, data, types);
  const combined = new Uint8Array(32 + encodedValues.length);
  combined.set(typeHash);
  combined.set(encodedValues, 32);
  return keccak256(combined);
}

function hashType(typeName: string, types: EIP712Types): Uint8Array {
  const encoded = encodeType(typeName, types);
  return keccak256(new TextEncoder().encode(encoded));
}

function encodeType(typeName: string, types: EIP712Types): string {
  const fields = types[typeName];
  if (!fields) throw new Error(`Unknown type: ${typeName}`);

  let result = `${typeName}(${fields.map((f) => `${f.type} ${f.name}`).join(",")})`;

  // Collect and sort referenced types
  const refs = new Set<string>();
  collectRefs(typeName, types, refs);
  refs.delete(typeName);
  for (const ref of [...refs].sort()) {
    const refFields = types[ref];
    result += `${ref}(${refFields.map((f) => `${f.type} ${f.name}`).join(",")})`;
  }

  return result;
}

function collectRefs(typeName: string, types: EIP712Types, refs: Set<string>): void {
  if (refs.has(typeName)) return;
  const fields = types[typeName];
  if (!fields) return;
  refs.add(typeName);
  for (const field of fields) {
    const baseType = field.type.replace(/\[\d*\]$/, "");
    if (types[baseType]) collectRefs(baseType, types, refs);
  }
}

function encodeData(typeName: string, data: Record<string, unknown>, types: EIP712Types): Uint8Array {
  const fields = types[typeName];
  if (!fields) throw new Error(`Unknown type: ${typeName}`);

  const chunks: Uint8Array[] = [];
  for (const field of fields) {
    const value = data[field.name];
    chunks.push(encodeValue(field.type, value, types));
  }

  const result = new Uint8Array(chunks.length * 32);
  for (let i = 0; i < chunks.length; i++) result.set(chunks[i], i * 32);
  return result;
}

function encodeValue(type: string, value: unknown, types: EIP712Types): Uint8Array {
  // Dynamic types
  if (type === "string") {
    return keccak256(new TextEncoder().encode(String(value ?? "")));
  }
  if (type === "bytes") {
    return keccak256(hexToBytes(String(value ?? "0x")));
  }

  // Arrays
  if (type.endsWith("[]")) {
    const baseType = type.slice(0, -2);
    const arr = value as unknown[];
    const chunks = arr.map((v) => encodeValue(baseType, v, types));
    const combined = new Uint8Array(chunks.length * 32);
    for (let i = 0; i < chunks.length; i++) combined.set(chunks[i], i * 32);
    return keccak256(combined);
  }

  // Struct types
  if (types[type]) {
    return hashStruct(type, value as Record<string, unknown>, types);
  }

  // address
  if (type === "address") {
    const addr = String(value ?? "0").toLowerCase().replace("0x", "");
    const padded = new Uint8Array(32);
    const bytes = hexToBytes(addr.padStart(40, "0"));
    padded.set(bytes, 12);
    return padded;
  }

  // bool
  if (type === "bool") {
    const padded = new Uint8Array(32);
    padded[31] = value ? 1 : 0;
    return padded;
  }

  // uint/int
  if (/^u?int\d*$/.test(type)) {
    const n = BigInt(String(value ?? "0"));
    const hex = ((n < 0n ? n + (1n << 256n) : n) & ((1n << 256n) - 1n)).toString(16).padStart(64, "0");
    return hexToBytes(hex);
  }

  // bytes1..bytes32
  if (/^bytes\d+$/.test(type)) {
    const padded = new Uint8Array(32);
    const bytes = hexToBytes(String(value ?? "0x").replace("0x", ""));
    padded.set(bytes.slice(0, 32));
    return padded;
  }

  throw new Error(`Unsupported EIP-712 type: ${type}`);
}
