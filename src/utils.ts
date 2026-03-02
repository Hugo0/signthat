/** Base64url encode a string (URL-safe, no padding). */
export function base64urlEncode(data: string): string {
  const bytes = new TextEncoder().encode(data);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Base64url decode to string. */
export function base64urlDecode(encoded: string): string {
  let base64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
  while (base64.length % 4 !== 0) base64 += "=";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/** Truncate an address or hash for display: 0x1234...abcd */
export function truncate(hex: string, chars = 4): string {
  if (hex.length <= chars * 2 + 4) return hex;
  return `${hex.slice(0, chars + 2)}...${hex.slice(-chars)}`;
}

/** Escape HTML special characters to prevent XSS. */
export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Compute a 6-char hex checksum of a string (first 24 bits of SHA-256). */
export async function computeChecksum(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  // crypto.subtle requires secure context (HTTPS or localhost).
  // Fall back to a simple hash for non-secure origins (e.g. LAN HTTP).
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const hash = await crypto.subtle.digest("SHA-256", data);
    const bytes = new Uint8Array(hash);
    return Array.from(bytes.slice(0, 3))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  // djb2-based fallback — NOT cryptographic, just for URL integrity checks
  let h = 5381;
  for (const b of data) h = ((h << 5) + h + b) >>> 0;
  return h.toString(16).padStart(8, "0").slice(0, 6);
}

/** Split payload.checksum from a combined string. Returns null checksum if absent. */
export function splitChecksum(raw: string): { payload: string; checksum: string | null } {
  const dotIdx = raw.lastIndexOf(".");
  if (dotIdx === -1 || raw.length - dotIdx - 1 !== 6) {
    return { payload: raw, checksum: null };
  }
  return {
    payload: raw.slice(0, dotIdx),
    checksum: raw.slice(dotIdx + 1),
  };
}

/** Verify checksum. Returns true if valid or if no checksum present (backward compat). */
export async function verifyChecksum(payload: string, checksum: string | null): Promise<boolean> {
  if (!checksum) return true;
  const expected = await computeChecksum(payload);
  return expected === checksum;
}

/** Copy text to clipboard with fallback for non-secure contexts. */
export async function copyToClipboard(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  // Fallback: hidden textarea + execCommand
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  document.execCommand("copy");
  document.body.removeChild(ta);
}

/** Format a uint256 value that represents a token amount (6 decimals for USDC). */
export function formatAmount(raw: string | number, decimals = 6): string {
  const n = BigInt(raw);
  const divisor = BigInt(10 ** decimals);
  const whole = n / divisor;
  const frac = n % divisor;
  const fracStr = frac.toString().padStart(decimals, "0").replace(/0+$/, "");
  return fracStr ? `${whole}.${fracStr}` : whole.toString();
}
