import { formatAmount, escapeHtml } from "../utils";
import { CHAIN_NAMES, renderAddress } from "./chains";
import { registerFormat, executeTypedDataSign, buildTypedDataVerifyPayload, type FormatHandler, type SignResult } from "./registry";

export interface EIP712TypedData {
  primaryType: string;
  types: Record<string, Array<{ name: string; type: string }>>;
  domain: Record<string, unknown>;
  message: Record<string, unknown>;
}

/** Known uint256 fields that represent token amounts (6-decimal USDC). */
const AMOUNT_FIELDS = new Set(["makerAmount", "takerAmount", "value", "amount"]);

/** Known uint8 fields with semantic meaning. */
const SIDE_VALUES: Record<string, string> = { "0": "BUY", "1": "SELL" };
const SIG_TYPE_VALUES: Record<string, string> = {
  "0": "EOA",
  "1": "POLY_PROXY",
  "2": "POLY_GNOSIS_SAFE",
  "3": "POLY_1271",
};

/** Render a single field value with smart formatting. */
function renderValue(name: string, value: unknown, chainId: string | number | null): string {
  const str = String(value);
  const safe = escapeHtml(str);

  // Addresses: link to explorer, copy full address on click
  if (typeof value === "string" && /^0x[0-9a-fA-F]{40}$/.test(value)) {
    return renderAddress(chainId, value);
  }

  // Chain ID: show name
  if (name === "chainId" && str in CHAIN_NAMES) {
    return `<span class="mono">${safe}</span> <span class="hint">(${CHAIN_NAMES[str]})</span>`;
  }

  // Token amounts: show human-readable
  if (AMOUNT_FIELDS.has(name) && /^\d+$/.test(str)) {
    const human = formatAmount(str, 6);
    return `<span class="mono">${safe}</span> <span class="hint">(${human} USDC)</span>`;
  }

  // Side enum
  if (name === "side" && str in SIDE_VALUES) {
    return `<span class="mono">${safe}</span> <span class="hint">(${SIDE_VALUES[str]})</span>`;
  }

  // Signature type enum
  if (name === "signatureType" && str in SIG_TYPE_VALUES) {
    return `<span class="mono">${safe}</span> <span class="hint">(${SIG_TYPE_VALUES[str]})</span>`;
  }

  // Expiration: 0 means never, otherwise show date
  if (name === "expiration") {
    if (str === "0") {
      return `<span class="mono">0</span> <span class="hint">(never)</span>`;
    }
    const ts = parseInt(str, 10);
    if (ts > 1e9 && ts < 1e12) {
      const date = new Date(ts * 1000);
      return `<span class="mono">${safe}</span> <span class="hint">(${escapeHtml(date.toLocaleString())})</span>`;
    }
  }

  // Nonce: show as-is
  if (name === "nonce") {
    return `<span class="mono">${safe}</span>`;
  }

  // Large numbers: just mono
  if (/^\d{6,}$/.test(str)) {
    return `<span class="mono">${safe}</span>`;
  }

  // Default
  return `<span class="mono">${safe}</span>`;
}

/** Render a section (domain or message) as an HTML table. */
function renderSection(title: string, data: Record<string, unknown>, chainId: string | number | null): string {
  const rows = Object.entries(data)
    .map(([key, val]) => {
      return `<tr><td class="field-name">${escapeHtml(key)}</td><td>${renderValue(key, val, chainId)}</td></tr>`;
    })
    .join("");

  return `
    <div class="section">
      <h3>${escapeHtml(title)}</h3>
      <table>${rows}</table>
    </div>
  `;
}

/** Render the full EIP-712 typed data for review. */
export function renderEIP712(data: EIP712TypedData): string {
  const chainId = (data.domain.chainId as string | number) ?? null;

  const domainHtml = renderSection("Domain", data.domain, chainId);
  const messageHtml = renderSection(`Message (${escapeHtml(data.primaryType)})`, data.message, chainId);

  return `
    <div class="format-label">EIP-712 Typed Data</div>
    ${domainHtml}
    ${messageHtml}
  `;
}

/** Validate that the parsed data looks like EIP-712. */
export function validateEIP712(data: unknown): data is EIP712TypedData {
  if (!data || typeof data !== "object") return false;
  const d = data as Record<string, unknown>;
  return (
    typeof d.primaryType === "string" &&
    typeof d.types === "object" &&
    typeof d.domain === "object" &&
    typeof d.message === "object"
  );
}

/** EIP-712 format handler for the registry. */
export const eip712Handler: FormatHandler<EIP712TypedData> = {
  code: "712",
  mode: "sign",
  label: "EIP-712 Typed Data",
  description: "Sign structured typed data (orders, permits, attestations)",
  validate: validateEIP712,
  render: renderEIP712,
  expectedSigner(data) {
    const msg = data.message as Record<string, unknown>;
    if (typeof msg.signer === "string") return msg.signer;
    if (typeof msg.maker === "string") return msg.maker;
    return null;
  },
  execute: executeTypedDataSign,
  buildVerifyPayload: buildTypedDataVerifyPayload,
};

registerFormat(eip712Handler);
