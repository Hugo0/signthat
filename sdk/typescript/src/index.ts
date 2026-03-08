/** SecureSign SDK -- generate signing URLs for Ethereum payloads. */

import { createHash } from "crypto";

export const DEFAULT_BASE_URL =
  "https://dweb.link/ipfs/bafkreigihlagsa6jolczk3vwwqezmbvgcysk6urf34eaphhc2o3gyl74aq";

/** Base64url encode without padding. */
function base64urlEncode(data: Buffer): string {
  return data.toString("base64url");
}

/** First 6 hex chars of SHA-256 of the base64url payload string. */
function computeChecksum(base64urlPayload: string): string {
  return createHash("sha256").update(base64urlPayload, "ascii").digest("hex").slice(0, 6);
}

/**
 * Generate a SecureSign URL for a signing payload.
 *
 * @param format - Signing format: "712" (EIP-712) or "tx" (transaction).
 * @param payload - The signing payload (object or JSON string).
 * @param options.baseUrl - Override the base URL (for local dev or custom IPFS gateway).
 * @param options.checksum - Append a 6-char checksum for URL integrity (default true).
 * @returns URL string like "https://.../#712/eyJ...abc123"
 */
export function generateSigningUrl(
  format: "712" | "tx",
  payload: Record<string, unknown> | string,
  options?: { baseUrl?: string; checksum?: boolean }
): string {
  const baseUrl = options?.baseUrl ?? DEFAULT_BASE_URL;
  const useChecksum = options?.checksum ?? true;

  const jsonStr =
    typeof payload === "string" ? payload : JSON.stringify(payload);

  const encoded = base64urlEncode(Buffer.from(jsonStr, "utf-8"));

  if (useChecksum) {
    const cs = computeChecksum(encoded);
    return `${baseUrl}/#${format}/${encoded}.${cs}`;
  }
  return `${baseUrl}/#${format}/${encoded}`;
}

/**
 * Decode a SecureSign URL back into format + payload.
 * Verifies checksum if present.
 *
 * @throws {Error} If checksum is present but doesn't match.
 */
export function decodeSigningUrl(url: string): [string, Record<string, unknown>] {
  const fragment = url.split("#", 2)[1];
  if (!fragment) {
    throw new Error("URL has no fragment (expected #format/payload)");
  }
  const slashIdx = fragment.indexOf("/");
  const formatStr = fragment.slice(0, slashIdx);
  const raw = fragment.slice(slashIdx + 1);

  let encoded = raw;
  if (raw.includes(".")) {
    const dotIdx = raw.lastIndexOf(".");
    const candidate = raw.slice(dotIdx + 1);
    if (candidate.length === 6) {
      encoded = raw.slice(0, dotIdx);
      const expected = computeChecksum(encoded);
      if (candidate !== expected) {
        throw new Error(`Checksum mismatch: expected ${expected}, got ${candidate}`);
      }
    }
  }

  const decoded = Buffer.from(encoded, "base64url").toString("utf-8");
  return [formatStr, JSON.parse(decoded) as Record<string, unknown>];
}

/** Validate a transaction payload has required fields. */
export function validateTxPayload(payload: unknown): boolean {
  if (typeof payload !== "object" || payload === null) return false;
  const p = payload as Record<string, unknown>;
  if (typeof p.to !== "string" || !p.to.startsWith("0x")) return false;
  if (typeof p.chainId !== "number" || !Number.isInteger(p.chainId)) return false;
  return true;
}
