import { truncate, formatAmount } from "../utils";

export interface EIP712TypedData {
  primaryType: string;
  types: Record<string, Array<{ name: string; type: string }>>;
  domain: Record<string, unknown>;
  message: Record<string, unknown>;
}

/** Stored during rendering so address links use the right explorer. */
let _chainId: string | number | null = null;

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

/** Chain ID → block explorer base URL. */
const EXPLORERS: Record<string, { name: string; url: string }> = {
  "1": { name: "Etherscan", url: "https://eth.blockscout.com" },
  "137": { name: "Blockscout", url: "https://polygon.blockscout.com" },
  "10": { name: "Blockscout", url: "https://optimism.blockscout.com" },
  "42161": { name: "Blockscout", url: "https://arbitrum.blockscout.com" },
  "8453": { name: "Blockscout", url: "https://base.blockscout.com" },
};

/** Chain ID → human-readable name. */
const CHAIN_NAMES: Record<string, string> = {
  "1": "Ethereum",
  "137": "Polygon",
  "10": "Optimism",
  "42161": "Arbitrum",
  "8453": "Base",
  "11155111": "Sepolia",
  "80001": "Mumbai",
};

/** Get explorer URL for an address on the current chain. */
function explorerAddressUrl(address: string): string | null {
  const chain = String(_chainId ?? "");
  const explorer = EXPLORERS[chain];
  return explorer ? `${explorer.url}/address/${address}` : null;
}

/** Get explorer URL for a contract on the current chain. */
function explorerContractUrl(address: string): string | null {
  const chain = String(_chainId ?? "");
  const explorer = EXPLORERS[chain];
  return explorer ? `${explorer.url}/address/${address}` : null;
}

/** Render a single field value with smart formatting. */
function renderValue(name: string, value: unknown, isContract = false): string {
  const str = String(value);

  // Addresses: link to explorer
  if (typeof value === "string" && /^0x[0-9a-fA-F]{40}$/.test(value)) {
    const isZero = /^0x0{40}$/.test(value);
    const display = isZero ? "0x0...0 (any)" : truncate(value, 6);
    const url = isZero ? null : (isContract ? explorerContractUrl(value) : explorerAddressUrl(value));
    const linked = url
      ? `<a href="${url}" target="_blank" rel="noopener" class="mono addr-link" title="${value}">${display}</a>`
      : `<span class="mono" title="${value}">${display}</span>`;
    return linked;
  }

  // Chain ID: show name
  if (name === "chainId" && str in CHAIN_NAMES) {
    return `<span class="mono">${str}</span> <span class="hint">(${CHAIN_NAMES[str]})</span>`;
  }

  // Token amounts: show human-readable
  if (AMOUNT_FIELDS.has(name) && /^\d+$/.test(str)) {
    const human = formatAmount(str, 6);
    return `<span class="mono">${str}</span> <span class="hint">(${human} USDC)</span>`;
  }

  // Side enum
  if (name === "side" && str in SIDE_VALUES) {
    return `<span class="mono">${str}</span> <span class="hint">(${SIDE_VALUES[str]})</span>`;
  }

  // Signature type enum
  if (name === "signatureType" && str in SIG_TYPE_VALUES) {
    return `<span class="mono">${str}</span> <span class="hint">(${SIG_TYPE_VALUES[str]})</span>`;
  }

  // Expiration: 0 means never, otherwise show date
  if (name === "expiration") {
    if (str === "0") {
      return `<span class="mono">0</span> <span class="hint">(never)</span>`;
    }
    const ts = parseInt(str, 10);
    if (ts > 1e9 && ts < 1e12) {
      const date = new Date(ts * 1000);
      return `<span class="mono">${str}</span> <span class="hint">(${date.toLocaleString()})</span>`;
    }
  }

  // Nonce: show as-is
  if (name === "nonce") {
    return `<span class="mono">${str}</span>`;
  }

  // Large numbers: just mono
  if (/^\d{6,}$/.test(str)) {
    return `<span class="mono">${str}</span>`;
  }

  // Default
  return `<span class="mono">${str}</span>`;
}

/** Render a section (domain or message) as an HTML table. */
function renderSection(title: string, data: Record<string, unknown>, isDomain = false): string {
  // Identify contract fields in domain
  const contractFields = new Set(["verifyingContract"]);

  const rows = Object.entries(data)
    .map(([key, val]) => {
      const isContract = isDomain && contractFields.has(key);
      return `<tr><td class="field-name">${key}</td><td>${renderValue(key, val, isContract)}</td></tr>`;
    })
    .join("");

  return `
    <div class="section">
      <h3>${title}</h3>
      <table>${rows}</table>
    </div>
  `;
}

/** Render the full EIP-712 typed data for review. */
export function renderEIP712(data: EIP712TypedData): string {
  // Store chain ID for explorer links
  _chainId = data.domain.chainId ?? null;

  const domainHtml = renderSection("Domain", data.domain, true);
  const messageHtml = renderSection(`Message (${data.primaryType})`, data.message);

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
