/** Chain ID → block explorer base URL. */
export const EXPLORERS: Record<string, { name: string; url: string }> = {
  "1": { name: "Etherscan", url: "https://eth.blockscout.com" },
  "137": { name: "Blockscout", url: "https://polygon.blockscout.com" },
  "10": { name: "Blockscout", url: "https://optimism.blockscout.com" },
  "42161": { name: "Blockscout", url: "https://arbitrum.blockscout.com" },
  "8453": { name: "Blockscout", url: "https://base.blockscout.com" },
};

/** Chain ID → human-readable name. */
export const CHAIN_NAMES: Record<string, string> = {
  "1": "Ethereum",
  "137": "Polygon",
  "10": "Optimism",
  "42161": "Arbitrum",
  "8453": "Base",
  "11155111": "Sepolia",
  "80001": "Mumbai",
};

/** Chain ID → native currency symbol. */
export const NATIVE_CURRENCY: Record<string, string> = {
  "1": "ETH",
  "137": "MATIC",
  "10": "ETH",
  "42161": "ETH",
  "8453": "ETH",
  "11155111": "ETH",
  "80001": "MATIC",
};

/** Chain ID → public RPC endpoint (for read-only verification). */
export const PUBLIC_RPC: Record<string, string> = {
  "1": "https://eth.llamarpc.com",
  "137": "https://polygon-rpc.com",
  "10": "https://mainnet.optimism.io",
  "42161": "https://arb1.arbitrum.io/rpc",
  "8453": "https://mainnet.base.org",
  "11155111": "https://rpc.sepolia.org",
};

/** Well-known token contract addresses → symbol + decimals. */
export const KNOWN_TOKENS: Record<string, { symbol: string; decimals: number }> = {
  // Polygon USDC.e
  "0x2791bca1f2de4661ed88a30c99a7a9449aa84174": { symbol: "USDC.e", decimals: 6 },
  // Polygon native USDC
  "0x3c499c542cef5e3811e1192ce70d8cc03d5c3359": { symbol: "USDC", decimals: 6 },
  // Ethereum USDC
  "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48": { symbol: "USDC", decimals: 6 },
  // Ethereum USDT
  "0xdac17f958d2ee523a2206206994597c13d831ec7": { symbol: "USDT", decimals: 6 },
};

import { escapeHtml, truncate } from "../utils";

/** Render an address with explorer link and copy button. */
export function renderAddress(
  chainId: string | number | null,
  address: string,
  opts?: { label?: string; zeroLabel?: string },
): string {
  const safe = escapeHtml(address);

  // Zero address special case
  if (/^0x0{40}$/.test(address)) {
    const label = opts?.zeroLabel ?? "0x0...0 (any)";
    return `<span class="mono">${label}</span>`;
  }

  const display = truncate(address, 6);

  const url = explorerAddressUrl(chainId, address);
  const labelHtml = opts?.label ? ` <span class="hint">(${escapeHtml(opts.label)})</span>` : "";
  const copyBtn = ` <button class="copy-inline" data-copy="${safe}" title="Copy address">&#x2398;</button>`;

  if (url) {
    return `<a href="${url.replace(/"/g, "&quot;")}" target="_blank" rel="noopener" class="mono addr-link" title="${safe}">${display}</a>${copyBtn}${labelHtml}`;
  }
  return `<span class="mono" title="${safe}">${display}</span>${copyBtn}${labelHtml}`;
}

/** Get explorer URL for an address. */
export function explorerAddressUrl(chainId: string | number | null, address: string): string | null {
  const chain = String(chainId ?? "");
  const explorer = EXPLORERS[chain];
  return explorer ? `${explorer.url}/address/${address}` : null;
}

/** Get explorer URL for a transaction hash. */
export function explorerTxUrl(chainId: string | number | null, txHash: string): string | null {
  const chain = String(chainId ?? "");
  const explorer = EXPLORERS[chain];
  return explorer ? `${explorer.url}/tx/${txHash}` : null;
}
